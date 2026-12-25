---
name: golang-echo
description: Use when building, modifying, or reviewing an Echo v5 web service or handler in Go 1.27.x, including Echo routing, groups, context, binding, validation, responses, response envelopes, pagination, templates, cookies, error handling, middleware, redirects, CORS, CSRF, auth, rate limits, compression, Auto TLS, trusted proxies, graceful shutdown, or Echo tests.
---

# Echo v5 on Go 1.27

## Version policy

**Go 1.27.x only. The module's `go` line is law.** Read `go.mod` first.

- Below Go 1.27, recommend an upgrade; never downgrade `go` or add shims.
- **Echo v5.5.x only.** Verified against **v5.5.0** (released 2026-12-12; module
  `go 1.25.0`); docs lag at v5.4.4, so verify the pinned tag.
- Never copy v4 patterns; only the v4 table below may show them.
- Requires companion `golang` skill for Go rules, referenced by skill name.
- In review, report a below-1.27 module or behavior contradicting the pinned
  Echo tag; repository conventions win for untouched code.

## Project check

1. Read `go.mod`: confirm Go `1.27.x`/Echo version; on earlier v5 verify against
   that tag, report v5.5.0 differences, recommend v5.5.x for new work. Read
   router, middleware, handlers, DTOs, errors, config, proxy trust, and tests;
   follow an existing `net/http`/framework choice and find real build/test
   commands.

## Route the task

| Request                                                                                                    | Read                      |
| ---------------------------------------------------------------------------------------------------------- | ------------------------- |
| Architecture, DI, boundaries, layout, config, slog, customization, errors, observability                   | `architecture.md`         |
| Router config, context pooling, routes, params, groups, `Pre`/`Use`, static, HEAD                          | `routing.md`              |
| Binding, DTOs, validation, generic/fluent/custom binders, limits, uploads                                  | `requests.md`             |
| Responses, HEAD/no-body, hooks, streaming/JSONP, HTTPError, central handler, Problem Details, cancellation | `responses-and-errors.md` |
| JSON response envelope (`data`/`meta`/`error`), page/offset pagination                                     | `response-envelope.md`    |
| Templates (`Renderer`, `c.Render`, escaping)                                                               | `templates.md`            |
| Cookies (`SetCookie`/`Cookie`/`Cookies`, flags)                                                            | `cookies.md`              |
| Middleware order, Recover, RequestID/Logger, CORS, CSRF, Secure, rate limits, BodyLimit/proxy/static, auth | `middleware.md`           |
| Redirect middleware (HTTPS/www redirects)                                                                  | `redirect.md`             |
| Auto TLS (`autocert`, TLSConfig)                                                                           | `auto-tls.md`             |
| Gzip/Decompress (config, Vary)                                                                             | `gzip.md`                 |
| `StartConfig`, timeouts, shutdown, TLS, trusted proxies/scheme, deployment                                 | `operations.md`           |
| `httptest`/`ServeHTTP`, `echotest`, security/proxy/stream/lifecycle tests, fakes, race                     | `testing.md`              |
| Ordinary Go errors, context, concurrency, security, tests, config, layout, packages, tooling               | `golang` skill references |

Load one primary reference; add a second only for a named boundary. The `golang`
companion owns Go-level policy.

## Hard rules

### Architecture and handlers

- Use constructors and explicit DI (`NewServer`, injected handler interfaces),
  no mutable package-level route/middleware/validator/logger state. Keep
  handlers thin: bind DTO, validate, call service with request context.
- Domain/service packages do not import Echo/HTTP types. Bind request DTOs, map
  explicitly to domain types, use separate output DTOs; never bind DB/domain
  entities (mass assignment).
- A handler is `func(c *echo.Context) error`; return errors, write no second
  error response, and never retain a pooled `*echo.Context` in a goroutine or
  struct. In-request goroutines get copied values + `c.Request().Context()`;
  detached work uses `context.WithoutCancel` + its own bounded timeout.
- Configure routes/middleware before serving; never mutate `Echo` after start.
  `echo.New()` sets `AllowOverwritingRoute: true`; use `NewWithConfig` with an
  explicit router when duplicates must fail.
- One central `HTTPErrorHandler` owns one error contract (JSON envelope or
  Problem Details); status comes from `echo.StatusCode`/`HTTPStatusCoder`
  (404/405 are sentinels, not `*HTTPError`). Write once, check `Committed` via
  `echo.UnwrapResponse`, clear stale representation headers in custom handlers.

### Routing, requests, security

- Static > param > wildcard; group prefixes concatenate literally (use leading
  `/`); method routes beat `Any`. `Pre` changes only the router's view
  (`Rewrite`, `MethodOverride`, trailing slash); `Use` runs after routing; first
  registered middleware is outermost.
- Bind once into a DTO; headers bind only explicitly; return bind errors
  unchanged (400/413/415); register one validator; map validation failures to
  400 or 422 per API contract and hide 5xx detail.
- Put `middleware.BodyLimit` before binding, set `FormParseMaxMemory`, bound
  uploads, and leave path-unescaping options off.
- Static files behind guards use `Echo.Static`/`Group.Static`, never
  `middleware.Static` with `Use`/`Group.Use`. `AutoHandleHEAD` runs GET handlers
  in full for HEAD; enable only for safe, cheap GETs or use explicit HEAD
  routes.
