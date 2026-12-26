# Echo v5 middleware and HTTP security

## Read this when

Echo middleware: ordering, custom middleware, Recover, RequestID/Logger, CORS, CSRF, Secure, rate limits,
Proxy/Rewrite/BodyDump, auth, or JWT.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0, published 2026-12-12; module declares `go 1.25.0`).

## Hard rules

- First registered middleware is outermost; `Pre` runs before routing, `Use`/group/route middleware after routing.
- `Recover` first; cheap rejects (CORS preflight, CSRF, rate/body limits) precede expensive auth; RequestID precedes
  RequestLogger; auth on protected groups.
- `CORS` uses explicit origins and `Use`, never `Pre` or wildcard+credentials. `CSRF` needs cookie flags plus
  `Sec-Fetch-Site`/token tests; `Secure` needs explicit HSTS/CSP (defaults off).
- Log allowlisted fields only, never credentials/cookies/tokens/queries/bodies; `LogValuesFunc` is required.
- Rate-limit identity follows trusted `c.RealIP()`; use a shared store. JWT is external `echo-jwt/v5` or strict owned
  middleware.

## Levels, order, and custom middleware

- `e.Pre(mw...)` wraps routing; use only `Rewrite`, `MethodOverride`, or trailing-slash middleware.
- `Use` runs after routing; `Group.Use` covers its prefix and implicit 404 routes; route middleware runs after group
  middleware.
- Defensible order: `Recover`, `RequestID`, `RequestLogger`, `Secure`, `CORS`, `RateLimiter`, `BodyLimit`,
  protected-group auth, `ContextTimeout` where safe, `Gzip` inner; per-user limits follow auth.
- `Skipper` is `func(*echo.Context) bool`; use it for health/metrics, never to skip CSRF/auth. Custom middleware returns
  `next`'s error once and injects dependencies through closures; test order with counters/headers:

```go
func tagResponse(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c *echo.Context) error {
		c.Response().Header().Set("X-App", "api")
		return next(c)
	}
}
```

## Recover, RequestID, and RequestLogger

- `Recover()` returns `PanicStackError` (`StackSize` default 4 KB; negative rejected in v5.5.0), or the recovered error
  when `DisablePrintStack` is true. It does not log; log the stack centrally and send clients only a safe 5xx.
- `RequestID()` copies an inbound ID (default header `X-Request-Id`) or generates a 32-char crypto-random ID and sets
  the response header; `RequestIDHandler(c, id)` can attach a logger. Trust inbound IDs only behind an overwriting
  proxy.
- `RequestLogger()` default logs full `URI` (including query), user agent, host, and remote IP; prefer
  `RequestLoggerWithConfig` with allowlisted fields (`LogMethod`, `LogStatus`, `LogLatency`, `LogURIPath`,
  `LogRequestID`), avoiding `LogHeaders`/`LogQueryParams`/`LogFormValues`/`LogURI` unless non-sensitive. `LogValuesFunc`
  is required (`ToMiddleware` errors; wrapper panics without it); `RequestLoggerValues.Error` comes from the chain error
  and should be logged only when safe.

```go
// Partial: e, logger, and newRequestID are app-supplied.
e.Use(middleware.RequestIDWithConfig(middleware.RequestIDConfig{
	Generator: newRequestID,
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

`HandleError: true` calls `HTTPErrorHandler` before `LogValuesFunc`; the error handler commits the response, so later
middleware cannot change status/body.

## CORS

- `CORS(...)`/`CORSWithConfig` require `AllowOrigins` unless `UnsafeAllowOriginFunc` is set; zero origins fail
  `ToMiddleware` and panic. Echo rejects `*` with `AllowCredentials`; list trusted origins or validate dynamically.
  v5.5.0 echoes the request's origin spelling.
- Register before auth/CSRF. Empty `AllowMethods` uses router `Allow` when present, else Echo defaults. Disallowed
  preflights return 204 with only `Vary: Origin`; allowed add `Vary: Origin` and `Access-Control-Request-*`.

## CSRF and secure headers

- `middleware.CSRF()` uses `Sec-Fetch-Site`: `same-origin`/`none` pass on unsafe methods; `same-site`/`cross-site`
  reject unless `TrustedOrigins` match `Origin` or `AllowSecFetchSiteFunc` allows/blocks. Safe methods (`GET`, `HEAD`,
  `OPTIONS`, `TRACE`) bypass token validation.
- Token fallback runs when `Sec-Fetch-Site` is absent or the custom function declines. Default `TokenLookup` is
  `header:X-CSRF-Token`; set cookie flags/path/domain deliberately (defaults name `_csrf`, MaxAge 86400,
  false/false/SameSiteDefaultMode/no path; `None` forces `Secure`). A `Sec-Fetch-Site` rejection with nil `ErrorHandler`
  returns the error (default 403); v5.5.0 calls `ErrorHandler` too. Returning nil without writing yields empty 200;
  return a deliberate 403.
- `DefaultSecureConfig` sets `X-XSS-Protection`, `nosniff`, and `SAMEORIGIN`; HSTS/CSP are off. `SecureWithConfig`
  replaces defaults: start from `DefaultSecureConfig` and set every field. HSTS needs `HSTSMaxAge != 0` and `https`;
  start CSP from `default-src 'self'`.

## Rate limiting, body, compression, proxy, static

- `RateLimiterWithConfig` requires a `Store`; `NewRateLimiterMemoryStore` is per-instance, not shared across replicas.
  Default identity is `c.RealIP()`; use trusted identity (`RealIP` after `IPExtractor`, API key, auth subject), per-IP
  limits before auth and per-user after. Default extractor errors map to 403; default `DenyHandler` returns 429. Stores
  implementing `RateLimiterStoreContext`/`AllowContext` can set `Retry-After`/rate headers; otherwise set them in
  `DenyHandler`.
- `BodyLimit` belongs before binding; limits/uploads are in `requests.md` (`gzip.md` covers `Decompress` order).
- After routing, `Proxy` rejects `.`/`..` request paths; `Rewrite`/`Proxy` targets are literal and reject relative,
  `//`/absolute, or dot-segment targets; use `Pre` for `Rewrite`. `Proxy` always overwrites
  `X-Real-IP`/`X-Forwarded-Proto` (also after hop-by-hop stripping) and strips other scheme headers and `Forwarded`; see
  `operations.md`.
