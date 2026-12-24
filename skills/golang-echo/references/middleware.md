# Echo v5 middleware and HTTP security

## Read this when

Ordering or configuring Echo middleware: levels, custom middleware, Recover,
RequestID/RequestLogger, CORS, CSRF, Secure headers, rate limits, BodyLimit,
Gzip/Proxy/Static cautions, KeyAuth, or JWT integration.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0 on 2026-12-25;
module declares `go 1.25.0`).

## Hard rules

- Registration order is chain order; first registered is outermost. `Pre`
  runs before routing; `Use`, group, and route middleware run after routing.
- `Recover` first; cheap rejects (CORS preflight, CSRF, rate/body limits)
  precede expensive auth; RequestID precedes RequestLogger; auth on protected
  groups.
- `CORS` uses explicit origins and `Use`, never `Pre` or wildcard+credentials.
  `CSRF` needs cookie flags plus `Sec-Fetch-Site`/token tests; `Secure` needs
  explicit HSTS/CSP (defaults off).
- Log allowlisted fields only; never credentials, cookies, tokens, queries, or
  bodies. `LogValuesFunc` is required for RequestLogger config.
- Rate-limit identity follows trusted `c.RealIP()`; use a shared store across
  instances. JWT is external `echo-jwt/v5` or owned strict middleware.

## Levels, order, and custom middleware

- `e.Pre(mw...)` wraps routing; use only `Rewrite`, `MethodOverride`, or
  trailing-slash middleware that changes what the router sees.
- `Use` runs after routing; `Group.Use` covers its prefix and implicit group
  404 routes; route middleware runs after group middleware. A→B→handler→B→A.
- Defensible order: `Recover`, `RequestID`,
  `RequestLogger`, `Secure`, `CORS`, `RateLimiter`, `BodyLimit`, protected-group
  auth, `ContextTimeout` where safe, `Gzip` inner. Per-user rate limits follow
  auth; auth sits on the group owning private data.
- `Skipper` is `func(*echo.Context) bool`; use it for health/metrics, never to
  broadly skip CSRF/auth. Custom middleware returns `next`'s error once and
  injects dependencies through closures; test order with counters/headers:

```go
func tagResponse(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c *echo.Context) error {
		c.Response().Header().Set("X-App", "orders")
		return next(c)
	}
}
```

## Recover, RequestID, and RequestLogger

- `Recover()` recovers panics anywhere in the chain, logs stack info
  (`StackSize` default 4 KB), and delegates to `HTTPErrorHandler`. v5.5.0
  rejects negative `StackSize`.
- `RequestID()` copies an inbound ID or generates one and sets the response
  header; `RequestIDHandler` can attach a logger. Trust inbound IDs only behind
  an overwriting proxy; otherwise generate crypto-random/UUIDv7.
- `RequestLoggerWithConfig` requires `LogValuesFunc` (`ToMiddleware` errors and
  the wrapper panics without it). Choose allowlisted fields explicitly
  (`LogMethod`, `LogStatus`, `LogLatency`, `LogError`, `LogURIPath`,
  `LogRequestID`); avoid `LogHeaders`/`LogQueryParams`/`LogFormValues`/`LogURI`
  unless known non-sensitive.

```go
e.Use(middleware.RequestIDWithConfig(middleware.RequestIDConfig{
	Generator: newRequestID, // app crypto-random/UUIDv7 generator
}))
e.Use(middleware.RequestLoggerWithConfig(middleware.RequestLoggerConfig{
	LogMethod: true, LogURIPath: true, LogStatus: true, LogLatency: true,
	LogValuesFunc: func(c *echo.Context, v middleware.RequestLoggerValues) error {
		logger.Info("request", "method", v.Method, "path", v.URIPath,
			"status", v.Status, "latency", v.Latency)
		return nil
	},
}))
```

`HandleError: true` calls `HTTPErrorHandler` before `LogValuesFunc` and commits
the response, so later middleware cannot change status/body; without it errors
bubble later. Decide which layer owns error rendering before enabling.

## CORS

- Use `CORS("https://app.example.com", ...)` or `CORSWithConfig`; `AllowOrigins`
  is mandatory unless `UnsafeAllowOriginFunc` replaces it. Zero origins fail
  `ToMiddleware` and panic in the constructor.
- Any `*` entry makes the origin wildcard; Echo refuses `*` with
  `AllowCredentials` (`ToMiddleware` error; `CORSWithConfig` panics). List
  trusted origins or validate full scheme/host/port dynamically; attackers
  register look-alike domains.
- Register before auth/CSRF so preflight succeeds. Empty `AllowMethods` uses
  the router's `Allow` header. Disallowed origins get no CORS headers; preflight
  returns 204 with `Vary: Origin`. v5.5.0 echoes request-origin spelling.

## CSRF and secure headers

