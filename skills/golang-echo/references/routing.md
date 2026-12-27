# Echo v5 routing

## Read this when

Adding or reviewing routes and router behavior: router configuration, context lifecycle/pooling, route
metadata/reversal, path precedence, groups, `Pre`/`Use`, MethodOverride, static/embedded files, or AutoHandleHEAD.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0, published 2026-12-12; module declares `go 1.25.0`).

## Hard rules

- `echo.HandlerFunc` is `func(c *echo.Context) error`; return errors and never retain a pooled `*echo.Context` (copy
  values + request context; detached work uses `context.WithoutCancel` + own timeout).
- Configure fields, middleware, and routes before serving; middleware/config stay startup-only. Post-start route
  add/remove needs `Router: echo.NewConcurrentRouter(echo.NewRouter(echo.RouterConfig{}))`; never mutate a
  `DefaultRouter` after start.
- `echo.New()` sets `AllowOverwritingRoute: true`; use `RouterConfig{AllowOverwritingRoute: false}` when duplicates must
  fail.
- Match priority is static → param → wildcard; a method-specific route beats `Any`. Group prefixes concatenate
  literally; `Pre` changes the router's view (`Rewrite`, `MethodOverride`, trailing slash), `Use` runs after routing,
  and first registered middleware is outermost.
- Static files behind guards use `Echo.Static`/`StaticFS` or group variants, never `middleware.Static` under
  `Use`/`Group.Use`; keep path-unescaping knobs off. Keep `AutoHandleHEAD` off unless GETs are cheap and side-effect
  free, or register explicit HEAD routes.

## Router configuration

```go
e := echo.NewWithConfig(echo.Config{
	Router: echo.NewRouter(echo.RouterConfig{
		AllowOverwritingRoute: false,
		AutoHandleHEAD:        false,
	}),
})
```

- `echo.New()` uses overwrite **true**, `AutoHandleHEAD: false`, default 404/405/OPTIONS handlers, and JSON slog.
- `RouterConfig` owns `UnescapePathParamValues`, `UseEscapedPathForMatching`, `NotFoundHandler`,
  `MethodNotAllowedHandler`, `OptionsMethodHandler`; zero switches are off.
- With overwrite off, `DefaultRouter.Add` returns `*AddRouteError`; `e.Add` panics; `e.AddRoute` returns
  `(RouteInfo, error)`. `Config`: `NoGroupAutoRegister404Routes` and `EnablePathUnescapingStaticFiles`.
- `OnAddRoute func(Route) error` runs before insertion; return an error to reject route policy.

## Paths, params, and precedence

- `:name` matches one segment; `*` matches the rest; read with `c.Param`, `c.ParamOr`, `PathValues()`, or
  `echo.PathParam[T](c, "id")`. Priority is static → param → wildcard with backtracking.
- Trailing slash is distinct; normalize in `Pre` with `AddTrailingSlash`/`RemoveTrailingSlash`. Path match without
  method is 405 + `Allow`; no match is 404. `RouteNotFound` registers special 404 handler routes; RouterConfig handlers
  replace defaults.
- `e.Any` registers one `RouteAny` route; specific routes win. `e.Match` registers specific methods. `e.QUERY` is
  first-class (RFC 10008).

## Route metadata and reversal

- Registration and `e.Router().Routes()` return `RouteInfo{Name, Method, Path, Parameters}`; without `Route.Name`,
  `Name` is `METHOD:path`.
- `c.RouteInfo()` returns the matched route; `Name` is explicit only (empty for plain `e.GET`). 404/405 without
  `RouteNotFound` report sentinel names `echo_route_not_found_name`/`echo_route_method_not_allowed_name`.
- `Routes()` includes group `RouteNotFound` entries; take it after registration before serving. `Routes.Reverse` returns
  `(string, error)`; check `err` from `path, err := routes.Reverse("resource", id)` (route not found). Missing params
  stay `:name`/labels; values are not escaped.

## Groups and middleware placement

```go
// Partial: e, auth middleware, and handlers are app-owned.
api := e.Group("/api", requireAuth)
api.GET("/resources", listResources)
admin := api.Group("/admin", requireAdmin) // /api/admin
admin.GET("/resources/:id", getResource)
```

- Prefixes concatenate literally (`api.GET("resources", h)` -> `/apiresources`); use a leading `/`.
- Group middleware runs before route middleware and can answer early, skipping route guards; put access checks on the
  group owning the data.
- `Group.Use` implicitly registers `RouteNotFound` routes for `""`/`"/*"` when group middleware exists, so middleware
  handles unmatched paths too. `Config.NoGroupAutoRegister404Routes: true` disables; test 404/CORS/auth.
- `Pre` is for changing what the router sees: `middleware.Rewrite`, `MethodOverride`, and trailing-slash middleware.
  `Use` is for post-routing concerns; do not put CORS/CSRF/auth in `Pre`.
