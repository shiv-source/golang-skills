# Observability

## Read this when

Production logs, metrics, traces, health checks, alerting, or request
correlation; log levels, keys, and what must never be logged. Diagnosis:
[`../troubleshooting/troubleshooting.md`](../troubleshooting/troubleshooting.md); measurement:
[`../benchmarking/benchmarking.md`](../benchmarking/benchmarking.md).

**Version:** Go 1.27.x. `log/slog` is Go 1.21+; `crypto/rand.Text` is Go 1.24+.
OpenTelemetry Go v1.48.0 and `otelhttp` v0.73.0 (December 2026), Prometheus
`client_golang` v1.25.0 (October 2026) support Go 1.27.

## Hard rules

- One `*slog.Logger` at the composition root; JSON on stdout; level via
  `slog.LevelVar`.
- Stable `snake_case` keys; the message states the event, the error is `err`;
  user data never enters `fmt.Sprintf`.
- Log once at the boundary; a library returns a wrapped error.
- Access logs carry method, path, status, duration, and request ID. Recover a
  panic at the outermost middleware, log it at Error with `debug.Stack()`, and
  return 500; never a silent empty 200.
- Never log secrets, tokens, cookies, auth headers, bodies, query strings, SQL
  parameters, or personal data; redact centrally (`../security/security.md`).
- Validate or generate a request ID at the edge, keep it in the context, echo
  `X-Request-ID`, and log it; propagate traces with W3C `traceparent`.
- Bounded metric labels; no user, email, IP, raw path, query string, or error
  text; latency is a histogram.
- Spans start at boundaries with the incoming `ctx`; no `context.Background()`
  downstream.
- Liveness checks the process only; readiness checks dependencies with a timeout
  and fails before shutdown.
- Alert on symptoms and SLO burn, not causes; pprof stays on an internal
  listener.

## Logging

```go
var level = new(slog.LevelVar) // Info by default

func newLogger(w io.Writer) *slog.Logger {
	return slog.New(slog.NewJSONHandler(w, &slog.HandlerOptions{
		Level: level,
	}))
}
```

Debug is diagnosis detail, Info an outcome, Warn a handled degradation, Error a
failure a human must act on.

- Create the logger in `main` and pass it; `slog.SetDefault` only wires
  top-level functions and old `log.Printf` callers, not the app's API. `With`
  adds request fields once, `WithGroup` namespaces, and `LogAttrs` avoids
  allocation.
- `ReplaceAttr` is the redaction seam for known keys, a redacting `LogValue`
  cannot be forgotten, and a whole request, config, or row struct is never
  logged. Guard an expensive Debug value with `Enabled` or a `slog.LogValuer`.

### Request correlation

- Accept `X-Request-ID` only from a trusted proxy after a length and charset
  check; otherwise generate one (`uuid` or `crypto/rand.Text()`). Keep it in an
  unexported context key (`../context/context.md`), echo it, log it on every line, and never
  use it as a metric label or in SQL, HTML, or a shell.
  Middleware: [`../http-services/http-services.md#middleware`](../http-services/http-services.md#middleware).
- Log both request ID and trace ID, and send only `traceparent`/`tracestate`
  between services.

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

- Counter (`_total`), gauge (current), histogram (`_seconds`). A histogram
  aggregates to p50/p95/p99; a summary cannot be merged.
- Label by route template, method, status class, region, and dependency: fifty
  routes × five methods × six statuses is 1,500 series, and each bucket
  multiplies again.
- `/metrics` belongs on an internal listener with a scrape timeout, not a health
  check; register each collector once; with OTLP use the OTel SDK rather than two
  metric stacks.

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

## Health checks

- Liveness (`/livez`) checks the process only; a dependency outage must not
  restart every replica. Readiness (`/readyz`) checks each critical dependency
  with a short timeout, caches briefly, and fails closed.
- Flip readiness to failing before `Shutdown`, drain, then exit; server
  mechanics are in [`../http-services/http-services.md`](../http-services/http-services.md). Return `200` or `503`
  with no detail and `Cache-Control: no-store`; log the cause server-side.
- Use a startup probe for slow warm-up; a `PingContext` with a deadline is
  enough, never an expensive query or a write.

## Alerting and pprof separation

- Alert on what users feel: error rate, p95/p99 latency, saturation, and
  availability; CPU, GC, and a single 500 are dashboard signals.
- Tie thresholds to an SLO with a multi-window burn rate: fast burn pages, slow
  burn files a ticket; a round number without a user-impact model is guessing.
- Require `for:` and a rate over a window; every page is actionable, owned, and
  runbook-linked. Keep labels bounded (`service`, `slo`, `severity`), never a
  request ID or user, and test the alert path with a synthetic failure.
- `net/http/pprof` publishes heap, goroutine, and CPU internals: a public
  endpoint is an information leak and a denial-of-service surface. Run it on a
  separate listener bound to `127.0.0.1` or a private interface, behind network
  policy or auth; never the public mux. Commands are in `../troubleshooting/troubleshooting.md`.

## Bad to good

```go
// Partial: logger, requests, r, email, token, userID, err are service values.
// Bad: logs PII/secrets and uses unbounded metric labels.
func observeBad() {
	logger.Info("login", "email", email, "token", token)
	requests.WithLabelValues(r.URL.Path, userID, err.Error()).Inc()
}
```

```go
// Partial: logger, requests, r, userRedacted, status are service values.
// Good: redacted structured logs, bounded labels, and route template.
func observeGood() {
	logger.Info("login failed", "user_ref", userRedacted, "reason", "invalid_credentials")
	requests.WithLabelValues(routePattern(r), r.Method, statusClass(status)).Inc()
}
```

## Checklist

- [ ] One JSON `slog` logger is injected; level is adjustable at runtime.
- [ ] No secrets or personal data; redaction is centralized and tested.
- [ ] A validated request ID appears in context, response header, and logs.
- [ ] Metric labels are bounded and the metric type matches the data.
- [ ] Spans take the request `ctx`, use W3C `TraceContext`, and keep errors when
      sampling.
- [ ] Liveness and readiness are separate, and readiness drains before exit.
- [ ] Alerts are symptom- and SLO-based, owned, and tested.
- [ ] pprof is on an internal listener, never the public mux.

## Related references

- Read `../troubleshooting/troubleshooting.md` for diagnostics, profiles, and pprof commands.
- Read `../security/security.md` for redaction, secret handling, and trust boundaries.

## Sources

- [`log/slog`](https://pkg.go.dev/log/slog)
- [OpenTelemetry Go v1.48.0](https://pkg.go.dev/go.opentelemetry.io/otel), [`otelhttp` v0.73.0](https://pkg.go.dev/go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp), [semantic conventions](https://opentelemetry.io/docs/specs/semconv/)
- [Prometheus `client_golang` v1.25.0](https://pkg.go.dev/github.com/prometheus/client_golang/prometheus)
- [Google SRE: monitoring](https://sre.google/sre-book/monitoring-distributed-systems/), [alerting on SLOs](https://sre.google/workbook/alerting-on-slos/)
- [`net/http/pprof`](https://pkg.go.dev/net/http/pprof)
