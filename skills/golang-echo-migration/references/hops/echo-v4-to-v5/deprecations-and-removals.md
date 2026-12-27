# Deprecations and removals: Echo v4 to v5.5

## Read this when

Running the Echo `echo-v4-to-v5` removal sweep: removed or renamed Echo types/methods/fields, middleware configs and
constants, legacy extractors, pre-v4.13 JWT source, static unescaping configuration, and v5-only fixes to confirm on the
destination. Read with `coverage.md`, `index.md`, and the shared workflow.

**Version:** Hop `echo-v4-to-v5`; source Echo v4.16.6 (source-only, retrieved 2026-12-26) → destination Go 1.27.x + Echo
**v5.5.0** (published 2026-12-12; module `go 1.25.0`; retrieved 2026-12-26). Re-verify the latest stable v5.5.x; exclude
pre-releases. Standalone.

## Hard rules

- Go 1.27.x is a precondition; never combine Go migration with this hop. Echo v4 is source-only (inventory pin v4.16.6);
  destination is Echo v5.5.0.
- Removed and deprecated names below are **sweep targets**, not recommendations. Active code must use v5.5.0 names; v4
  appears only in labelled `Before`/removal data.
- Keep legacy extractors off, do not pin older v5 releases, and verify the destination v5.5.0 includes the v5.0–v5.4.x
  security fixes. Current v5.5.0 depth is in `golang-echo`; Go rules are in `golang`; link by name, do not copy.

## Removed Echo surface and types

- **`echo.Map`.** `type Map map[string]interface{}` is removed; use `map[string]any`. Grep `echo.Map` and compile.
- **Removed constants and package helpers.** `echo.CONNECT` constant (use `http.MethodConnect`) and package function
  `echo.GetPath(r)` (use `r.URL.Path` or `r.URL.RawPath`) are removed; `(*Echo).CONNECT` and `(*Group).CONNECT` remain.
- **Router/routes/context surface.** v4 `e.Routes() []*Route`, concrete `e.Router() *Router`, `e.Routers`, `e.Reverse`,
  `e.URI`, `e.URL`, and `e.Host` are removed; use v5 `Router`/`Routes`/`RouteInfo`, `RouteInfo.Reverse`,
  `Routes.Reverse`, `NewVirtualHostHandler` for host routing, and `e.QUERY`/`Match`/method helpers per the routing leaf.
- **Startup, shutdown, and Echo fields.** `e.StartTLS`, `e.StartAutoTLS`, `e.StartH2CServer`, `e.StartServer`,
  `e.Shutdown`, `e.Close`, `e.ListenerAddr`, and `e.TLSListenerAddr` are removed; migrate to `StartConfig`. Removed
  `Echo` fields are `Debug`, `HideBanner`, `HidePort`, `StdLogger`, `Server`, `TLSServer`, `Listener`, `TLSListener`,
  `AutoTLSManager`, `ListenerNetwork`, `DisableHTTP2`, `OnAddRouteHandler`, and `EnablePathUnescapingStaticFiles`; use
  `Config`/`StartConfig`, `*slog.Logger`, `OnAddRoute`, and `Config.EnablePathUnescapingStaticFiles`.
- **H2 helper name.** Echo v4 source and `API_CHANGES_V5` name `e.StartH2CServer` (not `StartH2Server`); Echo v5 has no
  H2 start helper. Grep `StartH2` and configure H2 through `StartConfig`/`BeforeServeFunc` or `http.Server`.
- **HTTPError and response surface.** `HTTPError.SetInternal`/`WithInternal` are removed; variadic
  `NewHTTPError(code, message ...interface{})` becomes `NewHTTPError(code int, message string)`; `ErrNotFound` and
  similar values are no longer `*HTTPError`; `Response().Committed` is no longer directly accessible through
  `c.Response()` (use `echo.UnwrapResponse`). See the responses leaf for replacements.

## Removed or renamed middleware and config

- **Middleware identifiers.** Remove v4 `Logger`, `LoggerWithConfig`, `LoggerConfig`, `Timeout`, `TimeoutWithConfig`,
  `TimeoutConfig`, `LogErrorFunc`, `TargetProvider`, `ErrKeyAuthMissing`, `CSRFErrorHandler`, and the twelve removed
  defaults (`DefaultBasicAuthConfig`, `DefaultBodyDumpConfig`, `DefaultBodyLimitConfig`, `DefaultCORSConfig`,
  `DefaultDecompressConfig`, `DefaultGzipConfig`, `DefaultLoggerConfig`, `DefaultRedirectConfig`,
  `DefaultRequestIDConfig`, `DefaultRewriteConfig`, `DefaultTimeoutConfig`, `DefaultTrailingSlashConfig`); retained
  defaults (`DefaultRecoverConfig`, `DefaultSecureConfig`, `DefaultCSRFConfig`, `DefaultKeyAuthConfig`,
  `DefaultMethodOverrideConfig`, `DefaultProxyConfig`, `DefaultRateLimiterConfig`, `DefaultStaticConfig`) stay valid.
  `TrailingSlashConfig` is split into `AddTrailingSlashConfig` and `RemoveTrailingSlashConfig`; `BodyDumpHandler` arity
  changes to include the handler error; `MiddlewareConfigurator` is added. Grep every removed identifier, compile
  configs, and use v5 `RequestLogger`/`ContextTimeout` per the middleware leaf.