- `MethodOverride` accepts only POST and (since v5.4.0) cannot override to `GET`, `HEAD`, `OPTIONS`, `TRACE`, or
  `CONNECT`; register it with `Pre` before CSRF.

## Context pooling and net/http interop

- `ServeHTTP` pools and resets a `*Context`; a retained pointer is reused by another request. Capture values and
  `c.Request().Context()` first; detached jobs need their own cancelable context and timeout.
- `e.NewContext(r, w)` allocates a standalone test context; `AcquireContext`/`ReleaseContext` belong to custom server
  loops.
- `c.Set`/`c.Get` are request-scoped and cleared by `Reset`, not a cache; use `echo.ContextGet[T]`/`ContextGetOr` across
  middleware/handler.
- `WrapHandler`/`WrapMiddleware` adapt `net/http` and copy route pattern/path values; a panic escaping recovery is
  handled by net/http, which closes the connection.

## Static files and embedded assets

```go
// Partial: e is the router, embedded is an embed.FS, and public is a
// directory under Filesystem.
e.Static("/assets", "public")
e.StaticFS("/static", echo.MustSubFS(embedded, "dist"))
```

- `Echo.Filesystem` defaults to the current working directory (wrapping `os.DirFS`); set it once before serving.
  `e.Static` serves GET routes. Mounts without a trailing slash register a prefix redirect plus `prefix+"/*"`,
  preventing `/assetsadmin` from reaching `<root>/admin`; directories serve `index.html` when present.
- `middleware.Static` under `Echo.Use`/`Group.Use` runs before route guards; never use it to protect assets.
- Keep `StaticConfig.EnablePathUnescaping`, `Config.EnablePathUnescapingStaticFiles`, and `UnescapePathParamValues` off;
  unescaping can bypass route guards (`StaticConfig.DisablePathUnescaping` is deprecated/ignored).
- `UseEscapedPathForMatching`: default `false` prefers `URL.RawPath`; `true` selects decoded `URL.Path`, makes static
  unescaping config irrelevant, and risks guarded-file bypass. Do not enable it as an unescaping fix.
- Static paths reject `.`, `..`, and empty segments (also after unescaping). HTML5 mode (`middleware.Static` only) may
  serve `index.html` for router 404s; `Echo.Static`/`StaticFS` have no HTML5 mode. Keep protected files outside
  middleware roots; use relative `fs.FS` paths; never combine unescaping with route ACLs.

## AutoHandleHEAD and explicit HEAD routes

- `AutoHandleHEAD` is off by default: HEAD on a GET-only route returns 405 with `Allow`; register `e.HEAD` explicitly
  where needed.
- When enabled, HEAD runs the GET handler in full and only suppresses the body. In v5.5.0, `Allow` lists `HEAD` for GET
  routes (on 405/OPTIONS) and a HEAD response preserves the inferred `Content-Type` and sets `Content-Length` from the
  GET body. Side effects and quotas still run; `Any` is not wrapped.
- Prefer explicit `e.HEAD` (or `OnAddRoute`) for public metadata; never enable globally on costly/mutating GETs.

## Bad to good

```go
// Partial: e is *echo.Echo; requireAuth, serveFiles, middleware are app-owned.
// Bad: static middleware runs in Use before route guards.
e.Use(middleware.Static("assets"))
guard := e.Group("/admin", requireAuth)
guard.GET("/files/*", serveFiles)
```

```go
// Partial: e is *echo.Echo; requireAuth, middleware are app-owned.
// Good: guarded static routes on the group that owns access.
guard := e.Group("/admin", requireAuth)
guard.Static("/files", "assets")
```

## Checklist

- [ ] Router config is explicit; duplicate routes fail or are deliberate.
- [ ] Params, wildcards, precedence, trailing slashes, 404/405, and `Allow` have tests.
- [ ] Group paths start with `/`; auth/404 middleware behavior is intentional.
- [ ] Context is never retained; goroutines use the right context policy.
- [ ] Static mounts carry their guards; unescaping stays off; embed paths are relative.
- [ ] HEAD behavior is explicit and safe.

## Related references

- Read `middleware.md` for middleware order and `Pre`/`Use` placement.

## Sources

- [Echo v5 routing](https://echo.labstack.com/guide/routing/)
- [Echo v5 context](https://echo.labstack.com/guide/context/)
- [Serving static files](https://echo.labstack.com/guide/static-files/)
- [Echo v5.5.0 source router.go](https://github.com/labstack/echo/blob/v5.5.0/router.go),
  [router_concurrent.go](https://github.com/labstack/echo/blob/v5.5.0/router_concurrent.go),
  [group.go](https://github.com/labstack/echo/blob/v5.5.0/group.go)
- [Echo v5.5.0 source echo.go](https://github.com/labstack/echo/blob/v5.5.0/echo.go)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
