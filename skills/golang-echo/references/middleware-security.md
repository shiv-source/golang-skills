# Echo v5 middleware security and auth

## Read this when

Configuring Echo middleware security: CORS, CSRF, Secure headers, KeyAuth/BasicAuth, or JWT middleware.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0, published 2026-12-12; module declares `go 1.25.0`).

## Hard rules

- `CORS` uses explicit origins and `Use`, never `Pre` or wildcard+credentials. `CSRF` needs cookie flags plus
  `Sec-Fetch-Site`/token tests; `Secure` needs explicit HSTS/CSP (defaults off).
- Cheap rejects precede expensive auth; auth runs on protected groups; check data ownership after authentication.
- Never accept `none`, log tokens/credentials, or leak parser detail; use `echo-jwt/v5` or strict owned middleware.
- Log allowlisted fields only, never credentials/cookies/tokens/queries/bodies.

## CORS

- `CORS(...)`/`CORSWithConfig` require `AllowOrigins` unless `UnsafeAllowOriginFunc` is set; zero origins fail
  `ToMiddleware` and panic. Echo rejects `*` with `AllowCredentials`; list trusted origins or validate dynamically.
  v5.5.0 echoes the request's origin spelling.
- Register before auth/CSRF. Empty `AllowMethods` uses router `Allow` when present, else Echo defaults. Disallowed
  preflights return 204 with no `Access-Control-*` headers, `Vary: Origin`, and router `Allow` when present; allowed
  preflights add request-header `Vary` values and `Access-Control-Allow-*`.

## CSRF and secure headers

- `middleware.CSRF()` uses `Sec-Fetch-Site`: `same-origin`/`none` pass on unsafe methods; `same-site`/`cross-site`
  reject unless `TrustedOrigins` match `Origin` or `AllowSecFetchSiteFunc` returns `(true, nil)`. Returning
  `(false, nil)` falls back to token validation; returning an error rejects (subject to `ErrorHandler`). Safe methods
  (`GET`, `HEAD`, `OPTIONS`, `TRACE`) bypass token validation.
- Token fallback runs when `Sec-Fetch-Site` is absent or the custom function declines. Default `TokenLookup` is
  `header:X-CSRF-Token`; set cookie flags/path/domain deliberately (defaults name `_csrf`, MaxAge 86400,
  false/false/SameSiteDefaultMode/no path; `None` forces `Secure`). A `Sec-Fetch-Site` rejection with nil `ErrorHandler`
  returns the error (default 403); v5.5.0 calls `ErrorHandler` too. Returning nil without writing yields empty 200;
  return a deliberate 403.
- `DefaultSecureConfig` sets `X-XSS-Protection`, `nosniff`, and `SAMEORIGIN`; HSTS/CSP are off. `SecureWithConfig`
  replaces defaults: start from `DefaultSecureConfig` and set every field. HSTS needs `HSTSMaxAge != 0` and `https`;
  start CSP from `default-src 'self'`.

## Auth middleware

- `KeyAuthWithConfig` validator is `func(c *echo.Context, key string, source middleware.ExtractorSource) (bool, error)`;
  `KeyLookup` supports header (prefix stripping), query, param, form, and cookie; default is
  `"header:Authorization:Bearer "`. Use constant-time comparison; missing keys return a 401 with message `missing key`
  wrapping the extractor error (`ErrKeyMissing.Wrap`); invalid keys return `echo.ErrUnauthorized` wrapping
  `ErrInvalidKey` or validator errors. Load keys from secrets and check data ownership after authentication.
- `BasicAuth`/`BasicAuthWithConfig` parse Basic credentials (default realm `Restricted`); use a constant-time validator,
  send only over TLS, and keep credentials out of logs. Missing credentials or a rejected validator return 401 with
  `WWW-Authenticate`; malformed base64 returns 400 without the header; validator errors pass through as-is.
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

- [ ] CORS explicit origins/`Use`; preflight `Vary`/`Allow` behavior tested.
- [ ] CSRF same-origin/cross-site/token/cookie tests; `AllowSecFetchSiteFunc` fallback/error behavior tested.
- [ ] Secure headers/HSTS/CSP explicit; defaults replaced deliberately.
- [ ] KeyAuth/BasicAuth/JWT 401, 400, and validator-error mapping tested; no secrets logged.

## Related references

- Read `middleware.md` for order, Recover, RequestID/RequestLogger, and rate limits.
- Read `operations.md` for proxy/scheme trust.

## Sources

- [Echo v5 middleware package](https://pkg.go.dev/github.com/labstack/echo/v5/middleware)
- [CORS](https://echo.labstack.com/middleware/cors/), [CSRF](https://echo.labstack.com/middleware/csrf/)
- [Echo v5.5.0 middleware source](https://github.com/labstack/echo/tree/v5.5.0/middleware)
- [echo-jwt/v5 package](https://pkg.go.dev/github.com/labstack/echo-jwt/v5)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
