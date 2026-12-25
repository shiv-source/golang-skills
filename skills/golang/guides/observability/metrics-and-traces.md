# Metrics and Traces

## Read this when

Instrumenting counters/gauges/histograms, bounding Prometheus label cardinality,
configuring OpenTelemetry providers/propagators, naming spans, or
sampling/recording errors.

**Version:** Go 1.27.x. OpenTelemetry Go v1.48.0 and `otelhttp` v0.73.0
(December 2026), Prometheus `client_golang` v1.25.0 (October 2026) support Go
1.27. Verify current releases before adding or upgrading.

## Hard rules

- Counter (`_total`), gauge (current), histogram (`_seconds`). A histogram
  aggregates to p50/p95/p99; a summary cannot be merged.
- Bounded metric labels only: no user, email, IP, raw path, query string, or
  error text. Label by route template, method, status class, region, and
  dependency; every new label multiplies series.
- `/metrics` belongs on an internal listener with a scrape timeout, not a health
  check; register each collector once; with OTLP use the OTel SDK rather than
  two metric stacks.
- Spans start at boundaries with the incoming `ctx`; no `context.Background()`
  downstream. Configure a `TracerProvider` and W3C propagator; pass request ctx
  through `otelhttp`.
- Name spans by route pattern (`GET /orders/{id}`), never raw paths or IDs.
  Attributes follow semantic conventions with no PII, credentials, SQL, or full
  URLs. Head-sample by ratio, tail-sample errors, record and log once, and end
  the span before returning.
- Avoid high-cardinality span attributes and unbounded per-user events; bound
  exporter queues/timeouts/retries so telemetry cannot exhaust the process.

## Metrics

```go
var (
	requests = prometheus.NewCounterVec(prometheus.CounterOpts{
		Name: "http_requests_total",
		Help: "HTTP requests by route, method, and status class.",
	}, []string{"route", "method", "status_class"})

	latency = prometheus.NewHistogramVec(prometheus.HistogramOpts{
		Name:    "http_request_duration_seconds",
		Help:    "HTTP request latency by route.",
		Buckets: prometheus.DefBuckets,
	}, []string{"route"})
)
```

- Label by route template, method, status class, region, and dependency: fifty
  routes × five methods × six statuses is 1,500 series, and each bucket
  multiplies again. Audit cardinality before adding a label.
- Use a histogram for latency and size; choose buckets around the SLO, not
  defaults by habit. `DefBuckets` is a starting point, not a universal fit.
- Keep metric names/units consistent (`_seconds`, `_bytes`, `_total`); record
  rates as counters and derive rates in queries, not gauges updated from a
  moving window.
- Register collectors once at startup; `prometheus.Register` returns
  `AlreadyRegisteredError` on a duplicate, while only `MustRegister` panics.
  Keep `/metrics` on an internal listener with network policy/auth and a scrape
  timeout; do not expose it on the public mux.
- If exporting via OTLP, use the OTel SDK for metrics and avoid maintaining a
  parallel Prometheus registry; bridge only with a deliberate architecture.
- Record errors as bounded outcome labels/status classes, never `err.Error()`.

## Traces

Inside a store method (partial):

```go
tracer := otel.Tracer("example.com/orders")
ctx, span := tracer.Start(ctx, "orders.get")
defer span.End()

o, err := fetch(ctx, id)
if err != nil {
	span.RecordError(err)
	span.SetStatus(codes.Error, "load order")
	return order{}, err
}
span.SetAttributes(attribute.Int("order.items", o.items))
```

- Configure a `TracerProvider`, call `otel.SetTracerProvider(tp)`, and call
  `otel.SetTextMapPropagator(propagation.TraceContext{})` for W3C
  `traceparent`/`tracestate`. Use `otelhttp.NewHandler` inbound and
  `NewTransport` outbound; pass the request `ctx`, because
  `context.Background()` severs the trace.
- Name spans by route pattern (`GET /orders/{id}`), never raw paths or IDs.
  Attributes follow semantic conventions with no PII, credentials, SQL, or full
  URLs. Head-sample by ratio, tail-sample errors, record and log once, and end
  the span before returning.
- Add attributes/events at the boundary where the value is known; do not attach
  whole structs, request bodies, or `err.Error()` with user data. Use stable
  low-cardinality status codes/outcomes.
- End spans with `defer span.End()` and call `RecordError`/`SetStatus` before
  returning on error; don't mark expected validation errors as server errors
  unless the SLO/alerting model requires it.
- Shut down the provider on process exit with a bounded context so buffered
  spans flush; bound exporter queue size, timeout, and retry so backends cannot
  block requests.
- Keep tracing context propagation separate from authorization: never trust
  inbound trace IDs or parent spans for access control.

## Instrumentation and verification

- Instrument service boundaries and dependency calls, not every helper; avoid
  duplicate spans from both HTTP middleware and client wrappers unless
  intentional.
- Keep attribute keys stable and documented; review span/metric cardinality in
  staging with production-like labels.
- Tests: use an in-memory exporter/registry to assert metric type/labels and
  span names/status/attributes; prove secrets/PII never appear; test exporter
  failure does not fail requests.
- Verify scrape endpoint isolation, timeout behavior, provider shutdown, and
  sampling configuration; run `go vet ./...` and `go test -race ./...`.

## Checklist

- [ ] Metric types match the data; latency/size use histograms; names/units are
      consistent; collectors register once.
- [ ] Labels are bounded (route template/method/status class/region/dependency);
      no user/IP/raw path/query/error text.
- [ ] `/metrics` is on an internal listener with timeout/auth/network policy; no
      dual metric stack without a deliberate bridge.
- [ ] Tracer provider and W3C propagator are configured; request ctx flows
      through handlers and clients; spans end/flush reliably.
- [ ] Span names/attributes are low-cardinality and PII-free; errors are
      recorded once with appropriate status.
- [ ] Sampling, exporter queues/timeouts, and provider shutdown are bounded and
      tested.

## Related references

- Read `../http-services/middleware.md` for inbound instrumentation and request
  correlation placement.
- Read `../troubleshooting/profiles-and-traces.md` for execution traces,
  profiling, and trace analysis commands.

## Sources

- [OpenTelemetry Go v1.48.0](https://pkg.go.dev/go.opentelemetry.io/otel),
  [`otelhttp` v0.73.0](https://pkg.go.dev/go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp)
- [OpenTelemetry semantic conventions](https://opentelemetry.io/docs/specs/semconv/)
- [Prometheus `client_golang` v1.25.0](https://pkg.go.dev/github.com/prometheus/client_golang/prometheus)
- [Prometheus instrumentation best practices](https://prometheus.io/docs/practices/instrumentation/)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