- `middleware.CSRF()` uses `Sec-Fetch-Site`: `same-origin`/`none` pass on
  unsafe methods; `same-site`/`cross-site` reject unless `TrustedOrigins` match
  `Origin` or `AllowSecFetchSiteFunc` allows/blocks. Safe methods (`GET`,
  `HEAD`, `OPTIONS`, `TRACE`) bypass token validation.
- Token fallback runs when `Sec-Fetch-Site` is absent or the custom function
  falls back. Default `TokenLookup` is `header:X-CSRF-Token`; set cookie
  flags/path/domain deliberately (defaults false/false/SameSiteDefaultMode/no
  path). In v5.5.0 a `Sec-Fetch-Site` rejection calls `ErrorHandler`; nil gives
  an empty 200 OK—prefer a custom 403.
- `DefaultSecureConfig` sets `X-XSS-Protection`, `nosniff`, and `SAMEORIGIN`;
  HSTS/CSP are off. `SecureWithConfig` replaces defaults: start from
  `DefaultSecureConfig` and override or set every field. HSTS sends only when
  `HSTSMaxAge != 0` and `c.Scheme()` is `https` (trusted scheme needed). Set CSP
  for HTML, starting from `default-src 'self'`.

## Rate limiting, body, compression, proxy, static

- `RateLimiterWithConfig` requires a `Store`; `NewRateLimiterMemoryStore` is
  per-instance, not shared across replicas. Default identity is `c.RealIP()`;
  set trusted identity (`RealIP` after `IPExtractor`, API key, auth subject) and
  place per-IP limits before auth/per-user after auth. Extractor errors map to
  403; `DenyHandler` returns 429.
- `BodyLimit(bytes)` in v5 rejects oversized `Content-Length` early and wraps
  body reads; place before binding. v5.4.7 Gzip honors `Accept-Encoding` q-values
  and passes pre-encoded responses through; `x-gzip` request bodies decompress.
- After routing, `Proxy`/`Rewrite` reject `.`/`..` segments and absolute/relative
  rewrite targets (v5.4.7 fix); use `Pre` for `Rewrite` before routing. Proxy
  preserves derived `X-Real-IP`/`X-Forwarded-Proto` and strips other forwarded
  scheme headers; configure upstream trust (`operations.md`).
- Never rely on `middleware.Static` under `Use`/`Group.Use` for guarded files;
  use `Echo.Static`/group static and keep unescaping off (`routing.md`).
- `BodyDump` copies bodies (5 MB cap each) and can persist credentials; keep out
  of production or redact. `MethodOverride` goes in `Pre` before CSRF and cannot
  override POST to GET/HEAD/OPTIONS/TRACE/CONNECT.

## Auth middleware

- `KeyAuthWithConfig` validator is
  `func(c *echo.Context, key string, source middleware.ExtractorSource) (bool, error)`;
  `KeyLookup` supports header/query/form/cookie plus prefix stripping. Use
  constant-time comparisons; missing/invalid keys default 401;
  load keys from secrets.
- JWT is external `github.com/labstack/echo-jwt/v5`: verify algorithm allowlist,
  keys, issuer, audience, expiry; never accept `none`; map failures to 401
  without leaking parser detail; keep tokens out of logs.
- Apply auth after `Recover`, logging, CORS preflight, and cheap guards; put
  ownership/authorization checks where the data lives, not only globally.

## Bad to good

| Do not write | Write |
| --- | --- |
| `e.Pre(middleware.CORS(...))` or wildcard `*` + credentials | `e.Use` explicit origins / validated origin func |
| `Recover` last or omitted | `Recover` first |
| RequestLogger without `LogValuesFunc` / logging headers/URI | Allowlisted fields + callback |
| `SecureWithConfig` partial config losing defaults | Start from `DefaultSecureConfig` |
| Default rate identity behind proxy / memory store across replicas | Trusted `IPExtractor` + shared store |
| Auth before cheap rate/body/CORS rejects | Cheap rejects first; auth on protected groups |

## Checklist

- [ ] Order tested; Recover outermost; auth on owning groups.
- [ ] CORS explicit origins/Use; CSRF same-origin/cross-site/token/cookie tests.
- [ ] HSTS/CSP explicit; Secure defaults preserved.
- [ ] Rate identity trusted/shared store; Retry-After tested.
- [ ] Logger fields allowlisted; no secrets; HandleError semantics clear.

## Sources

- [Echo v5 middleware package](https://pkg.go.dev/github.com/labstack/echo/v5/middleware)
- [Echo v5 choose middleware](https://echo.labstack.com/middleware/)
- [CORS](https://echo.labstack.com/middleware/cors/),
  [CSRF](https://echo.labstack.com/middleware/csrf/),
  [Recover](https://echo.labstack.com/middleware/recover/)
- [Echo v5.5.0 middleware source](https://github.com/labstack/echo/tree/v5.5.0/middleware)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
- [Tomoda Hinata: Echo middleware guide (2026-06-28)](https://tomodahinata.com/en/blog/go-echo-middleware-cors-csrf-jwt-rate-limit-security-guide)