- Never rely on `middleware.Static` under `Use`/`Group.Use`; use `Echo.Static`/group static and keep unescaping off
  (`routing.md`).
- `BodyDump` captures bodies (5 MB cap each) and can persist credentials; keep out of production or redact.
  `MethodOverride` belongs in `Pre` before CSRF and cannot override POST to GET/HEAD/OPTIONS/TRACE/CONNECT
  (`routing.md`).

## Auth middleware

- `KeyAuthWithConfig` validator is `func(c *echo.Context, key string, source middleware.ExtractorSource) (bool, error)`;
  `KeyLookup` supports header (prefix stripping), query, param, form, and cookie; default is
  `"header:Authorization:Bearer "`. Use constant-time comparison; missing keys return `ErrKeyMissing`, invalid keys
  return 401 wrapping `ErrInvalidKey`; load keys from secrets. Apply auth after cheap guards and check data ownership.
- `BasicAuth`/`BasicAuthWithConfig` parse Basic credentials (default realm `Restricted`); use a constant-time validator,
  send only over TLS, and keep credentials out of logs. Missing/invalid credentials return 401 with `WWW-Authenticate`.
- JWT is external `github.com/labstack/echo-jwt/v5` (v5.0.2 verified 2026-12-26): verify algorithm allowlist, keys,
  issuer, audience, expiry; never accept `none`; map failures to 401 without leaking parser detail; keep tokens out of
  logs.

## Bad to good

```go
// Partial: e *echo.Echo; validateKey, limiterStore, listResources app-owned.
// Bad: CORS in Pre, auth first, Recover last.
e.Pre(middleware.CORS("https://app.example.com"))
e.Use(middleware.KeyAuth(validateKey))
e.Use(middleware.Recover())
```

```go
// Partial: e *echo.Echo; validateKey, limiterStore, listResources app-owned.
// Good: Recover first, cheap guards before auth, origins via Use.
e.Use(middleware.Recover())
e.Use(middleware.RequestID())
e.Use(middleware.CORS("https://app.example.com"))
e.Use(middleware.RateLimiter(limiterStore))
api := e.Group("/api", middleware.KeyAuth(validateKey))
api.GET("/resources", listResources)
```

## Checklist

- [ ] Order tested; Recover outermost; auth on owning groups.
- [ ] CORS explicit origins/Use; CSRF same-origin/cross-site/token/cookie tests.
- [ ] Rate identity trusted/shared store; Retry-After tested.
- [ ] Logger fields allowlisted; no secrets; HandleError semantics clear.

## Related references

- Read `routing.md` for `Pre`, static guards, and HEAD.
- Read `operations.md` for proxy/scheme trust.

## Sources

- [Echo v5 middleware package](https://pkg.go.dev/github.com/labstack/echo/v5/middleware)
- [CORS](https://echo.labstack.com/middleware/cors/), [CSRF](https://echo.labstack.com/middleware/csrf/),
  [Recover](https://echo.labstack.com/middleware/recover/)
- [Echo v5.5.0 middleware source](https://github.com/labstack/echo/tree/v5.5.0/middleware)
- [echo-jwt/v5 package](https://pkg.go.dev/github.com/labstack/echo-jwt/v5)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
