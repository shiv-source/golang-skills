# Echo v5 middleware

## Read this when

Ordering or configuring Echo middleware: levels, CORS, CSRF, security headers,
rate limits, request IDs, logging, body/timeout guards, or custom middleware.
Policy: `../go-baseline.md#transport-headers-and-limits`; log schema:
`../go-baseline.md#logging`.

**Version:** Go 1.27.x. Echo v5.4.7 (module `go 1.25.0`), verified from the tag
on 2026-11-26.

## Hard rules

- Chain order is registration order. Within one level, the first registered is
  outermost.
- `Recover` first; without it a panic drops the connection.
- Cheap rejects (CORS preflight, CSRF, rate limit, body size) precede auth.
- CORS uses `Use`, never `Pre`; explicit origins; never `*` with credentials.
- `LogValuesFunc` is mandatory and `HandleError` commits. Never log credentials,
  cookies, tokens, or bodies.

## Levels and order

- `Pre` changes only the router's view (`Rewrite`, `MethodOverride`, trailing
  slash). `Use` runs after routing, then `Group.Use`, then route middleware.
- Defensible default order (not a docs mandate): `Recover`; `RequestID`;
  `RequestLogger`; `Secure`; `CORS`; `CSRF`; `RateLimiter`; `BodyLimit`;
  `ContextTimeout`; global auth; `Gzip`.
- This is the `Use` chain: auth before `Gzip` holds only when auth is global.
  `Gzip` compresses responses written by inner handlers; do not rely on it for
  error responses returned to the central handler.
- `RequestID` before logger; `CORS` before auth/CSRF; cheap rejects precede
  verification.
- `ContextTimeout` bounds auth and handler work; `DeadlineExceeded` maps to 503.
  For SSE, do not register it globally: use a per-route timeout or a skipper for
  SSE paths (`responses-and-errors.md#cancellation-and-timeouts`).
- `Skipper` is `func(*echo.Context) bool`; use it for health checks, not CSRF or
  auth.

Custom middleware returns `next`'s error once:

```go
func tagResponse(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c *echo.Context) error {
		c.Response().Header().Set("X-App", "orders")
		return next(c)
	}
}
```

## Request ID and logging

- `RequestIDWithConfig` copies `TargetHeader` (`X-Request-Id`) or generates a
  32-character random string, which is acceptable. A preferred generator is Go
  1.27's `uuid.NewV7().String()`: time-sortable, RFC 9562, random,
  dependency-free. Never use `math/rand`.
- It sets the response header only; no context value. Trust an inbound ID only
  behind an overwriting proxy (`../go-baseline.md#request-correlation`).
  `RequestIDHandler` receives the final ID; use it to attach a logger; the
  header is the only storage otherwise.

```go
// Partial: e is the Echo instance; uuid is the Go 1.27 standard package.
e.Use(middleware.RequestIDWithConfig(middleware.RequestIDConfig{
	Generator: func() string { return uuid.NewV7().String() },
}))
```

- `LogValuesFunc` is mandatory; without it `ToMiddleware` errors and
  `RequestLoggerWithConfig` panics. `HandleError` runs `HTTPErrorHandler` before
  the callback and commits, so earlier middleware cannot change status or body.
- Log only allowlisted `Log*` fields; `LogHeaders`, `LogQueryParams`, and
  `LogFormValues` can capture `Authorization`, cookies, or tokens. `LogURI`
  includes the query; `LogURIPath` does not.

## CORS

- Register with `Use`, after routing; when `AllowMethods` is empty it uses the
  router's `Allow` for the preflight `Access-Control-Allow-Methods`, and it must
  precede auth and CSRF.
- `AllowOrigins` is mandatory. Zero origins fail `ToMiddleware` and panic in
  `CORSWithConfig`; `UnsafeAllowOriginFunc` replaces the list. Match exact
  scheme, host, and port.
- Any `*` entry in `AllowOrigins` makes the origin wildcard. Echo refuses `*`
  with `AllowCredentials` in `ToMiddleware`, and `CORSWithConfig` panics.
