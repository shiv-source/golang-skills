# Server, operations, and testing: Echo v4 to v5.5

## Read this when

Applying or reviewing Echo `echo-v4-to-v5` changes for `StartConfig`, startup/shutdown lifecycles, timeouts, listeners,
static TLS and autocert Auto TLS, `Echo` configuration fields, and test harnesses (`echotest`, lifecycle tests). Read
with `coverage.md`, `index.md`, and the shared workflow.

**Version:** Hop `echo-v4-to-v5`; source Echo v4.16.6 (source-only, retrieved 2026-12-26) → destination Go 1.27.x + Echo
**v5.5.0** (published 2026-12-12; module `go 1.25.0`; retrieved 2026-12-26). Re-verify the latest stable v5.5.x; exclude
pre-releases. Standalone.

## Hard rules

- Go 1.27.x is a precondition; never combine Go migration with this hop. Echo v4 is source-only (inventory pin v4.16.6);
  destination is Echo v5.5.0.
- Serve production with `StartConfig.Start(ctx, e)` or `StartConfig.StartTLS(...)` and a signal context; configure
  timeouts in `BeforeServeFunc`; keep `GracefulTimeout` shorter than orchestrator termination grace; report drain errors
  with `OnShutdownError`.
- Never use removed v4 start/shutdown methods or `Echo` fields in new code; set `MinVersion` explicitly, never commit
  private keys, and keep custom listeners/TLS listeners explicit. Current v5.5.0 depth is in `golang-echo`; Go rules are
  in `golang`; link by name, do not copy.

## StartConfig, shutdown, and server fields

- **Replaced start/shutdown surface.** v4 `e.StartTLS`, `e.StartAutoTLS`, `e.StartH2CServer`, `e.StartServer`,
  `e.Shutdown`, `e.Close`, and listener address helpers are removed. v5 uses `StartConfig.Start(ctx, h)` and
  `StartConfig.StartTLS(ctx, h, certFile, keyFile)`; `e.Start` remains a shortcut. Grep removed methods and compile the
  destination startup path.
- **Graceful shutdown.** `StartConfig{GracefulTimeout, OnShutdownError}` replaces v4 shutdown calls; `GracefulTimeout`
  defaults to 10 s (zero means 10 s; negative disables the shutdown goroutine), and v5.0.4 waits for the shutdown
  goroutine after `Serve` returns. Use `signal.NotifyContext` and test startup/cancellation/drain with a listener
  address channel, never sleeps.
- **Server timeouts and banners.** v5 `StartConfig` creates a server with `ReadTimeout` 30 s; `WriteTimeout` is no
  longer set (v5.1.0). Configure read/idle/max-header/write timeouts in `BeforeServeFunc` (leave write timeout unset or
  long enough for long-lived streams); `HideBanner`/`HidePort` replace v4 fields. `ErrorLog` uses the Echo slog logger.
- **Listeners.** `StartConfig.Listener` (v5.1.0), context-aware listener creation (v5.1.1), `ListenerNetwork`, and
  `ListenerAddrFunc` replace v4 `e.Listener`/`ListenerNetwork`. A custom listener is served as provided and is not
  wrapped in TLS; a supplied TLS listener must already carry certificates. Test custom-listener startup and address
  discovery.
- **Echo fields → Config/StartConfig.** v4 `Echo` fields `Debug`, `HideBanner`, `HidePort`, `StdLogger`, `Server`,
  `TLSServer`, `Listener`, `TLSListener`, `AutoTLSManager`, `ListenerNetwork`, `DisableHTTP2`, `OnAddRouteHandler`, and
  `EnablePathUnescapingStaticFiles` are removed; v5 uses `Config`/`StartConfig` (including the `*slog.Logger` logger,
  router, binder, validator, renderers, and serializers), `OnAddRoute func(echo.Route) error` (errors abort route
  registration), and `Config.EnablePathUnescapingStaticFiles`. `NewDefaultFS` is added in v5.1.0; `Echo.Filesystem`
  defaults to the current working directory. Grep removed fields and compile filesystem use.

## TLS and Auto TLS

- **Static TLS.** v4 `e.StartTLS(address, certFile, keyFile)` with server fields becomes v5
  `StartConfig.StartTLS(ctx, h, certFile, keyFile)`; `CertFilesystem` defaults to `os.DirFS(".")`. String paths are
  `fs.FS`-relative (a leading `/` is invalid) or `[]byte` (`ErrInvalidCertOrKeyType` for other types). Nil `TLSConfig`
  uses TLS 1.2 + h2; non-nil `TLSConfig` keeps its `MinVersion` and is cloned in v5.5.0 with a fresh `Certificates`
  slice. Compile static TLS and test shared-config semantics.
- **Auto TLS → autocert.** v4 `e.StartAutoTLS` and `AutoTLSManager` are removed. Wire
  `golang.org/x/crypto/acme/autocert` **v0.62.0**:
  `Manager{Prompt: autocert.AcceptTOS, HostPolicy: autocert.HostWhitelist(...), Cache: autocert.DirCache(...)}`; use
  `m.TLSConfig()` (sets `GetCertificate` and `NextProtos` including `acme.ALPNProto`) or a custom `http.Server` with
  `GetCertificate` and `NextProtos`; `m.TLSConfig()` does not set `MinVersion`, so set it explicitly.
  `HTTPHandler(fallback)` serves HTTP-01 on port 80: `/.well-known/acme-challenge/` is answered, other paths delegate; a
  nil fallback redirects GET/HEAD to HTTPS with 302 and returns 400 for other methods. `Manager.Listener()` exists;
  there is no `Manager.Listen`. Do not mix static certificates with autocert or commit ACME account keys/private keys;
  test host policy, cache, and handshake.
