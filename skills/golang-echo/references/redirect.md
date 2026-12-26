# Echo v5 redirect middleware

## Read this when

Configuring HTTP-to-HTTPS or `www`/non-`www` canonical redirects at the edge: redirect middleware, `RedirectConfig`,
scheme trust, or redirect security.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0, published 2026-12-12; module declares `go 1.25.0`).

## Hard rules

- Register redirect middleware with `Echo.Pre` so it runs before routing; canonical redirects are not post-routing
  middleware.
- Redirect decisions use `Context.Scheme()`. Configure trusted proxy ranges (`SchemeExtractor`/`TrustIPRange`) and
  ensure the edge overwrites `X-Forwarded-Proto`; otherwise HTTPS redirects can loop or be bypassed.
- Echo v5.4.5+ validates redirect hosts (when a redirect applies) and returns 400 for an empty host, a host starting
  with `:` or `.`, a `%`-containing host, or a host emptied after stripping `www.`; never construct redirect hosts from
  untrusted input or bypass this validation.
- Do not redirect `OPTIONS *` requests: Echo skips any request whose path is `*`. Avoid redirecting health, ACME
  challenge, or API preflight endpoints unless the contract requires it.
- Use `RedirectConfig.Skipper` for deliberate exclusions; never skip broadly.
- `c.Redirect` is a handler-level response helper (300–308). Redirect middleware owns host/scheme canonicalization at
  `Pre`; do not confuse them.

## Middleware functions and behavior

The `middleware` package exposes five canonical redirects:

| Function                           | Target                                          |
| ---------------------------------- | ----------------------------------------------- |
| `middleware.HTTPSRedirect()`       | Any non-`https` request → `https://<host><uri>` |
| `middleware.HTTPSWWWRedirect()`    | Forces `https://www.<host><uri>`                |
| `middleware.HTTPSNonWWWRedirect()` | Forces `https://<host><uri>` without `www.`     |
| `middleware.WWWRedirect()`         | Adds `www.` on the current scheme               |
| `middleware.NonWWWRedirect()`      | Removes `www.` on the current scheme            |

Each has a `WithConfig` variant (`HTTPSRedirectWithConfig`, etc.) accepting `middleware.RedirectConfig`. `ws` and `wss`
schemes map to `http`/`https` when forming redirect targets; `Skipper` receives `*echo.Context`.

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

- Default `RedirectConfig.Code` is `http.StatusMovedPermanently` (301). `RedirectConfig.Skipper` defaults to
  `DefaultSkipper`.
- A zero `RedirectConfig` has no redirect logic (unexported) and fails `ToMiddleware`; use the named helpers or
  `*WithConfig` variants. `*WithConfig` panics through its constructor wrapper on invalid configuration.
- Preserve path and query string when redirecting; Echo builds targets from the request URI, percent-encoding C0 control
  characters and DEL while preserving the rest. Tests should assert the exact `Location` including query parameters.
- Secure requests (`https`) pass through unchanged. `HTTPSWWWRedirect` / `HTTPSNonWWWRedirect` handle both the scheme
  and `www.` prefix rules; test each branch.

## Trusted scheme configuration

`Context.Scheme()` defaults to `ExtractSchemeFromHeaders()`, trusting forwarded scheme headers only from loopback,
link-local, private, or Unix-socket peers. Public proxies/CDNs need parsed CIDRs, and the outermost proxy must overwrite
`X-Forwarded-Proto`. An untrusted proxy makes `Context.Scheme()` return `http`, causing `HTTPSRedirect` loops and
missing HSTS/secure cookies. Configure extractors, proxy ranges, edge header overwrite, and `httptest` `RemoteAddr`
details in `operations.md`; redirect code only needs:

```go
// Partial: e is the router and proxyNet is the parsed proxy/load-balancer CIDR.
e.SchemeExtractor = echo.ExtractSchemeFromHeaders(echo.TrustIPRange(proxyNet))
e.Pre(middleware.HTTPSRedirect())
```

- Trust only your deployment's proxy ranges; never use `LegacySchemeExtractor()` in production. `httptest.NewRequest`
  uses an untrusted `RemoteAddr`; set a trusted private address for scheme tests (`testing.md`).

## Security and testing

- Host validation (v5.4.5): when redirecting, an empty host, host starting with `:` or `.`, host containing `%`, or a
  host that becomes empty after stripping `www.` (matched case-insensitively) returns `400 Bad Request`. This is the
  complete middleware check; net/http still validates request authority syntax.
- `RedirectConfig.Code` should match cache semantics (301/308 permanent vs 302/307 temporary); don't use redirects for
  state-changing POST bodies.
- Test status and `Location` for HTTP→HTTPS, www/non-www branches, query/escaped path preservation, `OPTIONS *`, secure
  passthrough, trusted vs untrusted proxy peers, and malformed hosts returning 400.
- Keep redirect middleware before auth/rate limits in `Pre`; it runs for all paths. If ACME HTTP-01 challenges or health
  checks share the listener, add a deliberate `Skipper` or mount them appropriately (ACME HTTP-01 typically needs port
  80 unredirected).
- Add HSTS at the TLS/security layer (`middleware.Secure`) after scheme trust is correct; do not rely on redirects
  alone.

## Bad to good

```go
// Partial: e is *echo.Echo.
// Bad: post-routing redirect with no trusted proxy scheme configured.
e.Use(middleware.HTTPSRedirect())
```

```go
// Partial: e is *echo.Echo; proxyNet is the trusted proxy CIDR set.
// Good: pre-routing redirect and an explicit trusted proxy scheme extractor.
e.SchemeExtractor = echo.ExtractSchemeFromHeaders(echo.TrustIPRange(proxyNet))
e.Pre(middleware.HTTPSRedirect())
```

| Do not write                                               | Write                                                          |
| ---------------------------------------------------------- | -------------------------------------------------------------- |
| `e.Use(middleware.HTTPSRedirect())`                        | `e.Pre(middleware.HTTPSRedirect())`                            |
| Redirects without trusted `SchemeExtractor`/proxy CIDRs    | `ExtractSchemeFromHeaders(TrustIPRange(...))` + edge overwrite |
| Building redirect host from request input                  | Let middleware validate host; invalid → 400                    |
| Redirecting `OPTIONS *` or all ACME/health paths           | Skip deliberately; test exclusions                             |
| Using `LegacySchemeExtractor()` in production              | Default trusted extractor with exact proxy CIDRs               |
| Testing forwarded proto with default `httptest` RemoteAddr | Trusted private `RemoteAddr` or explicit extractor test        |

## Checklist

- [ ] Redirects run in `Pre`; status codes and all `www`/HTTPS variants tested.
- [ ] Path/query/control-character escaping and `OPTIONS *` behavior verified.
- [ ] `Context.Scheme()` trust uses explicit proxy CIDRs; edge overwrites `X-Forwarded-Proto`; no legacy extractor.
- [ ] Malformed/empty hosts return 400; no open-redirect path.
- [ ] Secure passthrough and trusted/untrusted proxy peers have tests.
- [ ] Deliberate `Skipper` policy covers health/ACME/API preflight needs.

## Related references

- Read `auto-tls.md` for ACME/HTTP-01 on port 80.
- Read `operations.md` for scheme/IP trust and deployment.

## Sources

- [Echo v5 redirect middleware](https://echo.labstack.com/middleware/redirect/)
- [Echo v5 request scheme and trusted proxies](https://echo.labstack.com/guide/request-scheme/)
- [Echo v5.5.0 source middleware/redirect.go](https://github.com/labstack/echo/blob/v5.5.0/middleware/redirect.go)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
