# Echo v5 middleware and HTTP security

## Read this when

Ordering/configuring Echo middleware: levels, custom middleware, Recover,
RequestID/RequestLogger, CORS, CSRF, Secure headers, rate limits, Gzip/Proxy/
Static cautions, KeyAuth, or JWT integration.

**Version:** Go 1.27.x, Echo v5.5.x (v5.5.0, 2026-12-25).

## Hard rules

- Registration order is chain order; first registered is outermost. `Pre` runs
  before routing; `Use`/group/route middleware run after routing.
- `Recover` first; cheap rejects (CORS preflight, CSRF, rate/body limits)
  precede expensive auth; RequestID precedes RequestLogger; auth on protected
  groups.
- `CORS` uses explicit origins and `Use`, never `Pre` or wildcard+credentials.
  `CSRF` needs cookie flags plus `Sec-Fetch-Site`/token tests; `Secure` needs
  explicit HSTS/CSP (defaults off).
- Log allowlisted fields only, never credentials/cookies/tokens/queries/bodies;
  `LogValuesFunc` is required.
- Rate-limit identity follows trusted `c.RealIP()`; use a shared store. JWT is
  external `echo-jwt/v5` or strict owned middleware.

## Levels, order, and custom middleware

- `e.Pre(mw...)` wraps routing; use only `Rewrite`, `MethodOverride`, or
  trailing-slash middleware.
- `Use` runs after routing; `Group.Use` covers its prefix and implicit 404
  routes; route middleware runs after group middleware. A→B→handler→B→A.
- Defensible order: `Recover`, `RequestID`, `RequestLogger`, `Secure`, `CORS`,
  `RateLimiter`, `BodyLimit`, protected-group auth, `ContextTimeout` where safe,
  `Gzip` inner. Per-user limits follow auth; auth sits on the owning group.
- `Skipper` is `func(*echo.Context) bool`; use it for health/metrics, never to
  skip CSRF/auth. Custom middleware returns `next`'s error once and injects
  dependencies through closures; test order with counters/headers:

```go
func tagResponse(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c *echo.Context) error {
		c.Response().Header().Set("X-App", "api")
		return next(c)
	}
}
```

## Recover, RequestID, and RequestLogger

- `Recover()` returns `PanicStackError` (`StackSize` default 4 KB), or the
  recovered error when `DisablePrintStack` is true. It does not log; log the
  stack centrally and send clients only a safe 5xx.
- `RequestID()` copies an inbound ID or generates one and sets the response
  header; `RequestIDHandler` can attach a logger. Trust inbound IDs only behind
  an overwriting proxy; otherwise generate crypto-random/UUIDv7.
- `RequestLoggerWithConfig` requires `LogValuesFunc` (`ToMiddleware` errors;
  wrapper panics without it). Choose allowlisted fields (`LogMethod`,
  `LogStatus`, `LogLatency`, `LogURIPath`, `LogRequestID`); avoid `LogHeaders`/
  `LogQueryParams`/`LogFormValues`/`LogURI` unless non-sensitive.
  `RequestLoggerValues.Error` is set automatically when the chain returns an
  error; log it only when safe.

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

`HandleError: true` calls `HTTPErrorHandler` before `LogValuesFunc`; the error
handler commits the response, so later middleware cannot change status/body.

## CORS

- Use `CORS("https://app.example.com", ...)` or `CORSWithConfig`; `AllowOrigins`
  is mandatory unless `UnsafeAllowOriginFunc` replaces it. Zero origins fail
  `ToMiddleware` and panic in the constructor.
- `*` is a wildcard and Echo rejects it with `AllowCredentials` (error/panic);
  list trusted origins or validate scheme/host/port dynamically.
- Register before auth/CSRF. Empty `AllowMethods` uses router `Allow`.
  Disallowed preflights get only `Vary: Origin` and return 204; allowed add
  `Vary: Origin`/`Access-Control-Request-*`.

## CSRF and secure headers

