# Echo v5 operations: server, TLS, shutdown, proxies

## Read this when

Starting or stopping an Echo service: `StartConfig`, server timeouts, signals and graceful shutdown, TLS, trusted client
IP/scheme extractors, proxy/CDN deployment, or operational verification.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0, published 2026-12-12; module declares `go 1.25.0`).

## Hard rules

- Serve production with `StartConfig.Start(ctx, e)` from a signal context; `e.Start` is a shortcut, not full operations.
- Set server timeouts/max headers in `BeforeServeFunc`; leave `WriteTimeout` 0 or long enough for long-lived streams.
  Use a non-negative `GracefulTimeout` shorter than orchestrator termination grace; report drain failures via
  `OnShutdownError`.
- `StartTLS` uses a TLS 1.2 floor only when `TLSConfig` is nil; supplied configs set `MinVersion`. v5.5.0 clones non-nil
  `TLSConfig`.
- `RealIP` defaults to the direct peer and forwarded IP needs an opt-in extractor; `Context.Scheme()` defaults to
  headers from trusted loopback/link-local/private/Unix peers. Add `TrustIPRange` for public proxy CIDRs; never use
  legacy extractors; the edge must overwrite headers.

## StartConfig and server timeouts

```go
// Partial: newRouter and service are application-owned.
func run(ctx context.Context, service Service) error {
	cfg := echo.StartConfig{
		Address:         ":8080",
		GracefulTimeout: 10 * time.Second,
		OnShutdownError: func(err error) { slog.Error("shutdown", "error", err) },
		BeforeServeFunc: func(s *http.Server) error {
			s.ReadHeaderTimeout = 5 * time.Second
			s.ReadTimeout = 30 * time.Second
			s.IdleTimeout = 60 * time.Second
			s.MaxHeaderBytes = 1 << 20
			// s.WriteTimeout = 0 // keep unset for long-lived streams
			return nil
		},
	}
	return cfg.Start(ctx, newRouter(service))
}
```

- Fields: `Address`; `HideBanner`/`HidePort`; `CertFilesystem`; `TLSConfig`; `Listener`; `ListenerNetwork`;
  `ListenerAddrFunc`; `GracefulTimeout`; `OnShutdownError`; `BeforeServeFunc`.
- Echo's server sets `ReadTimeout` 30 s and a slog `ErrorLog`; `ReadHeaderTimeout`, `WriteTimeout`, `IdleTimeout`, and
  `MaxHeaderBytes` are zero unless `BeforeServeFunc` sets them. `BeforeServeFunc` runs after listener creation and
  before Serve; an error closes the listener.
- `ListenerAddrFunc` receives the actual bound address; tests set `Address: "127.0.0.1:0"`. `Start` returns Serve's
  error except `http.ErrServerClosed`; `HideBanner`/`HidePort` suppress startup lines. For a custom `http.Server`, start
  a goroutine, wait for the signal context, then `s.Shutdown` with a timeout; treat `http.ErrServerClosed` as normal.

## Signals and graceful shutdown

```go
// Partial: app-defined run/service.
func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	err := run(ctx, service)
	stop()
	if err != nil {
		slog.Error("server", "error", err)
		os.Exit(1)
	}
}
```

- With `GracefulTimeout >= 0`, Echo waits for `ctx.Done()`, calls `server.Shutdown`, and drains requests. Zero uses 10
  s; negative disables the goroutine (no shutdown on context cancel).
- `OnShutdownError` runs when `Shutdown` exceeds the timeout; otherwise Echo logs it. Set drain shorter than
  orchestrator termination grace; handlers need their own deadlines so they do not run past drain.
- SIGINT/SIGTERM cancel via `signal.NotifyContext`; exit-code distinctions need an explicit channel. Shutdown does not
  force-cancel handlers: observe `c.Request().Context()`.

## TLS

```go
// Partial: e is the router; ctx and certificate paths come from main.
cfg := echo.StartConfig{
	Address:   ":8443",
	TLSConfig: &tls.Config{MinVersion: tls.VersionTLS13, NextProtos: []string{"h2"}},
}
err := cfg.StartTLS(ctx, e, "cert.pem", "key.pem")
```

- `StartTLS(ctx, h, certFile, keyFile)` takes `fs.FS`-relative paths or `[]byte`; `CertFilesystem` defaults to
  `os.DirFS(".")`, and `fs.FS` paths must be relative (a leading `/` is invalid). Use a relative path, `[]byte`
  (`os.ReadFile`/`embed`), or `os.DirFS("/")` with a relative name. Nil `TLSConfig` uses TLS 1.2 + h2; supplied configs
  keep `MinVersion` and are cloned in v5.5.0.
- v5.5.0 clones non-nil `TLSConfig` and sets a fresh `Certificates` slice instead of mutating caller config. Setups
  sharing one config with `tls.NewListener`/`GetConfigForClient` no longer get Echo's certificate implicitly; set
  `Certificates` yourself.
