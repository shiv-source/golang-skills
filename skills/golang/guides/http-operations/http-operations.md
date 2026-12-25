# HTTP Client and Operations

## Read this when

Building or reviewing an HTTP client, adding retries, pagination, or
reverse-proxy behavior. Authentication and sessions are in
`../auth-and-sessions/auth-and-sessions.md`; production telemetry is in
[`../observability/observability.md`](../observability/observability.md); server
handlers are in
[`../http-services/http-services.md`](../http-services/http-services.md);
streaming is in `../streaming-and-realtime/streaming-and-realtime.md`.

**Version:** Go 1.27.x, standard library only.

## Hard rules

- `http.DefaultClient` has no timeout and can hang forever; build one shared
  client with a timeout and a cloned, tuned transport.
- Close the response body on every path. Go 1.27's Transport automatically
  drains unread HTTP/1 response bodies asynchronously up to 50 ms or 256 KB; do
  not add manual drain loops just to reuse connections.
- Retry only idempotent requests, with jitter, a total deadline, a bounded
  attempt count, and `Retry-After`; a retried POST carries an idempotency key.
- Check the status code before decoding, and cap the response body size.
- Pass the caller's context, and validate a user-supplied URL at dial time
  (SSRF), including after each redirect.
- Keep TLS verification on, use current 1.27.x defaults, and do not set
  `CurvePreferences` by habit; TLS/PQC policy is in
  `../security/crypto-tls-fips.md`.
- Do not put long-lived tokens in query strings or logs; send bearer tokens in
  headers over TLS and strip sensitive headers on cross-origin redirects.
- Prefer cursor/keyset pagination with capped page sizes; in reverse proxies use
  `Rewrite`, strip untrusted forwarded headers, and never forward
  `Authorization` to an untrusted upstream.

## Route this topic

| Task or need                                                                                       | Read                                                                 |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Client/transport tuning, timeouts, body drain/limits, status handling, SSRF/redirect/TLS, Bad/Good | [client-and-transport.md](client-and-transport.md)                   |
| Retry/idempotency/rate limits/circuit breaker/`Retry-After`, cursor/keyset pagination              | [retries-and-pagination.md](retries-and-pagination.md)               |
| Reverse proxy `Rewrite`, forwarded/auth headers, error handling, streaming, outbound telemetry     | [reverse-proxies-and-telemetry.md](reverse-proxies-and-telemetry.md) |
| Inbound/outbound webhooks, signatures, replay, retries, SSRF                                       | [webhooks.md](webhooks.md)                                           |

Load the hub plus one leaf; add a second leaf only for a cross-layer review.

## Related references

- Read `../security/security.md` for TLS/PQC, SSRF, secrets, and trust
  boundaries.
- Read `../auth-and-sessions/auth-and-sessions.md` for JWT/OIDC, cookies, CSRF,
  and session rules.

## Sources

- [`net/http`](https://pkg.go.dev/net/http)
- [`net/http/httputil`](https://pkg.go.dev/net/http/httputil)
- [Better HTTP/1 connection reuse](https://go.dev/blog/http-connection-reuse)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go PQC guidance](https://go.dev/blog/go-256ecc-pqc)
