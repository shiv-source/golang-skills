# Middleware, security, and trust: Echo v4 to v5.5

## Read this when

Echo `echo-v4-to-v5` middleware: configs/order, logging/timeouts, JWT, CORS/CSRF/Secure, proxy/static/redirect, auth,
IP/scheme trust; runtime limits in `middleware-runtime-limits.md`. Read with `coverage.md` and `index.md`.

**Version:** Hop `echo-v4-to-v5`; source Echo v4.16.6 (source-only, retrieved 2026-12-26) → destination Go 1.27.x + Echo
**v5.5.0** (published 2026-12-12; module `go 1.25.0`; retrieved 2026-12-26); re-verify v5.5.x; no pre-releases.
Standalone.

## Hard rules

- Go 1.27.x precondition; never combine Go migration. Echo v4.16.6 source-only → v5.5.0.
- Order: `Recover` first; cheap rejects before auth; `RequestID` before `RequestLogger`; auth on groups; `Gzip` inner;
  `Pre` only for router-view changes.
- No legacy extractors or core `middleware.JWT`; unescaping off; protected static via `Echo.Static`/`Group.Static`;
  explicit CORS origins without `*` + credentials. Link v5.5.0 depth to `golang-echo`, Go rules to `golang`; don't copy.

## Middleware API, logging, timeouts

- **Configs.** v5 uses `MiddlewareConfigurator.ToMiddleware() (MiddlewareFunc, error)`; `*WithConfig` panics on invalid
  config; 12 removed defaults (`DefaultBasicAuthConfig`, `DefaultBodyDumpConfig`, `DefaultBodyLimitConfig`,
  `DefaultCORSConfig`, `DefaultDecompressConfig`, `DefaultGzipConfig`, `DefaultLoggerConfig`, `DefaultRedirectConfig`,
  `DefaultRequestIDConfig`, `DefaultRewriteConfig`, `DefaultTimeoutConfig`, `DefaultTrailingSlashConfig`) are gone;
  `DefaultRecoverConfig`, `DefaultSecureConfig`, `DefaultCSRFConfig`, `DefaultKeyAuthConfig`,
  `DefaultMethodOverrideConfig`, `DefaultProxyConfig`, `DefaultRateLimiterConfig`, and `DefaultStaticConfig` remain.
  `Skipper` is `func(*echo.Context) bool` with `DefaultSkipper`. Grep removed config vars; compile constructors.
- **Logger → RequestLogger.** v4 `Logger`/`LoggerWithConfig`/`LoggerConfig` are removed. v5
  `RequestLogger`/`RequestLoggerWithConfig` require `LogValuesFunc` (`ToMiddleware` error; constructor panics);
  `HandleError` commits via the global handler; `RequestLoggerValues.Error` is populated. `RequestLogger()` default logs
  URI/query/user-agent/host/remote-IP; prefer allowlisted fields (`LogMethod`, `LogStatus`, `LogLatency`, `LogURIPath`,
  `LogRequestID`), avoiding headers/queries/forms unless non-sensitive.
- **Timeout → ContextTimeout.** v4 `Timeout`/`TimeoutWithConfig`/`TimeoutConfig` are removed/deprecated. v5
  `ContextTimeout`/`ContextTimeoutWithConfig` maps `DeadlineExceeded` to 503 by default (`ErrServiceUnavailable`);
  override `ErrorHandler` for 504; timeout must be non-zero. Grep old names; test.
- **RequestID.** Default `X-Request-Id` target/generation and config type unchanged; keep tests.

## JWT, auth, CORS/CSRF/Secure, Recover

