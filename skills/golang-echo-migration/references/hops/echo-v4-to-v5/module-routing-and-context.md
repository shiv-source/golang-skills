# Module, routing, and context: Echo v4 to v5.5

## Read this when

Applying or reviewing the Echo `echo-v4-to-v5` changes for the module path, imports, `Context`/handlers, logging,
`Config`/`Router`/routes, context pooling, groups, and route metadata. Read with `coverage.md`, `index.md`, and the
shared workflow.

**Version:** Hop `echo-v4-to-v5`; source Echo v4.16.6 (source-only, retrieved 2026-12-26) → destination Go 1.27.x + Echo
**v5.5.0** (published 2026-12-12; module `go 1.25.0`; retrieved 2026-12-26). Re-verify the latest stable v5.5.x; exclude
pre-releases. Standalone.

## Hard rules

- Go 1.27.x must already be delivered; below Go 1.27 use `golang-migration` stepwise first and never combine Go and Echo
  migrations. Source inventory is Echo v4.16.6 (source-only); destination is Echo v5.5.0.
- Move the module path from `github.com/labstack/echo/v4` to `github.com/labstack/echo/v5` and imports from `/v4` to
  `/v5`; v5's module floor `go 1.25.0` does not lower the project precondition Go 1.27.x.
- Echo v4 code appears only as labelled `Before`/removal data. New code uses v5 pointer `*echo.Context`, `*slog.Logger`,
  `Router`/`Routes`/`RouteInfo`, and the v5 configuration surface; never keep v4 shims or dual handlers.
- Configure fields, middleware, and routes before serving; a retained pooled `*echo.Context` is unsafe. Current v5.5.0
  API depth belongs to `golang-echo`; Go-level rules belong to `golang`; link by name, do not copy their baseline.

## Module, support window, and Go floor

- **Module/import path.** Replace `require github.com/labstack/echo/v4` with `github.com/labstack/echo/v5@v5.5.0`
  (v5.5.0; module `go 1.25.0`), rewrite imports to `/v5`, then run `go mod tidy`. Verify with `go list -m`, an import
  grep, `go mod tidy -diff`, and `go build ./...` on Go 1.27.5 + Echo v5.5.0.
- **Support window.** v4 routine bug fixes end 2026-12-31; free public security-only v4 fixes run through 2027-12-31;
  only the latest 4.x is patched. Record the upgrade date and destination support window in the checkpoint; do not
  recommend staying on v4.
- **Module go lines.** v4.16.6 declares `go 1.26.0`; v5.5.0 declares `go 1.25.0` (does not lower the Go 1.27.x project
  precondition). Confirm `go version` and `go.mod`; this row needs no code action once the project is on Go 1.27.x.
- **Source pin.** Reserve inventory against tagged Echo v4.16.6 source; if the project is on an older v4, record the
  delta and include the v4.16.0–v4.16.6 hardening backports before migrating. v4.16.6 is source-only data.

## Context, handlers, logging, and configuration

- **Handler and error-handler shapes.** `echo.Context` changes from an interface to a `*echo.Context` struct;
  `HandlerFunc` is `func(c *echo.Context) error`; `HTTPErrorHandler` is `func(c *echo.Context, err error)`. Update
  middleware, handlers, custom `Binder`, `Renderer`, `Validator`, `JSONSerializer`, and error handlers together.
- **Context creation and pooling.** `e.NewContext(r, w)` now returns `*echo.Context`; the package adds
  `echo.NewContext(r, w, opts ...any) *Context`; `AcquireContext`/`ReleaseContext` serve custom server loops and
  `SetRequest` exists. `Reset` retains the pointer: never retain a pooled `*echo.Context` in a goroutine/struct; copy
  values + `c.Request().Context()` or use detached work with `context.WithoutCancel` + own timeout.
- **Path/query/context APIs.** v4 `ParamNames`/`ParamValues`/`SetParamNames`/`SetParamValues` become
  `PathValues`/`SetPathValues`; v5 adds `ParamOr`, `QueryParamOr`, `FormValueOr`, `FileFS`, `InitializeRoute`,
  `RouteInfo`, and `SetRequest`. Grep old names and update route/context tests.
- **Logging.** The custom Echo `Logger` interface and `e.StdLogger` are removed; use `*slog.Logger` via `Echo.Logger`,
  `c.Logger()`, and `c.SetLogger(*slog.Logger)`. v4 `Server`/`TLSServer` fields are removed; server setup moves to
  `StartConfig` (see `server-operations-and-testing.md`).
