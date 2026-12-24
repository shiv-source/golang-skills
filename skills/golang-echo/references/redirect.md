# Echo v5 redirect middleware

## Read this when

Configuring HTTP-to-HTTPS or `www`/non-`www` canonical redirects at the edge:
redirect middleware, `RedirectConfig`, scheme trust, or redirect security.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0 on 2026-12-25;
module declares `go 1.25.0`).

## Hard rules

- Register redirect middleware with `Echo.Pre` so it runs before routing;
  canonical redirects are not post-routing middleware.
- Redirect decisions use `Context.Scheme()`. Configure trusted proxy ranges
  (`SchemeExtractor`/`TrustIPRange`) and ensure the edge overwrites
  `X-Forwarded-Proto`; otherwise HTTPS redirects can loop or be bypassed.
- Echo v5.4.5+ validates redirect hosts and returns 400 for empty, malformed,
  `%`-containing, or reduced-to-empty `www.` hosts; never construct redirect
  hosts from untrusted input or bypass this validation.
- Do not redirect `OPTIONS *`; Echo skips path `*`. Avoid redirecting health,
  ACME challenge, or API preflight endpoints unless the contract requires it.
- Use `RedirectConfig.Skipper` for deliberate exclusions; never skip broadly.
- `c.Redirect` is a handler-level response helper (300–308). Redirect
  middleware owns host/scheme canonicalization at `Pre`; do not confuse them.

## Middleware functions and behavior

The core package exposes five canonical redirects:

| Function | Target |
| --- | --- |
| `HTTPSRedirect()` | Any non-`https` request → `https://<host><uri>` |
| `HTTPSWWWRedirect()` | Forces `https://www.<host><uri>` |
| `HTTPSNonWWWRedirect()` | Forces `https://<host><uri>` without `www.` |
| `WWWRedirect()` | Adds `www.` on the current scheme |
| `NonWWWRedirect()` | Removes `www.` on the current scheme |

Each has a `WithConfig` variant (`HTTPSRedirectWithConfig`, etc.) accepting
`middleware.RedirectConfig`. `ws` and `wss` schemes map to `http`/`https` when
forming redirect targets; `Skipper` receives `*echo.Context`.

```go
// Partial: e is the configured Echo router.
e.Pre(middleware.HTTPSRedirect()) // default 301 Moved Permanently
```

```go
// Partial: e is the router.
e.Pre(middleware.HTTPSRedirectWithConfig(middleware.RedirectConfig{
	Code: http.StatusTemporaryRedirect, // 307
}))
```

- Default `RedirectConfig.Code` is `http.StatusMovedPermanently` (301).
  `RedirectConfig.Skipper` defaults to `DefaultSkipper`.
- `RedirectConfig` with no redirect function fails `ToMiddleware`;
  `*WithConfig` panics through the constructor wrapper. Prefer the named
  `*WithConfig` helpers or `ToMiddleware` error handling in startup code.
- Preserve path and query string when redirecting; Echo builds targets from the
  request URI and percent-encodes control characters. Tests should assert the
  exact `Location` including query parameters.
- Secure requests (`https`) pass through unchanged. `HTTPSWWWRedirect` /
  `HTTPSNonWWWRedirect` handle both the scheme and `www.` prefix rules; test each
  branch.

## Trusted scheme configuration

- `Context.Scheme()` defaults to `ExtractSchemeFromHeaders()`, trusting
  forwarded scheme headers only from loopback, link-local, private, or
  Unix-socket peers. Public proxies/CDNs (Cloudflare, CloudFront, Azure Front
  Door, GCP external LB/GKE Ingress, `100.64.0.0/10`) require parsed CIDRs:

```go
// Partial: e is the router and proxyNet is the parsed proxy/load-balancer CIDR.
e.SchemeExtractor = echo.ExtractSchemeFromHeaders(echo.TrustIPRange(proxyNet))
e.Pre(middleware.HTTPSRedirect())
```

- The outermost proxy must overwrite client-supplied `X-Forwarded-Proto` (nginx:
  `proxy_set_header X-Forwarded-Proto $scheme;`); never trust client-supplied
  values or use `LegacySchemeExtractor()` in production.
- If the proxy's address is not trusted, `Context.Scheme()` returns `http`,
  causing `HTTPSRedirect` loops; HSTS/secure cookies fail for the same reason.
  Trust only your deployment's proxy ranges.
- `httptest.NewRequest` uses untrusted `RemoteAddr` (`192.0.2.1:1234`); tests
  exercising forwarded scheme must set a trusted private address such as
  `req.RemoteAddr = "10.0.0.1:1234"` or configure `TrustIPRange`.

## Security and testing

- Host validation (v5.4.5): empty host, host starting with `:` or `.`, host
  containing `%`, or a host that becomes empty after stripping `www.` returns
  `400 Bad Request` instead of redirecting.
- `RedirectConfig.Code` should match cache semantics (301/308 permanent vs
  302/307 temporary); don't use redirects for state-changing POST bodies.
- Test status and `Location` for HTTP→HTTPS, www/non-www branches, query/escaped
  path preservation, `OPTIONS *`, secure passthrough, trusted vs untrusted
  proxy peers, and malformed hosts returning 400.
- Keep redirect middleware before auth/rate limits in `Pre`; it runs for all
  paths. If ACME HTTP-01 challenges or health checks share the listener, add a
  deliberate `Skipper` or mount them appropriately (ACME HTTP-01 typically needs
  port 80 unredirected).
- Add HSTS at the TLS/security layer (`middleware.Secure`) after scheme trust is
  correct; do not rely on redirects alone.

## Bad to good

| Do not write | Write |
| --- | --- |
| `e.Use(middleware.HTTPSRedirect())` | `e.Pre(middleware.HTTPSRedirect())` |
| Redirects without trusted `SchemeExtractor`/proxy CIDRs | `ExtractSchemeFromHeaders(TrustIPRange(...))` + edge overwrite |
| Building redirect host from request input | Let middleware validate host; invalid → 400 |
| Redirecting `OPTIONS *` or all ACME/health paths | Skip deliberately; test exclusions |
| Using `LegacySchemeExtractor()` in production | Default trusted extractor with exact proxy CIDRs |
| Testing forwarded proto with default `httptest` RemoteAddr | Trusted private `RemoteAddr` or explicit extractor test |

## Checklist

- [ ] Redirects run in `Pre`; status codes and all `www`/HTTPS variants tested.
- [ ] Path/query/control-character escaping and `OPTIONS *` behavior verified.
- [ ] `Context.Scheme()` trust uses explicit proxy CIDRs; edge overwrites
      `X-Forwarded-Proto`; no legacy extractor.
- [ ] Malformed/empty hosts return 400; no open-redirect path.
- [ ] Secure passthrough and trusted/untrusted proxy peers have tests.
- [ ] Deliberate `Skipper` policy covers health/ACME/API preflight needs.

## Sources

- [Echo v5 redirect middleware](https://echo.labstack.com/middleware/redirect/)
- [Echo v5 request scheme and trusted proxies](https://echo.labstack.com/guide/request-scheme/)
- [Echo v5.5.0 source middleware/redirect.go](https://github.com/labstack/echo/blob/v5.5.0/middleware/redirect.go)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