- **JWT.** Core JWT deprecated v4.10.0, removed from core v4.13.0 (CVE-2024-51744, PR #2701); v4.16.6 has no
  `middleware.JWT`; pre-v4.13 v4 code source-only. v4 line `echo-jwt/v4` v4.4.0; v5 replacement
  `github.com/labstack/echo-jwt/v5` **v5.0.2** (`golang-jwt/jwt/v5` v5.3.1, `echo/v5` v5.2.1): 401
  `ErrJWTMissing`/`ErrJWTInvalid`, `ContextKey` `user`, `TokenLookup` `header:Authorization` with `"Bearer "` prefix,
  HS256 default, `WithConfig`. Remove core JWT; add `echo-jwt/v5` when needed; test valid/missing/invalid tokens; read
  with `echo.ContextGet[*jwt.Token](c, "user")`.
- **CORS.** v5 `CORS(allowOrigins ...string)`/`CORSWithConfig` requires `AllowOrigins` unless `UnsafeAllowOriginFunc`;
  `*` + `AllowCredentials` rejected; empty `AllowMethods` falls back to router `Allow`; allowed preflight 204 + `Vary`;
  disallowed preflight omits CORS headers (204); v5.5.0 echoes request origin casing. Compile/test.
- **CSRF.** v4.15.0 added `Sec-Fetch-Site` (`TrustedOrigins`, `AllowSecFetchSiteFunc`); v5 `ErrorHandler` is
  `func(c *echo.Context, err error) error`; safe methods bypass tokens, `same-origin`/`none` pass, `same-site`/
  `cross-site` reject unless trusted/fallback; default `TokenLookup` `header:X-CSRF-Token`, cookie `_csrf` MaxAge 86400,
  Secure/HTTPOnly false; v5.5.0 calls `ErrorHandler` on `Sec-Fetch-Site` rejection and nil-return yields empty 200. Grep
  `CSRFErrorHandler`; test.
- **Secure/Recover.** HSTS derives from `Context.Scheme()` (v4.16.0/v5.4.0); `DefaultSecureConfig` sets `nosniff`,
  `SAMEORIGIN`, XSS header, HSTS preload false; `SecureWithConfig` replaces config. v5 `Recover` returns
  `PanicStackError` (v5.0.1), `StackSize` 4 KiB; v5.5.0 rejects negative `StackSize`. Test HSTS/panic paths.

## Proxy, static, redirect, and trust

- **Proxy (no-action on v4.16.6).** v4.16.6/v5.5.0 share hardening: `X-Real-IP` from `Context.RealIP()`,
  `X-Forwarded-Proto` set/stripped, post-routing dot/`..`/`%2e` paths return 400, rewrite targets literal, identity
  preserved on retries (`GHSA-99jh-6h7p-pp36`/`GHSA-h6x5-phvw-c55c`/`GHSA-w5j2-g3fc-pwr6`). Review balancers/rewrites;
  test proxy/security.
- **Static.** Keep `EnablePathUnescaping` false; `.`/`..`/empty rejected before/after unescaping; prefixes register
  `prefix/*`; `middleware.Static` under `Use`/`Group.Use` is not protected by route/group guards (use
  `Echo.Static`/`Group.Static`); v5.2.1 deprecated `DisablePathUnescaping` (v4.16.6 has `EnablePathUnescaping`). Grep
  config; test encoding/guard bypass.
- **Redirect.** v4.16.4/v5.4.5 validate hosts (400 for empty, leading `:`, `.`, `%`, www-only), skip `OPTIONS *`, map
  ws/wss, match `www.` case-insensitively; v4.16.4 `HTTPSWWWRedirect` keeps v4 no-plain-HTTP-redirect behavior for hosts
  starting `www.`, while v5 redirects. Test malformed hosts/OPTIONS/www; record behavior.
- **Trusted IP/scheme.** v4.16.3+/v5 `RealIP` defaults to direct peer (`IPExtractor` nil); `LegacyIPExtractor` restores
  old behavior. v4.16.0+/v5.4.0 `Scheme` trusts forwarded headers only from loopback/link-local/private/unix peers;
  `ExtractSchemeFromHeaders` default, `ExtractSchemeDirect` exists, `LegacySchemeExtractor` unsafe. Configure
  `TrustIPRange` for public proxies/CDNs; `httptest.NewRequest` uses untrusted `192.0.2.1:1234`. Audit extractors; test
  trusted/untrusted peers.
- **KeyAuth/BasicAuth.** v5 validators take `*echo.Context`:
  `func(c *echo.Context, key string, source middleware.ExtractorSource) (bool, error)` and
  `func(c *echo.Context, user, password string) (bool, error)`; `KeyLookup` supports header/query/form/cookie plus
  prefix; missing/invalid keys default 401 (`ErrKeyMissing`/`ErrInvalidKey`); BasicAuth realm default `Restricted`.
  Compile validators; test auth.

## Before and after

Before: v4 source-only (never recommend). After: destination Go 1.27.x + Echo v5.5.0.

```go
// Before (v4 source-only; do not use): deprecated Logger and Timeout middleware.
func configure(e *echo.Echo, logger *slog.Logger) {
	_ = logger
	e.Use(middleware.Logger())
	e.Use(middleware.TimeoutWithConfig(middleware.TimeoutConfig{Timeout: 5 * time.Second}))
}
```

```go
// After (Go 1.27.x + Echo v5.5.0): RequestLogger with LogValuesFunc; ContextTimeout.
func configure(e *echo.Echo, logger *slog.Logger) {
	e.Use(middleware.RequestLoggerWithConfig(middleware.RequestLoggerConfig{
		LogMethod: true, LogURIPath: true, LogStatus: true, LogLatency: true,
		LogValuesFunc: func(c *echo.Context, v middleware.RequestLoggerValues) error {
			logger.Info("request", "method", v.Method, "path", v.URIPath,
				"status", v.Status, "latency", v.Latency)
			return nil
		},
	}))
	e.Use(middleware.ContextTimeout(5 * time.Second))
}
```

## Checklist

- [ ] Middleware constructors/configs compile; old `Logger`/`Timeout` configs, 12 removed defaults, and removed vars
      gone.
- [ ] `RequestLogger` uses `LogValuesFunc`/allowlisted fields; `ContextTimeout` maps deadlines per contract; RequestID
      tests pass.
- [ ] No core `middleware.JWT`; `echo-jwt/v5` v5.0.2 wired if needed with `ContextGet`/401 tests; CORS/CSRF/Secure/
      Recover tested.
- [ ] Proxy/static/redirect/trust hardening reviewed; legacy extractors/unescaping off; KeyAuth/BasicAuth compile/test.

## Related references

- Read `coverage.md` for the MW rows 33–40 and 47–52 (this leaf), classes, and verification methods.
- Read `index.md` for the hop boundary and the other Echo migration leaves.

## Sources

- [Echo v4.16.6 release](https://github.com/labstack/echo/releases/tag/v4.16.6),
  [source](https://github.com/labstack/echo/tree/v4.16.6),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v4.16.6/CHANGELOG.md)
- [Echo v5.5.0 release](https://github.com/labstack/echo/releases/tag/v5.5.0),
  [source](https://github.com/labstack/echo/tree/v5.5.0),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md),
  [API changes](https://raw.githubusercontent.com/labstack/echo/v5.5.0/API_CHANGES_V5.md),
  [SECURITY.md](https://raw.githubusercontent.com/labstack/echo/v5.5.0/SECURITY.md)
- [`echo-jwt/v5`](https://pkg.go.dev/github.com/labstack/echo-jwt/v5@v5.0.2),
  [security advisories](https://api.github.com/repos/labstack/echo/security-advisories)
- Pins retrieved 2026-12-26; re-verify before executing.
