# Logging and Correlation

## Read this when

Setting up `log/slog`, choosing levels/attributes, redacting secrets/PII, correlating requests and traces, logging
panics/access, or reducing log allocation and noise.

**Version:** Go 1.27.x. `log/slog` is Go 1.21+; `crypto/rand.Text` is Go 1.24+. `net/http` middleware mechanics are in
`../http-services/middleware.md`.

## Hard rules

- One `*slog.Logger` at the composition root; JSON on stdout; level via `slog.LevelVar`. Stable `snake_case` keys; the
  message states the event, the error is `err`; user data never enters `fmt.Sprintf`.
- Log once at the boundary; a library returns a wrapped error.
- Never log secrets, tokens, cookies, auth headers, bodies, query strings, SQL parameters, or personal data; redact
  centrally.
- Access logs carry method, route/path without query strings, status, duration, and request ID. Recover a panic at the
  outermost middleware, log it at Error with `debug.Stack()`, and return 500 if headers are not sent; never a silent
  empty 200.
- Validate or generate a request ID at the edge, keep it in the context, echo `X-Request-ID`, and log it on every line;
  never use it as a metric label or in SQL, HTML, or a shell.
- Log request ID and trace ID together; propagate only `traceparent`/`tracestate` between services.
- `ReplaceAttr` is the redaction seam for known keys; a redacting `LogValue` cannot be forgotten. Whole request, config,
  or row structs are never logged.
- Guard expensive Debug values with `Enabled` or a `slog.LogValuer`; prefer `LogAttrs` on hot paths.

## Logger setup and levels

```go
var level = new(slog.LevelVar) // Info by default

func newLogger(w io.Writer) *slog.Logger {
	return slog.New(slog.NewJSONHandler(w, &slog.HandlerOptions{
		Level: level,
	}))
}
```

- Create the logger in `main` and pass it; `slog.SetDefault` only wires top-level functions and old `log.Printf`
  callers, not the app's API.
- Debug is diagnosis detail, Info an outcome, Warn a handled degradation, Error a failure a human must act on. Do not
  log expected validation failures at Error.
- `With` adds request fields once, `WithGroup` namespaces, and `LogAttrs` is a more efficient `Logger.Log` for `Attr`
  values (avoids `[]any` boxing on the call path, though handlers may still allocate). Store `*slog.Logger` in a request
  context or pass it explicitly; do not use package globals.
- `ReplaceAttr` redacts known keys and can normalize timestamps/levels; a redacting `LogValue` cannot be forgotten.
  Never log an entire request, config, or database row; log explicit fields.
- A library must return `error`, not log and return; the caller logs once with correlation and causal chain. Avoid
  duplicate logs at every layer.
- Test a custom `slog.Handler` with `testing/slogtest.TestHandler` or `slogtest.Run`: both drive the logger API and
  check output structure (groups, time/level/message keys, attributes). If a handler drops an attribute intentionally,
  the results function must assert its absence.

## Request and trace correlation

- Accept `X-Request-ID` only from a trusted proxy after a length and charset check; otherwise generate one (`uuid` or
  `crypto/rand.Text()`).
- Keep it in an unexported context key (`../context/context.md`), echo it, log it on every line, and never use it as a
  metric label or in SQL, HTML, or a shell. Middleware:
  [`../http-services/middleware.md`](../http-services/middleware.md).
- Log both request ID and trace ID, and send only `traceparent`/`tracestate` between services. Do not trust inbound
  trace context for authorization.
- Access-log at the edge with method, sanitized route/path (no query string), status, duration, request ID, and
  authenticated principal reference if allowed; never log bodies, cookies, tokens, or full URLs.
- Panic recovery at the outermost middleware: log error + `debug.Stack()` with request ID. If headers are already sent,
  abort/close rather than writing a second status; if not, return 500 with a generic body.
- Correlate logs to traces via the span's trace/span IDs from the request context; keep log volume bounded and sample
  noisy Debug paths.

## Audit events

- Keep audit logs separate from debug/access logs: schema, retention, access controls, and append-only/tamper-evident
  storage are security requirements.
- Record actor, action, target, tenant, outcome, timestamp, request ID, and authorization decision; never record
  passwords, tokens, cookies, or full sensitive payloads.
- Emit audit events server-side for security-relevant successes and denials, including privileged/admin actions and
  authorization failures; do not rely on clients to report them.
- Make audit writes reliable and observable; a dropped audit event is a security finding, not a best-effort log line.

## Bad to good

```go
// Partial: logger *slog.Logger, requests *prometheus.CounterVec, r *http.Request.
// Bad: logs PII/secrets and uses unbounded metric labels.
func observeBad(logger *slog.Logger, requests *prometheus.CounterVec, r *http.Request, email, token, userID string, err error) {
	logger.Info("login", "email", email, "token", token)
	requests.WithLabelValues(r.URL.Path, userID, err.Error()).Inc()
}
```

```go
// Partial: logger *slog.Logger, requests *prometheus.CounterVec, r *http.Request,
// routePattern and statusClass are app helpers.
// Good: redacted structured logs, bounded labels, and route template.
func observeGood(logger *slog.Logger, requests *prometheus.CounterVec, r *http.Request, userRedacted string, status int) {
	logger.Info("login failed", "user_ref", userRedacted, "reason", "invalid_credentials")
	requests.WithLabelValues(routePattern(r), r.Method, statusClass(status)).Inc()
}
```

## Checklist

- [ ] One JSON `slog` logger is injected from `main`; level is adjustable at runtime; stable keys and error attribute
      conventions are followed.
- [ ] No secrets/PII/body/query/auth headers are logged; redaction is centralized and tested; whole structs are not
      logged.
- [ ] Logs happen once at the boundary; libraries return wrapped errors.
- [ ] Request ID is validated/generated, stored in an unexported context key, echoed, logged, and never used as a
      label/query/HTML/shell input.
- [ ] Trace ID is correlated; W3C propagation is used without trusting inbound context for auth.
- [ ] Panic recovery logs stack once and returns 500 only before headers; access logs include method, sanitized route,
      status, duration, request ID.
- [ ] Expensive Debug values use `Enabled`/`LogValuer`; hot paths use `LogAttrs`.

## Related references

- Read `../http-services/middleware.md` for request-ID, logging, recovery, and cross-origin middleware ordering.
- Read `../security/security.md` for redaction, secret handling, and trust boundaries.

## Sources

- [`log/slog`](https://pkg.go.dev/log/slog)
- [`log/slog.HandlerOptions`](https://pkg.go.dev/log/slog#HandlerOptions)
- [`testing/slogtest`](https://pkg.go.dev/testing/slogtest)
- [`crypto/rand.Text`](https://pkg.go.dev/crypto/rand#Text)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
