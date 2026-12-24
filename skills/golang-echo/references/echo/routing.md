# Echo v5 routing

## Read this when

Adding or reviewing routes: router configuration, groups, params, precedence,
404/405, named routes, or static mounts. Binding is `requests.md`.

**Version:** Go 1.27.x. Echo v5.4.7 (module `go 1.25.0`), verified from the tag
on 2026-11-26.

## Hard rules

- `echo.HandlerFunc` is `func(c *echo.Context) error`; return errors and never
  retain `c`.
- Build routes and middleware before serving; never mutate `Echo` after start.
- `echo.New()` enables `AllowOverwritingRoute`, so a duplicate method+path
  silently replaces the earlier handler; set the config explicitly.
- A method route beats `Any`; HEAD behavior is in `responses-and-errors.md`.
- Group prefixes concatenate without a slash; start child paths with `/`.
- Group middleware precedes route middleware and can skip its guards.
- Path unescaping defaults to off in all three knobs; leave them off.

## Engine and router configuration

```go
e := echo.NewWithConfig(echo.Config{
	Router: echo.NewRouter(echo.RouterConfig{
		AllowOverwritingRoute: false,
		AutoHandleHEAD:        false,
	}),
})
```

- `echo.New()` builds a `*DefaultRouter` with `AllowOverwritingRoute: true`,
  `AutoHandleHEAD: false`, and default 404/405/OPTIONS handlers;
  `NewWithConfig` replaces `Config` fields.
- `RouterConfig` also owns `UnescapePathParamValues`,
  `UseEscapedPathForMatching`, `NotFoundHandler`, `MethodNotAllowedHandler`, and
  `OptionsMethodHandler`. A zero `RouterConfig` leaves both switches off.
- With overwrite `false`, `DefaultRouter.Add` returns an `AddRouteError`; `e.Add`
  panics, `e.AddRoute` returns it. `Config` owns
  `NoGroupAutoRegister404Routes` and `EnablePathUnescapingStaticFiles`.

## Paths, precedence, and matching

- `:name` matches one segment; `*` matches the rest. Read them with `c.Param`,
  `c.ParamOr`, or `c.PathValues()`.
- Search is static, then param, then wildcard with backtracking, so
  `/users/me` beats `/users/:id` regardless of order.
- A trailing slash is a distinct path; normalize it with
  `middleware.AddTrailingSlash` or `RemoveTrailingSlash` in `Pre`.
- A path match without the method returns 405 plus `Allow`; no match returns
  404. `e.RouteNotFound(path, h)` installs a prefix 404 handler;
  `RouterConfig.NotFoundHandler` and `MethodNotAllowedHandler` replace the
  defaults.
- `e.Any(path, h)` registers one `RouteAny` route that also matches unknown
  methods.

## Route metadata and reversal

- Registration and `e.Router().Routes()` return `RouteInfo{Name, Method, Path,
  Parameters}`; without `Route.Name`, `Name` is `METHOD:path`.
- `c.RouteInfo()` clones the matched route, empty in `Pre`. Its `Name` is the
  explicit name only, so it is empty for `e.GET` and `e.Add`. A 404/405 with no
  `RouteNotFound` match sets a sentinel `Name`
  (`echo_route_not_found_name`, `echo_route_method_not_allowed_name`); an
  installed route reports itself.
- `Routes()` includes group `RouteNotFound` entries. Take it after registration,
  before serving; it is the live slice, not a snapshot.

```go
// Partial: orderID comes from the caller.
routes := e.Router().Routes()
url, err := routes.Reverse("order", orderID) // "/orders/o-1"
```

- `RouteInfo.Reverse(values...)` leaves a missing param as `:name` and a missing
  wildcard as its label (`*` or `*ref`); neither escapes values.

## Groups

```go
api := e.Group("/api", requireAuth)
api.GET("/orders", listOrders)
admin := api.Group("/admin", requireAdmin) // /api/admin
admin.GET("/users/:id", getUser)
```

- Prefixes concatenate literally: `api.GET("orders", h)` registers
  `/apiorders`. A nested group carries its parent's middleware, then appends its
  own.