- Custom `Listener` is not wrapped/reconfigured; a supplied TLS listener must carry certificates. HSTS, secure cookies,
  redirects depend on `c.Scheme()`; configure scheme trust for TLS proxies. Prefer TLS 1.3 where clients allow. For
  Let's Encrypt/`autocert`, see `auto-tls.md`.

## Client IP and request scheme trust

```go
// Partial: e is the router and proxyNet is the parsed *net.IPNet for your
// proxy/load-balancer CIDR.
e.IPExtractor = echo.ExtractIPFromXFFHeader(echo.TrustIPRange(proxyNet))
e.SchemeExtractor = echo.ExtractSchemeFromHeaders(echo.TrustIPRange(proxyNet))
```

- `Context.RealIP()` defaults to the direct peer (`RemoteAddr`) in v5. `ExtractIPDirect()` makes that explicit.
  Forwarded IP headers are trusted only when you enable `ExtractIPFromXFFHeader` or `ExtractIPFromRealIPHeader`; those
  trust loopback, link-local, and private peers by default, controllable with `TrustLoopback`, `TrustLinkLocal`,
  `TrustPrivateNet`, `TrustIPRange`.
- `Context.Scheme()` defaults to `ExtractSchemeFromHeaders()`, trusting forwarded scheme headers only from loopback,
  link-local, private, or Unix-socket peers. When `X-Forwarded-Proto` is present, only its last value is used,
  lowercased; invalid values become `http` (no fallback). `ExtractSchemeDirect()` ignores forwarding headers.
- Public proxies/CDNs (Cloudflare, CloudFront, Azure Front Door, GCP LB/GKE Ingress, `100.64.0.0/10`) are outside
  default trust: pass parsed CIDRs to `TrustIPRange` for both extractors or forwarded scheme/IP is ignored and
  HSTS/redirects/limits break. Trust only your deployment ranges.
- The outermost proxy must set or overwrite `X-Forwarded-Proto` (nginx: `proxy_set_header X-Forwarded-Proto $scheme;`)
  and control/sanitize client `X-Forwarded-For`. Never use `LegacyIPExtractor`/`LegacySchemeExtractor` in production.
- Address and scheme are independent; rate limits, logs, auth, HSTS, redirects, cookies must use the same trust
  configuration.
- `httptest.NewRequest` sets untrusted `RemoteAddr` `192.0.2.1:1234`; set `req.RemoteAddr = "10.0.0.1:1234"` for a
  trusted private proxy test (`testing.md`, `redirect.md`).

## Logging, health, and deployment checks

- Use structured `slog` in production; attach request ID/path/latency via RequestLogger, never tokens/bodies/queries.
  Log startup/shutdown errors once; `HideBanner`/`HidePort` keep startup to one line.
- Expose liveness/readiness separately; skip rate limits/CSRF for health checks with a skipper. Run `gofmt`, `go vet`,
  `go build`, `go test`, and `go test -race` in CI; verify shutdown with lifecycle tests (`testing.md`) and
  `GracefulTimeout` shorter than orchestrator grace.

## Bad to good

```go
// Partial: main wiring/imports supplied.
// Bad: e.Start demo shortcut; no custom timeouts/TLS/OnShutdownError/drain policy.
func main() {
	e := echo.New()
	log.Fatal(e.Start(":8080"))
}
```

```go
// Partial: main wiring/imports supplied.
// Good: signal context, timeouts, drain, and one error report.
func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	cfg := echo.StartConfig{
		Address:         ":8080",
		GracefulTimeout: 10 * time.Second,
		OnShutdownError: func(err error) { slog.Error("shutdown", "error", err) },
		BeforeServeFunc: func(s *http.Server) error {
			s.ReadHeaderTimeout = 5 * time.Second
			s.ReadTimeout = 30 * time.Second
			s.IdleTimeout = 60 * time.Second
			return nil
		},
	}
	if err := cfg.Start(ctx, echo.New()); err != nil {
		slog.Error("server", "error", err)
		os.Exit(1)
	}
}
```

## Verify

- [ ] Server timeouts set; long-lived stream `WriteTimeout` policy documented.
- [ ] Signal context cancels `Start`, drain completes within `GracefulTimeout`, and `OnShutdownError` is handled.
- [ ] `TLSConfig` MinVersion explicit; StartTLS clone semantics understood.
- [ ] Extractors use trusted proxy CIDRs; edge overwrites headers; tests cover trusted/untrusted peers.
- [ ] CI runs `go vet ./...`, `go test ./...`, `go test -race ./...`.

## Related references

- Read `auto-tls.md` for autocert and HTTP-01.

## Sources

- [Echo v5.5.0 source server.go](https://github.com/labstack/echo/blob/v5.5.0/server.go)
- [Echo v5 graceful shutdown cookbook](https://echo.labstack.com/cookbook/graceful-shutdown/)
- [Echo v5 IP address guide](https://echo.labstack.com/guide/ip-address/)
- [Echo v5 request scheme and trusted proxies](https://echo.labstack.com/guide/request-scheme/)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
- [Echo SECURITY.md](https://raw.githubusercontent.com/labstack/echo/v5.5.0/SECURITY.md)
