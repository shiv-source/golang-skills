# HTTP client and operations

## Read this when

Building or reviewing an HTTP client, authenticating requests, adding retries,
pagination, or reverse-proxy behavior. Production telemetry is in
[`observability.md`](observability.md).

**Version:** Go 1.27.x, standard library only.

## Hard rules

- `http.DefaultClient` has no timeout and can hang forever; build one shared
  client with a timeout and a cloned, tuned transport.
- Close the response body on every path, and drain it when the connection should
  be reused.
- Retry only idempotent requests, with jitter, a total deadline, a bounded
  attempt count, and `Retry-After`; a retried POST carries an idempotency key.
- Check the status code before decoding, and cap the response body size.
- Pass the caller's context, and validate a user-supplied URL at dial time
  (SSRF), including after each redirect.

## Client

Never use `http.Get` or `http.DefaultClient` in production.

```go
transport := http.DefaultTransport.(*http.Transport).Clone()
transport.MaxIdleConns = 100
transport.MaxIdleConnsPerHost = 10
transport.MaxConnsPerHost = 20
transport.IdleConnTimeout = 90 * time.Second
transport.ResponseHeaderTimeout = 5 * time.Second
transport.TLSHandshakeTimeout = 5 * time.Second

client := &http.Client{
	Timeout:   10 * time.Second,
	Transport: transport,
}

req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
if err != nil {
	return err
}
resp, err := client.Do(req)
if err != nil {
	return err
}
defer resp.Body.Close()
```

- Set a client timeout. A zero timeout can hang forever.
- Reuse one client and transport; they are safe for concurrent use.
- Always close the response body.
- Retry only idempotent requests, with jitter, a total deadline, a retry
  budget, and respect for `Retry-After`. Use an idempotency key for a POST that
  must be safe to retry.
- Check the status code before decoding.
- Validate a user-supplied URL before requesting it (SSRF). Check the resolved
  IP at dial time, not only the hostname, and revalidate after each redirect.

## Security

- Use `http.CrossOriginProtection` for same-origin browser requests:

```go
protection := http.NewCrossOriginProtection()
if err := protection.AddTrustedOrigin("https://app.example.com"); err != nil {
	return err
}
handler = protection.Handler(handler)
```

`CrossOriginProtection` is origin-based browser protection, not a CSRF token.
It rejects unsafe cross-origin browser requests that carry Fetch metadata; it
does not protect non-browser clients or state-changing `GET`s. Keep safe-method
semantics and use a token where the threat model requires one.

- Keep `http.MaxBytesReader` on every request body.
- TLS 1.2 is the floor in 1.27; do not re-enable TLS 1.0/1.1, 3DES, or RSA-only
  key exchange.
- Set `X-Content-Type-Options: nosniff` and a content security policy at the
  edge or in middleware.
- Limit upload size and multipart memory; delete temporary files.

## Auth and sessions

- Use a maintained library; do not hand-roll JWT or password hashing.
- Validate a JWT's algorithm allowlist, `iss`, `aud`, `exp`, `nbf`, and clock
  skew. Fetch keys from the issuer's JWKS and cache them with rotation.
- Store a session as an opaque random ID, not as user data in the cookie.
- Set cookies with `Secure`, `HttpOnly`, and `SameSite=Lax` or `Strict`; use
  the `__Host-` prefix where possible.
- Rotate the session ID on login and privilege change. Set idle and absolute
  timeouts.
- Use CSRF tokens for cookie-authenticated state-changing requests; reject a
  missing or mismatched token before the handler runs.
- For CORS with credentials, return an explicit origin; never `*`.
- Do not reveal whether an account exists in a login error.

## Retries, idempotency, and rate limits

- Retry only idempotent requests, or a POST that carries an idempotency key with
  a stored result.
- Retry `429`, `5xx`, and transient network errors; do not retry `4xx` validation
  failures.
- Use jitter, a total deadline, a bounded attempt count, and a retry budget.
- Honor `Retry-After`. Do not retry a non-idempotent request without a key.
- Use a circuit breaker when a dependency is failing; do not retry into an
  outage.
- Rate limit per tenant and per IP; return `429` with `Retry-After`.
- Return `503` when overloaded, and bound every queue. Reject work rather than
  growing memory without limit.

## Pagination

- Prefer cursor or keyset pagination over offset for a large or changing set.
- Sort by a stable, unique key; include the key in the cursor.
- Cap `limit`; reject a negative or absurd page size.
- Make the cursor opaque and signed if the client must not forge it.
- Do not compute a total count on every page unless the API requires it.

## Reverse proxies

Use `Rewrite`, not the deprecated `Director`.

```go
proxy := &httputil.ReverseProxy{
	Rewrite: func(pr *httputil.ProxyRequest) {
		pr.SetURL(target)
		pr.SetXForwarded()
	},
}
```

- `Rewrite` receives both the inbound and outbound request, so a client cannot
  remove headers by marking them hop-by-hop.
- Strip or set forwarded headers deliberately.
- Do not forward the `Authorization` header to an untrusted upstream.

## Telemetry

Outbound calls belong to the caller's trace: pass the request `ctx` so
`otelhttp.NewTransport` can continue it. Logging, metrics, traces, and health
checks are in [`observability.md`](observability.md).

## Bad to good

| Bad | Good |
| --- | --- |
| `http.Get(url)` | A shared `&http.Client{Timeout: ...}` with a tuned transport |
| `resp, _ := client.Do(req)` without closing the body | Check the error and `defer resp.Body.Close()` on every path |
| Retrying every method until it succeeds | Retry idempotent calls only, with jitter, a deadline, and `Retry-After` |
| `io.ReadAll(resp.Body)` on an upstream response | `io.ReadAll(io.LimitReader(resp.Body, maxBytes+1))` |

## Verify

```bash
go vet ./...
go test -race ./...
```

Test against an `httptest.NewServer`: assert the client timeout fires, a non-2xx
response is not decoded, a non-idempotent request is not retried, and an
oversized body is rejected. Cancel the request context and assert
`errors.Is(err, context.Canceled)`. Server setup is in `testing.md#http-tests`.

## Sources

- [Go, `net/http`](https://pkg.go.dev/net/http)
- [Go, `net/http/httputil`](https://pkg.go.dev/net/http/httputil)