- `Group.Use` with middleware registers `RouteNotFound` routes for `""` and
  `"/*"`, so group middleware also runs on unmatched paths; that keeps auth,
  CORS, and correlation on 404s. `Config.NoGroupAutoRegister404Routes` turns it
  off.
- Group middleware runs before matched route middleware. One that answers the
  request (auth rejection, static file) skips the route's guards, so put the
  access check on the group that owns the data.

## Pre and Use

- `Pre` runs before routing. Use it only to change what the router sees:
  `middleware.Rewrite`, `MethodOverride`, and the trailing-slash middleware.
- `Use` runs after routing and wraps group and route middleware; the first
  registered is outermost.
- `MethodOverride` accepts only `POST` and never overrides to `GET`, `HEAD`,
  `OPTIONS`, `TRACE`, or `CONNECT`.

```go
e.Pre(middleware.RemoveTrailingSlash())
e.Pre(middleware.MethodOverride())
```

## Handlers and context pooling

- `ServeHTTP` pools and resets a `*Context`; a retained pointer is reused by
  another request.
- To hand work to a goroutine, capture values and `c.Request().Context()` first,
  and never touch `c` from that goroutine.
- `e.NewContext(r, w)` allocates a standalone context for tests;
  `AcquireContext`/`ReleaseContext` belong to a custom server loop.
- `c.Set`/`c.Get` are request-scoped and cleared by `Reset`, not a cache. A
  panic drops the connection without a recover middleware.
- `echo.WrapHandler` and `echo.WrapMiddleware` adapt `net/http` handlers and
  middleware; both copy the route pattern and path values onto the request.

## Static files

```go
// Partial: embedded is an embed.FS.
e.Static("/assets", "public")
e.StaticFS("/static", echo.MustSubFS(embedded, "dist"))
```

- `e.Static` serves under `e.Filesystem`, GET routes only.
- A mount without a trailing slash registers the prefix redirect and
  `prefix+"/*"`, so `/assetsadmin` cannot reach it; directories serve
  `index.html`.
- `middleware.Static` runs before group and route middleware, so a file it
  serves never reaches a route guard. Use `e.Static`/`e.StaticFS` or a group
  variant when files need guards; `HTML5` serves the index for a router 404.
- Three unescaping knobs, all off:
  `middleware.StaticConfig.EnablePathUnescaping`,
  `echo.Config.EnablePathUnescapingStaticFiles` (Echo and group static methods),
  and `echo.RouterConfig.UnescapePathParamValues` (every path parameter).
  Unescaping changes the resolved file, not the route match, so an encoded
  separator can reach a file the guard assumed was outside the mount;
  `UseEscapedPathForMatching` is not a fix.
- Confine the root, keep unescaping off, and decide access in the serving
  middleware; guards alone are not enough. Policy:
  `../go-baseline.md#trust-boundaries-and-input`.

## Bad to good

| Do not write | Write |
| --- | --- |
| The same method+path twice on `echo.New()` | Explicit config with `AllowOverwritingRoute: false` |
| `g := e.Group("/admin"); g.GET("users", h)` | `g.GET("/users", h)` |
| `e.Use(middleware.Static(...))` and rely on route or group guards | `e.Static`/`e.StaticFS` or `Group.Static`, so guards are route middleware |
| Enabling unescaping to fix a 404 | Fix the filename or mount; keep the guard boundary |

## Checklist

- [ ] Router config is explicit; duplicate routes fail or are deliberate.
- [ ] Params, wildcards, precedence, and trailing slashes have tests.
- [ ] Group paths start with `/`; auth and 404 behavior are intentional.
- [ ] Static mounts carry their guards; unescaping stays off.

## Sources

- [Echo v5 routing](https://echo.labstack.com/guide/routing/)
- [Echo v5 context](https://echo.labstack.com/guide/context/)
- [Serving static files](https://echo.labstack.com/guide/static-files/)
- [Echo repository, tag v5.4.7](https://github.com/labstack/echo/tree/v5.4.7)