- Order: `Recover`, `RequestID`, `RequestLogger`, `Secure`, `CORS`, cheap
  limits, auth on protected groups, `Gzip` inner; cheap rejects precede auth.
- `CORS` uses explicit origins and `Use`, never `Pre` or wildcard+credentials.
  Configure CSRF cookie flags/`Sec-Fetch-Site`; `Secure` needs explicit
  HSTS/CSP. Rate-limit identity follows trusted proxy config and a shared store.
  Log allowlisted fields only; never credentials, cookies, tokens, queries, or
  bodies.
- Echo core has no JWT middleware. Use `echo-jwt/v5` or strict owned middleware:
  signature/algorithm allowlist/issuer/audience/expiry, never `none`, keys from
  secrets.

### Operations and trust

- Serve with `StartConfig.Start(ctx, e)` and a `signal.NotifyContext`; set
  server timeouts in `BeforeServeFunc` and a `GracefulTimeout` shorter than
  orchestrator termination grace. Report drain failures with `OnShutdownError`.
- `RealIP` defaults to the direct peer; forwarded IP needs an opt-in extractor,
  while `Context.Scheme()` defaults to forwarded headers from trusted
  loopback/link-local/private/Unix peers. Add `TrustIPRange` for public
  proxy/CDN CIDRs; never use legacy extractors; the edge overwrites headers.
- `StartTLS` sets a TLS 1.2 floor only when `TLSConfig` is nil; supplied configs
  set `MinVersion`. Since v5.5.0 it clones a non-nil config before adding the
  certificate; custom listeners are not wrapped by Echo.

### Go floor

- Use `golang` skill rules for errors (`%w`, `errors.Is`/`errors.AsType`),
  context, concurrency, locking, secrets, tests, layout, and tooling. Prefer
  stdlib or maintained Go 1.27.x packages; do not hand-roll validation, JWT,
  UUIDs, password hashing, migrations, or retries. No secrets, tokens, personal
  data, or private URLs; use `<redacted>`.

## Top v4 mistakes to avoid

<!-- v4-do-not-write:start -->

| Do not write (v4)                                                | Write (v5)                                                 |
| ---------------------------------------------------------------- | ---------------------------------------------------------- |
| `func(c echo.Context) error`                                     | `func(c *echo.Context) error`                              |
| `e.Routes()`                                                     | `e.Router().Routes()`                                      |
| `middleware.Logger()` or `LoggerWithConfig`                      | `middleware.RequestLogger()` or `RequestLoggerWithConfig`  |
| `middleware.Timeout(d)`                                          | `middleware.ContextTimeout(d)`                             |
| `middleware.JWT(...)`                                            | external `echo-jwt/v5` or owned middleware                 |
| `c.FormParam("x")`                                               | `c.FormValue("x")`                                         |
| `c.Response().Committed`                                         | `echo.UnwrapResponse(c.Response())`, then `resp.Committed` |
| `e.StartTLS(...)`, `e.StartAutoTLS(...)`, `e.StartH2Server(...)` | `StartConfig.StartTLS(...)`                                |
| `e.Shutdown(ctx)` / `e.Close()`                                  | `StartConfig{GracefulTimeout}.Start(ctx, e)`               |
| `HTTPErrorHandler(err, c)`                                       | `func(c *echo.Context, err error)`                         |
| `echo.Map`                                                       | `map[string]any`                                           |

<!-- v4-do-not-write:end -->

## Workflow

1. Read `go.mod` and confirm Go 1.27.x/Echo version; read the routed reference
   and one boundary reference only if needed.
2. Match repository style, router, error mapping, DTO/validation, middleware
   order, proxy config, and tests.
3. Write the smallest correct change; verify Echo APIs/defaults against the
   pinned tag, run checks, self-review, and report commands/output.

## Verify

```bash
gofmt -l .
go vet ./...
go build ./...
go test ./...
go test -race ./...   # when the change touches goroutines, channels, or shared state
```

Cover handlers with `httptest`/`ServeHTTP` or `echotest` plus middleware,
security, proxy trust, errors, and shutdown. Never claim a command passed
without output; if none exists, say so. Compile new patterns against the pinned
Echo tag.

## Red flags

- "The v4 shape just needs a pointer" / "Echo probably has a helper" without
  checking the pinned tag.
- "Bind the model and filter fields later" / "decode JSON again after `Bind`."
- "Keep the context pointer for a background job" / "write error JSON twice."
- "Type-assert `*echo.HTTPError` for 404/405" / "CORS wildcard + credentials."
- "Trust `X-Forwarded-*` from any peer" / "`e.Start` defaults are
  production-ready."
- "Global timeout is fine for long-lived streams" / "`middleware.Static` under a
  group is guarded."
- "Docs said so; check the v5.5.0 source."

## Sources

- [Echo v5.5.0 source tag](https://github.com/labstack/echo/tree/v5.5.0)
- [Echo v5 package](https://pkg.go.dev/github.com/labstack/echo/v5)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
- [Echo v5 API changes](https://raw.githubusercontent.com/labstack/echo/v5.5.0/API_CHANGES_V5.md)
- [Echo docs](https://echo.labstack.com/guide/quickstart/)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
