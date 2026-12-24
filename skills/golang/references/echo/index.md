# Echo v5

## Read this when

Building or reviewing an Echo v5 HTTP service: handlers, routing, binding,
validation, responses, errors, middleware, lifecycle, or tests. This index holds
the compile-breaking floor and routes to one topic.

**Version:** Go 1.27.x only. Echo v5.4.7, whose module declares `go 1.25.0`;
verified against the tag, `pkg.go.dev`, and echo.labstack.com (site v5.4.4) on
2026-11-26.

## Hard rules

1. A handler is `func(c *echo.Context) error`; return the error, write no error
   response, and never retain the pooled context. Copy what a goroutine needs
   and hand it `c.Request().Context()` or a channel.
2. Pass the request context downstream: `c.Request().Context()`, never
   `context.Background()`.
3. Bind into a request DTO; register one validator at startup. Bind errors stay
   400/413/415; only validator `ValidationErrors` map to 400; a missing validator
   is 500.
4. One `HTTPErrorHandler` maps every error; status comes from
   `echo.StatusCode`. 404 and 405 are sentinels, not `*HTTPError`.
5. Serve with `StartConfig.Start(ctx, e)` and set server timeouts and
   `GracefulTimeout`. `e.Start` is demo-only.

## Task map

Load this index plus **one** topic. A named boundary adds at most one owner file.

| Task | Topic |
| --- | --- |
| Router config, handlers, groups, params, precedence, 404/405, `Pre`/`Use`, named routes, static files | `routing.md` |
| Bind path/query/body, DTOs, validation, JSON and form limits, uploads | `requests.md` |
| Response helpers, HEAD/204/304, hooks, streaming/SSE, `HTTPError`, cancellation (499–504), problem details | `responses-and-errors.md` |
| Middleware order, CORS/CSRF/Secure, limits, IDs/logs | `middleware.md` |
| Startup, timeouts, TLS, shutdown, proxies, Echo tests | `operations.md` |
| One handler without a router | `operations.md#tests` |

Boundaries: `../security.md#trust-boundaries-and-input` (policy, TLS, input,
headers), `../errors.md` (taxonomy, `%w`), `../observability.md` (logs,
metrics, traces), `../troubleshooting.md`, `../testing.md`,
`../http-services.md#server`.

## Bad to good

The only v4 material in this tree; these shapes do not build:

<!-- v4-do-not-write:start -->
| Do not write (v4) | Write (v5) |
| --- | --- |
| `func(c echo.Context) error` | `func(c *echo.Context) error` |
| `e.Routes()` | `e.Router().Routes()` |
| `middleware.Logger()` or `LoggerWithConfig` | `middleware.RequestLogger()` or `RequestLoggerWithConfig` |
| `middleware.Timeout(d)` | `middleware.ContextTimeout(d)` |
| `middleware.JWT(...)` | A maintained v5 JWT module or your own middleware |
| `c.FormParam("x")` | `c.FormValue("x")` |
| `c.Response().Committed` | `echo.UnwrapResponse(c.Response())`, then `resp.Committed` |
| `e.StartTLS(...)`, `e.StartAutoTLS(...)`, `e.StartH2Server(...)` | `cfg.StartTLS(ctx, e, cert, key)` or your own `tls.Config` |
<!-- v4-do-not-write:end -->

## Checklist

- [ ] Echo v5 only; no v4 handler, logger, binder, route, or lifecycle shape
      survives outside the table above.
- [ ] Exactly one topic loaded; a boundary file is named and justified.
- [ ] API names and defaults match the pinned tag.

## Sources

- [Echo v5 package](https://pkg.go.dev/github.com/labstack/echo/v5)
- [Echo repository, tag v5.4.7](https://github.com/labstack/echo/tree/v5.4.7)
- [Echo v5 API changes](https://github.com/labstack/echo/blob/v5.4.7/API_CHANGES_V5.md)
- [Routing](https://echo.labstack.com/guide/routing/)
- [Context](https://echo.labstack.com/guide/context/)
