# HTTP Client and Transport

## Read this when

Writing an HTTP client, tuning a transport, setting timeouts, closing/draining response bodies, checking status/decode
limits, handling redirects, validating user URLs (SSRF), or configuring TLS/auth for outbound calls.

**Version:** Go 1.27.x, standard library. Go 1.27's Transport automatically drains unread HTTP/1 response bodies
asynchronously up to 50 ms or 256 KiB; `url.URL.Clone`/`url.Values.Clone` are Go 1.27.

## Hard rules

- `http.DefaultClient` has no timeout and can hang forever; never use `http.Get` or `http.DefaultClient` in production.
  Build one shared client with a timeout and a cloned, tuned transport.
- Close the response body on every path. Go 1.27's Transport automatically drains unread HTTP/1 response bodies
  asynchronously up to 50 ms or 256 KiB; do not add manual drain loops for small bodies. HTTP/2 does not need draining.
- Check the status code before decoding, and cap the response body size.
- Pass the caller's context, and validate a user-supplied URL at dial time (SSRF), including after each redirect.
- Keep TLS verification on, use current 1.27.x defaults, and do not set `CurvePreferences` by habit; TLS/PQC policy is
  in `../security/crypto-tls-fips.md`.
- Do not put long-lived tokens in query strings or logs; send bearer tokens in headers over TLS and redact them from
  errors/traces.
- Do not follow redirects across origins with credentials; configure `CheckRedirect` to strip sensitive headers or stop
  when the origin changes.
- Validate a token's issuer/audience and expiry with a vetted library; do not decode-unverified tokens to make
  authorization decisions.

## Client and transport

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

- `Client.Timeout` covers connection time, redirects, and reading the response body; zero means no timeout. Set
  per-request context deadlines as well when the operation has a tighter budget.
- Clone `http.DefaultTransport` before tuning; don't mutate shared transports after use. Reuse one client/transport;
  they are safe for concurrent use.
- Set `ResponseHeaderTimeout`, `TLSHandshakeTimeout`, idle/connection limits, and `IdleConnTimeout` deliberately; bound
  total attempts and response sizes.
- Always close the response body. Closing an unread HTTP/1 body triggers Go 1.27 bounded auto-drain (50 ms/256 KiB);
  manual drain is redundant for small bodies; keep it for large/slow bodies if reuse matters. HTTP/2 needs none.
- Check status before decoding and cap response bodies with `io.LimitReader`; read `max+1` bytes and reject overflow.
  For streaming responses, keep the body open only as long as needed and close on cancellation.
- `url.URL.Clone()` and `url.Values.Clone()` (Go 1.27) copy before mutation; never mutate shared/cloned URL values
  across requests.
- Use `Transport.Proxy` from the cloned default or an explicit proxy config; proxy environment variables can affect
  egress policy, so include them in SSRF review.

## SSRF, redirects, TLS, and auth

- Validate a user-supplied URL before requesting it (SSRF). Restrict scheme to HTTP/HTTPS, reject credentials in URLs,
  and check the resolved IP at dial time (`net.Dialer.Control`/custom `DialContext`), not only the hostname; revalidate
  after each redirect (`../networking/addresses-and-dns.md`).
- Do not follow redirects across origins with credentials; configure `CheckRedirect` to strip sensitive headers
  (`Authorization`, cookies) or stop when the origin changes. The default policy stops after 10 redirects; make the
  policy explicit for sensitive clients.
- The standard library cookie jar is RFC 6265 domain/path-scoped, not origin-scoped (cookies are not isolated by scheme
  or port); still do not copy cookies across hosts or forward `Authorization` to untrusted upstreams.
- Keep TLS 1.2 as the floor and prefer TLS 1.3 where clients support it. Keep verification on and do not lower
  `MinVersion` or enable 3DES/RSA-only exchange. See `../security/security.md` for PQC/FIPS GODEBUGs and ML-DSA
  certificates; custom `CurvePreferences` can disable PQ key exchange.