- **Custom server.** For non-default transport tuning, `StartConfig` supports `BeforeServeFunc`; a standalone
  `http.Server` uses `m.TLSConfig()`/custom `tls.Config` with explicit timeouts and `MinVersion`, and handles
  `http.ErrServerClosed`/`Shutdown` with the signal context.

## Testing migration

- **Contexts and pool safety.** v4 `e.NewContext(r, w) Context` becomes `*echo.Context`; v5 adds package
  `echo.NewContext(r, w, opts ...any) *Context`, `AcquireContext`/`ReleaseContext`, and `SetRequest`. Keep pooled
  contexts unretained; test with `-race` when concurrency/shared state changes.
- **`echotest` helpers.** v5 `echotest.ContextConfig` provides `Headers`, `JSONBody`, `FormValues`, `QueryValues`,
  `PathValues`, `RouteInfo`, and `MultipartForm`, with `ToContextRecorder`/`ServeWithHandler`; `echotest` starts a bare
  `echo.New()` and skips routing/global/group middleware, so use `ServeHTTP` for auth/CORS/order/404. `StartConfig`
  `ListenerAddrFunc` supports lifecycle tests; `httptest.NewRequest` uses untrusted `192.0.2.1:1234` for trusted-proxy
  tests. Compile example tests and run them on Go 1.27.5 + Echo v5.5.0.

## Before and after

Before: v4 source-only (never recommend). After: destination Go 1.27.x + Echo v5.5.0.

```go
// Partial: echo, http, tls, slog imports are supplied.
// Before (v4 source-only; do not use): Echo-managed TLS start and shutdown.
func serve(ctx context.Context, e *echo.Echo) error {
	go func() {
		if err := e.StartTLS(":8443", "cert.pem", "key.pem"); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("server", "error", err)
		}
	}()
	<-ctx.Done()
	return e.Shutdown(ctx)
}
```

```go
// Partial: echo, http, tls, slog imports are supplied.
// After (Go 1.27.x + Echo v5.5.0): StartConfig with TLS 1.3 minimum (explicit floor) and graceful drain.
func serve(ctx context.Context, e *echo.Echo) error {
	cfg := echo.StartConfig{
		Address:         ":8443",
		TLSConfig:       &tls.Config{MinVersion: tls.VersionTLS13},
		GracefulTimeout: 10 * time.Second,
	}
	return cfg.StartTLS(ctx, e, "cert.pem", "key.pem")
}
```

## Checklist

- [ ] `StartConfig.Start`/`StartTLS`, `GracefulTimeout`, `OnShutdownError`, and signal context replace removed v4 start/
      shutdown methods; lifecycle tests pass with bounded waits.
- [ ] Server timeouts/headers configured in `BeforeServeFunc`; `HideBanner`/`HidePort` and slog logging aligned; custom
      listener/TLS listener assumptions documented.
- [ ] Static TLS uses `StartTLS` with relative/`[]byte` cert paths and explicit `MinVersion`; v5.5.0 clone behavior
      understood; autocert uses `v0.62.0` with host policy, cache, ALPN/TLSConfig, and `HTTPHandler` as needed.
- [ ] Removed v4 `Echo` fields, including `OnAddRouteHandler`/`EnablePathUnescapingStaticFiles` and
      `DisableHTTP2`/`StdLogger`/`Server`/`TLSServer`/listener fields, are gone; `Filesystem` defaults and
      `NewDefaultFS` behavior verified.
- [ ] `NewContext`/`echotest`/`ServeHTTP` tests compile and pass on Go 1.27.5 + Echo v5.5.0; pool/no-retain and
      trusted-proxy test behavior checked.

## Related references

- Read `coverage.md` for the SRV rows 53–60, classes, and verification methods.
- Read `index.md` for the hop boundary and the other Echo migration leaves.

## Sources

- [Echo v4.16.6 release](https://github.com/labstack/echo/releases/tag/v4.16.6),
  [source](https://github.com/labstack/echo/tree/v4.16.6),
  [README](https://raw.githubusercontent.com/labstack/echo/v4.16.6/README.md)
- [Echo v5.5.0 release](https://github.com/labstack/echo/releases/tag/v5.5.0),
  [source](https://github.com/labstack/echo/tree/v5.5.0),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md),
  [API changes](https://raw.githubusercontent.com/labstack/echo/v5.5.0/API_CHANGES_V5.md)
- [Echo v5 package](https://pkg.go.dev/github.com/labstack/echo/v5@v5.5.0),
  [`echotest`](https://pkg.go.dev/github.com/labstack/echo/v5/echotest),
  [autocert](https://pkg.go.dev/golang.org/x/crypto/acme/autocert)
- Pins retrieved 2026-12-26; re-verify before executing.