- **Core JWT source.** `middleware.JWT`, `JWTWithConfig`, and `JWTConfig` are absent from Echo v4.16.6 (deprecated
  v4.10.0; removed from core v4.13.0; CVE-2024-51744). Pre-v4.13 v4 snippets are source-only. Replace core JWT with
  `github.com/labstack/echo-jwt/v5` **v5.0.2** (`golang-jwt/jwt/v5` v5.3.1, `echo/v5` v5.2.1) and test valid, missing,
  and invalid tokens; never re-import v4 core JWT.
- **Static configuration.** `DisablePathUnescaping` is deprecated in v5.2.1 in favor of `EnablePathUnescaping` (default
  false); v4.16.6 already exposes `EnablePathUnescaping` and has no `DisablePathUnescaping`. Grep static config, keep
  unescaping off, and test guarded files.
- **Legacy extractors.** `LegacyIPExtractor()` (v5.1.0) restores pre-v4.16.3/v4 behavior; `LegacySchemeExtractor()`
  restores unconditional forwarding-header trust (unsafe unless every request passes through a header-setting proxy).
  Both remain available but must not be newly adopted; grep `Legacy*Extractor` and run proxy/security tests.

## Destination fixes and no-action rows

- **Destination fixes (v5-only issues plus v4.16.1 backports).** v5-only issues (encoded empty static segments,
  BodyDump/BodyLimit overflow, X-Real-IP extractor, Windows backslash static traversal) are fixed by
  v5.4.1/v5.4.3/v5.0.3; WebSocket proxy advisories `GHSA-9969-6676-49h5`/`GHSA-cxf3-9h37-7rr8` are fixed in
  v4.16.1/v5.4.1; v5.4.2/v4.16.2 hardening reviewed; destination v5.5.0 includes all. Confirm the target pin is v5.5.0;
  run static/body/proxy/WebSocket tests and do not pin older v5.
- **Non-breaking v5 fixes.** Once on v5.5.0, no project action is required for v5.0.1–v5.5.0 fixes including
  `IsWebSocket` RFC 6455 checks, hot-path/binding performance, Static 404/overwrite behavior, `BindHeaders` nil
  handling, `Router.Remove` preserving `RouteNotFound`, `QueryParam` fast-path skipping, and `Recover` rejecting
  negative `StackSize`. Run unit/race tests and review custom code only if it relied on the old buggy behavior.
- **Coverage rows 69–70** are explicit no-action rows; record the evidence keys from `coverage.md` in the checkpoint.

## Before and after

Before: v4 source-only (never recommend). After: destination Go 1.27.x + Echo v5.5.0.

```go
// Partial: echo import is supplied.
// Before (v4 source-only; do not use): echo.Map removed in v5.
func payload() echo.Map {
	return echo.Map{"ok": true}
}
```

```go
// Partial: echo import is supplied.
// After (Go 1.27.x + Echo v5.5.0): map[string]any.
func payload() map[string]any {
	return map[string]any{"ok": true}
}
```

## Checklist

- [ ] `echo.Map` is replaced with `map[string]any`; package `echo.CONNECT` constant and `echo.GetPath(r)` function are
      migrated while `(*Echo).CONNECT`/`(*Group).CONNECT` remain; removed Router/routes/context and startup/shutdown
      symbols are gone from active code outside `Before`/removal data.
- [ ] Removed `Echo` fields (`OnAddRouteHandler`, `EnablePathUnescapingStaticFiles` included) and v4 middleware
      identifiers (`Logger*`, `Timeout*`, `TrailingSlashConfig`, `CSRFErrorHandler`, twelve removed Default configs,
      `BodyDumpHandler` arity) are migrated and compile.
- [ ] Core JWT is absent; `echo-jwt/v5` v5.0.2 is used where needed with token tests; pre-v4.13 v4 code is source-only.
- [ ] Static config uses `EnablePathUnescaping` (off by default); legacy extractors are not adopted; proxy/security
      tests pass.
- [ ] Target pin is v5.5.0 with v5-only fixes included; non-breaking fix review/no-action evidence recorded in the
      checkpoint; no older v5 pin.

## Related references

- Read `coverage.md` for the DEP rows 61–70, classes, and verification methods.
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
