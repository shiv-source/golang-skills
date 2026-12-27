# Echo v5 middleware

## Read this when

Echo middleware: ordering, custom middleware, Recover, RequestID/Logger, rate limits, body limits, compression,
Proxy/Rewrite/BodyDump, or static guards. CORS, CSRF, Secure headers, and auth live in `middleware-security.md`.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0, published 2026-12-12; module declares `go 1.25.0`).

## Hard rules

- First registered middleware is outermost; `Pre` runs before routing, `Use`/group/route middleware after routing.
- `Recover` first; cheap rejects (CORS preflight, CSRF, rate/body limits) precede expensive auth; RequestID precedes
  RequestLogger; auth on protected groups.
- Log allowlisted fields only, never credentials/cookies/tokens/queries/bodies; `LogValuesFunc` is required.
- Rate-limit identity follows trusted `c.RealIP()`; use a shared store.

## Levels, order, and custom middleware

- `e.Pre(mw...)` wraps routing; valid uses include `Rewrite`, `MethodOverride`, trailing-slash, and redirect middleware
  (`HTTPSRedirect`, `HTTPSWWWRedirect`, etc.).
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

## Bad to good

```go
// Partial: e *echo.Echo; requestLoggerConfig and newRequestID are app-supplied.
// Bad: RequestLogger before RequestID and Recover registered last.
e.Use(middleware.RequestLoggerWithConfig(requestLoggerConfig))
e.Use(middleware.RequestIDWithConfig(middleware.RequestIDConfig{Generator: newRequestID}))
e.Use(middleware.Recover())
```

```go
// Partial: e *echo.Echo; requestLoggerConfig and newRequestID are app-supplied.
// Good: Recover outermost, RequestID before RequestLogger, limits inside.
e.Use(middleware.Recover())
e.Use(middleware.RequestIDWithConfig(middleware.RequestIDConfig{Generator: newRequestID}))
e.Use(middleware.RequestLoggerWithConfig(requestLoggerConfig))
```

## Checklist

- [ ] Order tested; Recover outermost; RequestID before RequestLogger; auth on owning groups.
- [ ] Rate identity trusted/shared store; Retry-After tested.
- [ ] Logger fields allowlisted; no secrets; HandleError semantics clear.
- [ ] `Pre` uses only valid pre-routing middleware; proxy/static guards and body limits ordered correctly.

## Related references

- Read `middleware-security.md` for CORS, CSRF, Secure headers, auth, and JWT rules.
- Read `routing.md` for `Pre`, static guards, and HEAD behavior.

## Sources

- [Echo v5 middleware package](https://pkg.go.dev/github.com/labstack/echo/v5/middleware)
- [Recover](https://echo.labstack.com/middleware/recover/)
- [Echo v5.5.0 middleware source](https://github.com/labstack/echo/tree/v5.5.0/middleware)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
