# Observability

## Read this when

Production logs, metrics, traces, health checks, alerting, or request
correlation; log levels, keys, and what must never be logged. Diagnosis:
[`../troubleshooting/troubleshooting.md`](../troubleshooting/troubleshooting.md);
measurement:
[`../benchmarking/benchmarking.md`](../benchmarking/benchmarking.md).

**Version:** Go 1.27.x. `log/slog` is Go 1.21+; `crypto/rand.Text` is Go 1.24+.
OpenTelemetry Go v1.48.0 and `otelhttp` v0.73.0 (December 2026), Prometheus
`client_golang` v1.25.0 (October 2026) support Go 1.27.

## Hard rules

- One `*slog.Logger` at the composition root; JSON on stdout; level via
  `slog.LevelVar`. Stable `snake_case` keys; the message states the event, the
  error is `err`; user data never enters `fmt.Sprintf`.
- Log once at the boundary; a library returns a wrapped error. Never log
  secrets, tokens, cookies, auth headers, bodies, query strings, SQL parameters,
  or personal data; redact centrally (`../security/security.md`).
- Access logs carry method, route/path without query strings, status, duration,
  and request ID. Recover a panic at the outermost middleware, log it at Error
  with `debug.Stack()`, and return 500 if headers are not sent; never a silent
  empty 200.
- Validate or generate a request ID at the edge, keep it in the context, echo
  `X-Request-ID`, and log it; propagate traces with W3C `traceparent`.
- Bounded metric labels; no user, email, IP, raw path, query string, or error
  text; latency is a histogram. Spans start at boundaries with the incoming
  `ctx`; no `context.Background()` downstream.
- Liveness checks the process only; readiness checks dependencies with a timeout
  and fails before shutdown. Alert on symptoms and SLO burn, not causes; pprof
  stays on an internal listener.

## Route this topic

| Task or need                                                                                          | Read                                                     |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `slog` setup/levels/attrs/redaction, request ID and trace correlation, panic/access logging, Bad/Good | [logging-and-correlation.md](logging-and-correlation.md) |
| Prometheus counters/gauges/histograms and labels, OTel traces/propagation/sampling                    | [metrics-and-traces.md](metrics-and-traces.md)           |
| Liveness/readiness/startup probes, SLO burn alerts, runbooks, pprof listener separation               | [health-alerts-and-pprof.md](health-alerts-and-pprof.md) |

Load the hub plus one leaf; add a second leaf only for a cross-layer review.

## Related references

- Read `../troubleshooting/profiles-and-traces.md` for diagnostics, profiles,
  and pprof commands.
- Read `../security/security.md` for redaction, secret handling, and trust
  boundaries.

## Sources

- [`log/slog`](https://pkg.go.dev/log/slog)
- [OpenTelemetry Go v1.48.0](https://pkg.go.dev/go.opentelemetry.io/otel),
  [`otelhttp` v0.73.0](https://pkg.go.dev/go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp),
  [semantic conventions](https://opentelemetry.io/docs/specs/semconv/)
- [Prometheus `client_golang` v1.25.0](https://pkg.go.dev/github.com/prometheus/client_golang/prometheus)
- [Google SRE: monitoring](https://sre.google/sre-book/monitoring-distributed-systems/),
  [alerting on SLOs](https://sre.google/workbook/alerting-on-slos/)
- [`net/http/pprof`](https://pkg.go.dev/net/http/pprof)
