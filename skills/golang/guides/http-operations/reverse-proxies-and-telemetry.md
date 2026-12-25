# Reverse Proxies and Telemetry

## Read this when

Configuring `httputil.ReverseProxy`, rewriting upstream requests/headers, handling
proxy errors/streaming, or wiring outbound telemetry and correlation.

**Version:** Go 1.27.x, standard library. `httputil.ReverseProxy.Rewrite` and
`ProxyRequest` replace the deprecated insecure `Director`; `SetURL` and
`SetXForwarded` are the supported helpers.

## Hard rules

- Use `Rewrite`, not the deprecated `Director`. `ReverseProxy.Rewrite` receives
  a `*ProxyRequest` with inbound (`In`) and outbound (`Out`) requests;
  hop-by-hop headers and inbound `Forwarded`, `X-Forwarded-For`,
  `X-Forwarded-Host`, and `X-Forwarded-Proto` are removed from `Out` before
  `Rewrite`. Other `X-Forwarded-*` headers (such as `X-Forwarded-Port`) are not
  stripped automatically—remove them explicitly.
- Do not modify `ProxyRequest.In`; modify/replace `Out`. `Rewrite` must not
  access the `ProxyRequest` or its contents after returning.
- Strip or set forwarded headers deliberately. At an edge proxy facing
  untrusted clients, call `SetXForwarded()` to overwrite `X-Forwarded-For` with
  the direct peer and set Host/Proto. Copy/append inbound `X-Forwarded-For`
  only when the immediate peer is a configured trusted proxy and the chain is
  sanitized; never trust client-supplied forwarded headers.
- Do not forward the `Authorization` header (or cookies) to an untrusted
  upstream; strip sensitive headers and add upstream credentials deliberately.
- Configure a bounded `Transport` with timeouts and connection limits; never
  leave the default transport with no timeout for upstream calls.
- Return a generic error (502) to clients on upstream failure; log the cause
  without tokens/headers; do not leak upstream URLs or internal details.
- Preserve the caller's context and trace through outbound calls; pass the
  request `ctx` so `otelhttp.NewTransport` continues the trace.
- Do not log request/response bodies, query strings, auth headers, or cookies;
  bound metrics labels and follow `../observability/observability.md`.

## Rewriting and forwarding headers

```go
proxy := &httputil.ReverseProxy{
	Rewrite: func(pr *httputil.ProxyRequest) {
		pr.SetURL(target)
		pr.SetXForwarded()
	},
}
```

- `Rewrite` receives both inbound and outbound requests, so a client cannot
  remove headers by marking them hop-by-hop. Strip or set forwarded headers
  deliberately.
- `ProxyRequest.SetURL` sets the outbound scheme/host and joins paths; validate
  the target upstream from a fixed configuration/allowlist, never from
  untrusted request input (avoid an open proxy).
- `SetXForwarded` sets `X-Forwarded-For` to the client (direct peer) address and
  sets `X-Forwarded-Host`/`X-Forwarded-Proto` from the inbound request. If an
  outbound `X-Forwarded-For` already exists, it appends the client IP. At the
  edge, let it overwrite/initialize the header. Append an inbound chain only
  when the immediate peer is a configured trusted proxy and you have sanitized
  untrusted values first (copy `In.Header["X-Forwarded-For"]` before calling
  `SetXForwarded`).
- Hop-by-hop headers and unparsable query parameters are removed before
  `Rewrite`. Copying raw query strings can change interpretation between proxy
  and backend; validate/normalize query handling deliberately.
- Set upstream `Host`/SNI intentionally; TLS to the upstream must verify
  certificates (use a configured `Transport` with `TLSClientConfig`, never
  `InsecureSkipVerify`). Route only allowlisted hosts/ports to prevent SSRF via
  proxy configuration.
- Strip inbound `Authorization`/cookies unless the upstream is trusted for them;
  add service credentials only on the outbound side and never log them.
- Do not forward `Connection`-nominated headers or trust `X-Forwarded-*` for
  authorization; derive the client identity from a trusted proxy configuration.

## Errors, streaming, and lifecycle

- Set `ErrorHandler` to log the upstream error (redacted) and write a generic
  `502 Bad Gateway` with no upstream detail; default logs via the standard
  logger, which may not match structured logging.
- `ReverseProxy` handles WebSocket/HTTP upgrades and streaming responses; for
  streaming flush behavior, set `FlushInterval` (negative means flush after
  each write; zero disables periodic flushing; streaming responses with
  `ContentLength == -1` flush immediately) and test through the real proxy.
- Configure `Transport` timeouts (`ResponseHeaderTimeout`, idle/connect timeouts,
  `TLSHandshakeTimeout`) and a bounded response/body policy; long-lived streams
  need explicit deadlines/readiness and shutdown.
- `ModifyResponse` may change backend responses but runs after hop-by-hop
  removal; use it deliberately for header policy and return an error for
  disallowed responses.
- Set `BufferPool` only with a measured allocation need; ensure pooled buffers
  are never reused concurrently or after return.
- On shutdown, stop accepting new proxy requests, cancel in-flight requests via
  context, wait with a deadline, and close idle upstream connections.
- Test proxy behavior with `httptest.NewServer` upstreams: forwarded headers,
  authorization stripping, host allowlist, error 502 shape, streaming flush
  timing, redirect/upgrade handling, and shutdown.

## Outbound telemetry and verification

Outbound calls belong to the caller's trace: pass the request `ctx` so
`otelhttp.NewTransport` can continue it. Logging, metrics, traces, and health
checks are in [`../observability/observability.md`](../observability/observability.md).

- Propagate request ID and W3C trace context to upstreams; do not trust inbound
  trace/request IDs for security decisions.
- Record proxy metrics with bounded labels: upstream route/service, status
  class, latency histogram, error class; never tenant/user/raw path/query. Log
  upstream errors with request ID and causal chain, no secrets or bodies.
- Health checks on the proxy process should check its own readiness; upstream
  health belongs in dependency checks/monitoring, not the public `/livez`.
- Verify with `go vet ./...`, `go test -race ./...`, and
  `httptest.NewServer` tests; confirm `Rewrite` behavior and that no
  `Director` remains in new code.

## Checklist

- [ ] `Rewrite` (not `Director`) is used; `In` is untouched, hop-by-hop and
      inbound forwarded headers are handled, and `Out` target is allowlisted.
- [ ] Forwarded headers are set/overwritten at the edge and appended only
      across configured trusted proxies (inbound forwarded headers are
      sanitized); `Authorization`/cookies are stripped unless upstream is trusted.
- [ ] Upstream transport has timeouts/connection limits and verified TLS; no
      open-proxy target selection from request input.
- [ ] `ErrorHandler` returns a generic 502 and logs cause redacted; streaming
      flushes and shutdown are configured and tested.
- [ ] Caller ctx/trace propagation and bounded telemetry labels are in place;
      request IDs/logs never include secrets or bodies.
- [ ] Tests cover forwarded headers, auth stripping, allowlist/SSRF, error
      shape, streaming/upgrade, and shutdown.

## Related references

- Read `../observability/observability.md` for structured logs, metrics, traces,
  and health/pprof separation.
- Read `../security/trust-boundaries.md` for SSRF, header trust, auth stripping,
  and untrusted input rules.

## Sources

- [`net/http/httputil.ReverseProxy`](https://pkg.go.dev/net/http/httputil#ReverseProxy)
- [`net/http/httputil.ProxyRequest`](https://pkg.go.dev/net/http/httputil#ProxyRequest)
- [`net/http`](https://pkg.go.dev/net/http)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
