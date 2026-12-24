# HTTP client and operations

## Read this when

Building or reviewing an HTTP client, adding retries, pagination, or
reverse-proxy behavior. Authentication and sessions are in
`../auth-and-sessions/auth-and-sessions.md`; production telemetry is in
[`../observability/observability.md`](../observability/observability.md); server handlers are in
[`../http-services/http-services.md`](../http-services/http-services.md); streaming is in
`../streaming-and-realtime/streaming-and-realtime.md`.

**Version:** Go 1.27.x, standard library only.

## Hard rules

- `http.DefaultClient` has no timeout and can hang forever; build one shared
  client with a timeout and a cloned, tuned transport.
- Close the response body on every path. Go 1.27's Transport automatically
  drains unread HTTP/1 response bodies asynchronously up to 50 ms or 256 KB;
  do not add manual drain loops just to reuse connections.
- Retry only idempotent requests, with jitter, a total deadline, a bounded
  attempt count, and `Retry-After`; a retried POST carries an idempotency key.
- Check the status code before decoding, and cap the response body size.
- Pass the caller's context, and validate a user-supplied URL at dial time
  (SSRF), including after each redirect.
- Keep TLS verification on, use current 1.27.x defaults, and do not set
  `CurvePreferences` by habit; TLS/PQC policy is in `../security/security.md`.

## Client

Never use `http.Get` or `http.DefaultClient` in production.

```go
base, ok := http.DefaultTransport.(*http.Transport)
if !ok {
	return errors.New("default transport is not *http.Transport")
}
transport := base.Clone()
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
defer func() { _ = resp.Body.Close() }()
```

- Set a client timeout. A zero timeout can hang forever.
- Reuse one client and transport; they are safe for concurrent use.
- Always close the response body. In Go 1.27, closing an unread HTTP/1 body
  triggers automatic bounded drain for connection reuse; manual
  `io.Copy(io.Discard, resp.Body)` draining is no longer required. HTTP/2 does
  not need draining.
- Check the status code before decoding, and cap response bodies with
  `io.LimitReader`.
- Validate a user-supplied URL before requesting it (SSRF). Check the resolved
  IP at dial time, not only the hostname, and revalidate after each redirect.
- `url.URL.Clone()` and `url.Values.Clone()` (Go 1.27) copy before mutation.

## Security

- Use `http.CrossOriginProtection` on the server side (see `../http-services/http-services.md`):
  it rejects unsafe cross-origin browser requests using Fetch metadata and
  Origin/Host comparison; it is not a CSRF token for non-browser clients or
  state-changing GETs.
- Keep `http.MaxBytesReader` on every request body (server) and bounded reads
  on every response body (client).
- TLS 1.2 is the floor; prefer TLS 1.3 where clients support it. Keep
  verification on and do not lower `MinVersion` or enable 3DES/RSA-only
  exchange. See `../security/security.md` for PQC/FIPS GODEBUGs and ML-DSA certificates;
  custom `CurvePreferences` can disable PQ key exchange.
- Set security headers at the edge or in server middleware; limit upload size
  and multipart memory and delete temporary files.

## Auth and sessions

Cookie, CSRF, JWT/OIDC, session, and authorization rules are owned by
`../auth-and-sessions/auth-and-sessions.md`. At the client layer:

- Do not put long-lived tokens in query strings or logs; send bearer tokens in
  headers over TLS and redact them from errors/traces.
- Do not follow redirects across origins with credentials; configure
  `CheckRedirect` to strip sensitive headers or stop when the origin changes.
- Validate a token's issuer/audience and expiry with a vetted library; do not
  decode-unverified tokens to make authorization decisions.
- Use `http.CrossOriginProtection` on the server side (see `../http-services/http-services.md`)
  and CSRF tokens where cookie-auth mutations cross origins
  (`../auth-and-sessions/auth-and-sessions.md`).

## Retries, idempotency, and rate limits

- Retry only idempotent requests, or a POST that carries an idempotency key with
  a stored result.
- Retry `429`, `5xx`, and transient network errors; do not retry `4xx` validation
  failures.
- Use jitter, a total deadline, a bounded attempt count, and a retry budget.
- Honor `Retry-After`. Do not retry a non-idempotent request without a key.
- Use a circuit breaker when a dependency is failing; do not retry into an
  outage.
- Rate limit per tenant and per IP; return `429` with `Retry-After`. Return
  `503` when overloaded, and bound every queue.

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

- `Rewrite` receives both inbound and outbound requests, so a client cannot
  remove headers by marking them hop-by-hop.
- Strip or set forwarded headers deliberately.
- Do not forward the `Authorization` header to an untrusted upstream.

## Telemetry

Outbound calls belong to the caller's trace: pass the request `ctx` so
`otelhttp.NewTransport` can continue it. Logging, metrics, traces, and health
checks are in [`../observability/observability.md`](../observability/observability.md).

## Bad to good

```go
// Bad: default client, ignored status/body close, manual drain, no bounds.
func fetch(ctx context.Context, url string) ([]byte, error) {
	resp, err := http.Get(url)
	if err != nil {
		return nil, err
	}
	io.Copy(io.Discard, resp.Body) // manual drain no longer needed in Go 1.27
	body, err := io.ReadAll(resp.Body)
	resp.Body.Close()
	return body, err
}
```

```go
// Good: shared timeout client, body close, status check, bounded read.
func fetch(ctx context.Context, client *http.Client, url string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, fmt.Errorf("build request: %w", err)
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("get %s: %w", url, err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("get %s: status %d", url, resp.StatusCode)
	}
	const maxBody = 2 << 20
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBody+1))
	if err != nil {
		return nil, fmt.Errorf("read %s: %w", url, err)
	}
	if len(body) > maxBody {
		return nil, fmt.Errorf("get %s: body exceeds %d bytes", url, maxBody)
	}
	return body, nil
}
```

## Verify

```bash
go vet ./...
go test -race ./...
```

Test against `httptest.NewServer` (or `NewTestServer` with `synctest`): assert
the client timeout fires, a non-2xx response is not decoded, a non-idempotent
request is not retried, and an oversized body is rejected. Cancel the request
context and assert `errors.Is(err, context.Canceled)`.

## Related references

- Read `../security/security.md` for TLS/PQC, SSRF, secrets, and trust boundaries.
- Read `../auth-and-sessions/auth-and-sessions.md` for JWT/OIDC, cookies, CSRF, and session rules.

## Sources

- [`net/http`](https://pkg.go.dev/net/http)
- [`net/http/httputil`](https://pkg.go.dev/net/http/httputil)
- [Better HTTP/1 connection reuse](https://go.dev/blog/http-connection-reuse)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go PQC guidance](https://go.dev/blog/go-256ecc-pqc)