- Use `http.CrossOriginProtection` on the server side (see `../http-services/http-services.md`): it rejects unsafe
  cross-origin browser requests using Fetch metadata and Origin/Host comparison; it is not a CSRF token for non-browser
  clients or state-changing GETs.
- Keep `http.MaxBytesReader` on every request body (server) and bounded reads on every response body (client). Set
  security headers at the edge or in server middleware; limit upload size and multipart memory and delete temporary
  files.
- At the client layer, never log tokens/headers; redact auth headers in transport/error logs; validate tokens with
  issuer/audience/expiry via a vetted library. See `../auth-and-sessions/auth-and-sessions.md` for auth rules.

## Bad to good

```go
// Partial: imports context, io, and net/http; client is the app's shared timeout client.
// Bad: default client, ignored context/status/body close, manual drain, no bounds.
func fetch(ctx context.Context, client *http.Client, rawURL string) ([]byte, error) {
	resp, err := http.Get(rawURL)
	if err != nil {
		return nil, err
	}
	io.Copy(io.Discard, resp.Body) // redundant manual drain for small bodies; auto-drain is bounded
	body, err := io.ReadAll(resp.Body)
	resp.Body.Close()
	return body, err
}
```

```go
// Partial: imports context, errors, fmt, io, and net/http; client is the app's shared timeout client.
// Good: shared timeout client, body close, status check, bounded read, safe errors.
func fetch(ctx context.Context, client *http.Client, rawURL string) ([]byte, error) {
	if client == nil || client.Timeout <= 0 {
		return nil, errors.New("client must have a positive timeout")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, fmt.Errorf("build request: %w", err)
	}
	target := req.URL.Host + req.URL.Path
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("get %s: %w", target, err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("get %s: status %d", target, resp.StatusCode)
	}
	const maxBody = 2 << 20
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBody+1))
	if err != nil {
		return nil, fmt.Errorf("read %s: %w", target, err)
	}
	if len(body) > maxBody {
		return nil, fmt.Errorf("get %s: body exceeds %d bytes", target, maxBody)
	}
	return body, nil
}
```

Test against `httptest.NewServer` (or `httptest.NewTestServer` with `synctest` for timer paths): assert the client
timeout fires, a non-2xx response is not decoded, an oversized body is rejected, a non-idempotent request is not
retried, and canceling the request context produces an error matching `errors.Is(err, context.Canceled)`.

## Checklist

- [ ] One shared client/transport with explicit timeout, header/TLS/idle timeouts, and bounded idle/connection limits;
      no `DefaultClient`/`http.Get`.
- [ ] Bodies close on every path; Go 1.27 auto-drain not duplicated; large/slow manual drains justified; HTTP/2
      understood.
- [ ] Status is checked before decoding; response body reads are bounded and streaming responses close on cancellation.
- [ ] User URLs are validated at dial time (scheme/host/IP/redirects); redirects strip sensitive headers and have an
      explicit policy.
- [ ] TLS verification and 1.27 defaults stay on; no `CurvePreferences` by habit; PQC/FIPS link is followed.
- [ ] Auth headers/tokens are never logged or put in URLs; token validation uses a vetted library; server
      CrossOriginProtection limits are understood.
- [ ] Tests cover timeout, cancellation, non-2xx not decoded, oversized body, redirect origin change, and
      SSRF/private-IP rejection.

## Related references

- Read `../networking/addresses-and-dns.md` for dial-time IP validation, DNS, and SSRF ranges.
- Read `../auth-and-sessions/auth-and-sessions.md` for token validation, sessions, and cookie/redirect security.

## Sources

- [`net/http.Client`](https://pkg.go.dev/net/http#Client)
- [`net/http.Transport`](https://pkg.go.dev/net/http#Transport)
- [`net/http.CheckRedirect`](https://pkg.go.dev/net/http#Client.CheckRedirect)
- [Better HTTP/1 connection reuse](https://go.dev/blog/http-connection-reuse)
- [Go PQC guidance](https://go.dev/blog/go-256ecc-pqc)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