- **`Config` and `RouterConfig`.** `Config` adds `Logger`, `HTTPErrorHandler`, `Router`, `OnAddRoute`, `Filesystem`,
  `Binder`, `Validator`, `Renderer`, `JSONSerializer`, `IPExtractor`, `SchemeExtractor`, `FormParseMaxMemory`,
  `EnablePathUnescapingStaticFiles`, and `NoGroupAutoRegister404Routes`. `RouterConfig` adds `AllowOverwritingRoute`
  (`echo.New()` sets `true`), `AutoHandleHEAD`, `UnescapePathParamValues`, `UseEscapedPathForMatching`, and the
  not-found/method-not-allowed/options handlers. `OnAddRoute` replaces removed `OnAddRouteHandler` (signature change).
  `e.Add` panics on error; `e.AddRoute` returns `(RouteInfo, error)` with `*AddRouteError` for router conflicts and
  propagated `OnAddRoute` errors.

## Router, routes, and groups

- **Router and routes.** v4 `e.Routes() []*Route`, concrete `e.Router() *Router`, `e.Reverse`/`URI`/`URL`/`Host`, and
  `Routers` are removed; use `NewVirtualHostHandler(vhosts map[string]*Echo)` for host routing. v5 exposes the `Router`
  interface, `e.Router().Routes()` returning `Routes`, `e.GET`/method helpers returning `RouteInfo`,
  `RouteInfo{Name, Method, Path, Parameters}`, and `RouteInfo.Reverse(...any) string` /
  `Routes.Reverse(name, ...any) (string, error)`.
- **Route metadata and special routes.** `RouteNotFound` and `RouteAny` constants plus configurable not-found,
  method-not-allowed, and options handlers replace v4 defaults; `Routes` supports `Clone`, `FilterBy*`,
  `FindByMethodPath`, and `Reverse`. `NoGroupAutoRegister404Routes` disables implicit group 404 routes; v5.3.0 restores
  v4 group-404 middleware behavior, so this is no-action unless disabled deliberately.
- **Optional additions.** `QUERY`/`e.QUERY(path, handler, ...)` supports the QUERY method (RFC 10008); `AutoHandleHEAD`
  serves HEAD via GET handlers and is off by default. Adopt only when needed; neither is an exit blocker.
- **Version notes.** Echo v5.5.0 is the destination (published 2026-12-12; `API_CHANGES_V5.md` compares v4.15.0 with
  v5.0.0-alpha). `echo.labstack.com` currently renders v5.4.4 docs; verify v5.5.0 behavior against the tagged
  CHANGELOG/source, not docs-site version text. The v5.0.0 production-window note ended 2026-03-31; no action.

## Before and after

Before: v4 source-only (never recommend; shown for migration comparison). After: destination Go 1.27.x + Echo v5.5.0.

```go
// Partial: echo, http, slog imports are supplied.
// Before (v4 source-only; do not use): Context interface, e.Routes(), custom logger.
func register(e *echo.Echo, log echo.Logger) {
	e.Logger = log
	e.GET("/items", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]any{"routes": len(e.Routes())})
	})
}
```

```go
// Partial: echo, http, slog imports are supplied.
// After (Go 1.27.x + Echo v5.5.0): *echo.Context, Router().Routes(), *slog.Logger.
func register(e *echo.Echo, log *slog.Logger) {
	e.Logger = log
	e.GET("/items", func(c *echo.Context) error {
		return c.JSON(http.StatusOK, map[string]any{"routes": len(e.Router().Routes())})
	})
}
```

## Checklist

- [ ] Module path/imports moved `/v4` → `/v5` at Echo v5.5.0; `go.mod` requires Echo v5; `go mod tidy -diff` clean.
- [ ] Handler/error-handler/middleware signatures use `*echo.Context`; no retained pooled context; context creation and
      `PathValues`/new Or helpers compile and tests pass.
- [ ] Logger uses `*slog.Logger`; `Config`/`RouterConfig` fields set before serving; `e.Add` vs `e.AddRoute` duplicate
      behavior tested.
- [ ] `e.Routes`/`Router`/`Reverse`/`URI`/`URL`/`Host`/`Routers` and v4 route types are gone; host routing uses
      `NewVirtualHostHandler`; `Routes`/`RouteInfo`/`RouteAny`/`RouteNotFound` behavior and group 404 tests pass.
- [ ] Optional QUERY/AutoHandleHEAD decisions recorded; v5.5.0 source/CHANGELOG cited rather than v5.4.4 docs.

## Related references

- Read `coverage.md` for the MRC rows 1–13, classes, and verification methods.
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
- [Echo v5 package](https://pkg.go.dev/github.com/labstack/echo/v5@v5.5.0),
  [security advisories](https://api.github.com/repos/labstack/echo/security-advisories)
- Pins retrieved 2026-12-26; re-verify before executing.