- An unknown simple origin passes through; a disallowed preflight returns 204
  and still sets `Vary: Origin`, without CORS headers.

## CSRF and secure headers

- CSRF checks `Sec-Fetch-Site`: `same-origin`/`none` pass on unsafe methods;
  `same-site`/`cross-site` 403 unless `TrustedOrigins` or
  `AllowSecFetchSiteFunc` allows. `GET`, `HEAD`, `OPTIONS`, and `TRACE` are safe
  methods and bypass token validation.
- The token path runs only when `Sec-Fetch-Site` is absent or the custom function
  falls back; `TokenLookup` defaults to `header:X-CSRF-Token` and is
  constant-time.
- Set `CookieSecure`, `CookieHTTPOnly`, `CookieSameSite`, and `CookiePath`;
  defaults are false, false, `SameSiteDefaultMode`, and empty.
  `SameSiteNoneMode` forces Secure. CSRF is not CORS or auth.
- `DefaultSecureConfig` sets `X-XSS-Protection: 1; mode=block`, `nosniff`, and
  `SAMEORIGIN`; HSTS and CSP are off. `SecureWithConfig` inherits nothing: start
  from `DefaultSecureConfig` and override, or set every header field.
- HSTS is sent only when `HSTSMaxAge != 0` and `c.Scheme()` is `https`; a TLS
  proxy must make the scheme trusted. Set a CSP for HTML; policy is
  `../go-baseline.md#transport-headers-and-limits`.

## Rate limiting

- Default `IdentifierExtractor` is `c.RealIP()`; set client IP, API key, or
  auth subject explicitly. An extractor error maps to 403.
- `Store` is required; the memory store suits modest load, a multi-instance
  deployment needs a shared store. `DenyHandler` returns 429; replace it to add
  `Retry-After`.
- Proxy trap: with no `IPExtractor`, `RealIP` is the proxy, so every client
  shares one bucket; with a blindly trusted forwarded header, a client rotates
  identifiers and evades the limit. Configure `IPExtractor` once
  (`operations.md#proxy-address-and-scheme`) and use the same identity here.
- Per-IP limiting belongs before auth; a per-user limit belongs after auth.

## Auth and risky middleware

- Echo v5 does not ship a JWT middleware. Use a maintained v5 module or your
  own middleware: verify signature, algorithm allowlist, `iss`, `aud`, and
  expiry; never accept `none`. Policy is `../go-baseline.md#security`.
- `BodyDump` copies request and response bodies, capped at 5 MB each by default;
  it can persist credentials, so keep it out of production.
- `Context.JSONP` runs in the caller's page with the user's cookies. v5
  validates the callback and adds `nosniff`, but it must not carry
  authenticated data.

## Bad to good

| Do not write | Write |
| --- | --- |
| `e.Pre(middleware.CORS(...))` | `e.Use(...)` before auth |
| `CORS()` with no origins, or `*` with credentials | Explicit origins only |
| `HandleError: true` and a second write | Let the error handler write once |
| Logging headers, query tokens, or bodies | Allowlisted fields and IDs |
| `SecureWithConfig` with a partial config | Start from `DefaultSecureConfig`, then override |
| Default rate-limit identity behind a proxy | Configure `IPExtractor` |
| Trusting `X-Request-Id` from any client | Generate unless a proxy overwrites it |

## Checklist

- [ ] Global order as above; cheap rejects precede auth.
- [ ] CORS uses `Use`, explicit origins, and no wildcard with credentials; CSRF
      tests `same-origin`, `same-site`, no `Sec-Fetch-Site`, the token fallback,
      and cookie flags.
- [ ] HSTS/CSP explicit; rate identity trusted; no PII; JWT external.

## Sources

- [Echo v5 middleware package](https://pkg.go.dev/github.com/labstack/echo/v5/middleware)
- [Echo v5 middleware guide](https://echo.labstack.com/middleware/)
- [CSRF](https://echo.labstack.com/middleware/csrf/)
- [Echo repository, tag v5.4.7](https://github.com/labstack/echo/tree/v5.4.7)