- `middleware.CSRF()` uses `Sec-Fetch-Site`: `same-origin`/`none` pass on unsafe
  methods; `same-site`/`cross-site` reject unless `TrustedOrigins` match
  `Origin` or `AllowSecFetchSiteFunc` allows/blocks. Safe methods (`GET`,
  `HEAD`, `OPTIONS`, `TRACE`) bypass token validation.
- Token fallback runs when `Sec-Fetch-Site` is absent or the custom function
  falls back. Default `TokenLookup` is `header:X-CSRF-Token`; set cookie
  flags/path/domain deliberately (defaults false/false/SameSiteDefaultMode/no
  path). A `Sec-Fetch-Site` rejection with nil `ErrorHandler` returns the error
  (default 403). A custom `ErrorHandler` returning nil without writing yields an
  empty 200 OK; write/return a deliberate 403 instead.
- `DefaultSecureConfig` sets `X-XSS-Protection`, `nosniff`, and `SAMEORIGIN`;
  HSTS/CSP are off. `SecureWithConfig` replaces defaults: start from
  `DefaultSecureConfig` and set every field. HSTS needs `HSTSMaxAge != 0` and
  `https`; start CSP from `default-src 'self'`.

## Rate limiting, body, compression, proxy, static

- `RateLimiterWithConfig` requires a `Store`; `NewRateLimiterMemoryStore` is
  per-instance, not shared across replicas. Default identity is `c.RealIP()`;
  use trusted identity (`RealIP` after `IPExtractor`, API key, auth subject) and
  put per-IP limits before auth, per-user after. Default extractor errors map
  to 403; default `DenyHandler` returns 429. A shared store that implements
  `RateLimiterStoreContext`/`AllowContext` can set `Retry-After`/rate headers;
  otherwise set them in `DenyHandler`.
- `BodyLimit` belongs before binding; limits/uploads are in `requests.md`
  (`gzip.md` covers `Decompress` order).
- `Proxy`/`Rewrite` after routing reject `.`/`..` segments and absolute/relative
  rewrite targets; use `Pre` for `Rewrite`. `Proxy` overwrites derived
  `X-Real-IP`/`X-Forwarded-Proto`, strips other forwarded scheme headers and
  unvalidated `Forwarded`; configure upstream trust in `operations.md`.
- Never rely on `middleware.Static` under `Use`/`Group.Use`; use
  `Echo.Static`/group static and keep unescaping off (`routing.md`).
- `BodyDump` captures bodies (5 MB cap each) and can persist credentials; keep
  out of production or redact. `MethodOverride` belongs in `Pre` before CSRF and
  cannot override POST to GET/HEAD/OPTIONS/TRACE/CONNECT (`routing.md`).

## Auth middleware

- `KeyAuthWithConfig` validator is
  `func(c *echo.Context, key string, source middleware.ExtractorSource) (bool, error)`;
  `KeyLookup` supports header/query/form/cookie plus prefix stripping. Use
  constant-time comparisons; missing/invalid keys default 401; load keys from
  secrets. Apply auth after Recover/logging/CORS/cheap guards and check
  ownership where the data lives.
- `BasicAuth`/`BasicAuthWithConfig` parse Basic credentials; use a
  constant-time validator, send only over TLS, and keep credentials out of logs.
- JWT is external `github.com/labstack/echo-jwt/v5`: verify algorithm allowlist,
  keys, issuer, audience, expiry; never accept `none`; map failures to 401
  without leaking parser detail; keep tokens out of logs.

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
- [Echo v5 choose middleware](https://echo.labstack.com/middleware/)
- [CORS](https://echo.labstack.com/middleware/cors/),
  [CSRF](https://echo.labstack.com/middleware/csrf/),
  [Recover](https://echo.labstack.com/middleware/recover/)
- [Echo v5.5.0 middleware source](https://github.com/labstack/echo/tree/v5.5.0/middleware)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
- [Tomoda Hinata: Echo middleware guide (2026-06-28)](https://tomodahinata.com/en/blog/go-echo-middleware-cors-csrf-jwt-rate-limit-security-guide)
