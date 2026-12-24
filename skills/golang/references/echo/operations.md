# Echo v5 operations

## Read this when

Starting or stopping an Echo service: `StartConfig`, server timeouts, TLS,
graceful shutdown, trusted proxy address and scheme, or tests for a handler,
router, or listener. Routing is `routing.md`; request logging is
`middleware.md`; telemetry is `../observability.md`.

**Version:** Go 1.27.x. Echo v5.4.7 (module `go 1.25.0`), verified from the tag
on 2026-11-26.

## Hard rules

- Serve with `StartConfig.Start(ctx, e)`; `e.Start` is demo-only.
- Set `ReadTimeout`, `ReadHeaderTimeout`, `WriteTimeout`, `IdleTimeout`, and
  `MaxHeaderBytes` in `BeforeServeFunc`; several are zero by default.
- Keep `GracefulTimeout` non-negative.
- Report a shutdown timeout through `OnShutdownError`; do not lose it.
- Build the context in `main` from signals; `Start` blocks until canceled when
  `GracefulTimeout >= 0`.
- `StartTLS` sets a TLS 1.2 floor only when `TLSConfig` is nil; a supplied
  config must set `MinVersion` itself.
- Trust forwarded address and scheme headers only from known proxies.
- Tests use `e.ServeHTTP` or `StartConfig` on `127.0.0.1:0`.

## Startup and StartConfig

```go
// Partial: Service, newRouter, and service come from the application.
func run(ctx context.Context, svc Service) error {
	cfg := echo.StartConfig{
		Address:         ":8080",
		GracefulTimeout: 10 * time.Second,
		OnShutdownError: func(err error) { slog.Error("shutdown", "error", err) },
		BeforeServeFunc: func(s *http.Server) error {
			s.ReadHeaderTimeout = 5 * time.Second
			s.ReadTimeout, s.WriteTimeout = 30*time.Second, 30*time.Second
			s.IdleTimeout, s.MaxHeaderBytes = 60*time.Second, 1<<20
			return nil
		},
	}
	return cfg.Start(ctx, newRouter(svc))
}
```

- Built server: `ReadTimeout` 30 s; `WriteTimeout`, `ReadHeaderTimeout`, and
  `IdleTimeout` 0.
- `BeforeServeFunc` runs after the listener is created and before `Serve`; an
  error closes the listener. `WriteTimeout = 0` is required for SSE.
- `Start` returns `Serve`'s error except `http.ErrServerClosed`; `HideBanner`
  and `HidePort` suppress the startup lines.
- `ListenerAddrFunc` reports the bound address for tests.

## Graceful shutdown

```go
func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, service); err != nil {
		slog.Error("server", "error", err)
		os.Exit(1)
	}
}
```

- With `GracefulTimeout >= 0`, `Start` blocks until `ctx` is canceled, then
  `Shutdown` waits up to the timeout.
- Zero means 10 s; a negative value disables the shutdown goroutine.
- `OnShutdownError` runs when shutdown exceeds the timeout; otherwise Echo logs
  it.
- Long requests run to the drain timeout; give the handler a deadline.

## TLS

```go
// Partial: e is the router; ctx and the certificate paths come from main.
cfg := echo.StartConfig{
	Address:   ":8443",
	TLSConfig: &tls.Config{MinVersion: tls.VersionTLS13},
}
err := cfg.StartTLS(ctx, e, "cert.pem", "key.pem")
```

- `StartTLS(ctx, h, certFile, keyFile)` takes a path string or `[]byte` for
  each; `CertFilesystem` resolves paths from an embedded filesystem.
- A nil `TLSConfig` becomes TLS 1.2 with h2; a supplied config is used as-is, so
  set `MinVersion` (1.2 floor, 1.3 if clients allow).
- It replaces `TLSConfig.Certificates`; a custom `Listener` is not wrapped, so
  use `tls.NewListener`.
- HSTS, secure cookies, and redirects depend on `c.Scheme`; a TLS proxy needs
  the decision below. Policy is
  `../security.md#transport-headers-and-limits`.

## Proxy address and scheme

```go
// Partial: proxyNet is the proxy or load-balancer CIDR.
e.IPExtractor = echo.ExtractIPFromXFFHeader(echo.TrustIPRange(proxyNet))
e.SchemeExtractor = echo.ExtractSchemeFromHeaders(echo.TrustIPRange(proxyNet))
```

- `RealIP` uses the direct peer (`RemoteAddr`) by default; `ExtractIPDirect`
  is explicit. Forwarded address headers are trusted only through
  `ExtractIPFromXFFHeader` or `ExtractIPFromRealIPHeader`, which trust loopback,
  link-local, and private peers by default.
- `Scheme` uses `X-Forwarded-Proto`, `X-Forwarded-Protocol`,
  `X-Forwarded-Ssl`, and `X-Url-Scheme` only from loopback, link-local, private,
  or unix-socket peers. `ExtractSchemeDirect` ignores them.
- A public proxy or CDN is outside those ranges: pass the parsed proxy CIDR
  (`*net.IPNet`) to `TrustIPRange` for both extractors. The edge must overwrite
  `X-Forwarded-For` and `X-Forwarded-Proto`; the latter wins.
- Never use `LegacyIPExtractor` or `LegacySchemeExtractor`; they trust forwarded
  headers from any peer.
- Address and scheme are separate: setting `IPExtractor` does not make the
  forwarded scheme trusted, and the reverse. Rate limits, auth logs, HSTS,
  redirects, and secure cookies must use the same decisions.

## Tests

`e.ServeHTTP` runs routing, middleware, binding, and the error handler without a
network:

```go
// Partial: newRouter and fakeService come from the rest of the suite.
func TestCreateOrderRejectsBadJSON(t *testing.T) {
	e := newRouter(fakeService{})
	req := httptest.NewRequest(http.MethodPost, "/api/v1/orders", strings.NewReader("{"))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	rec := httptest.NewRecorder()

	e.ServeHTTP(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}
```

- `echotest.ContextConfig{...}.ServeWithHandler(t, h)` tests one handler without
  a router: set `QueryValues`, `Headers`, `PathValues`, `RouteInfo`,
  `FormValues`, `MultipartForm`, or `JSONBody`; `ToContext` returns the context.
- `echotest` skips routing, group middleware, and the global chain, so use
  `ServeHTTP` for auth, CORS, and middleware order.
- To prove startup and shutdown, listen on `127.0.0.1:0`, read
  `ListenerAddrFunc`, cancel, and assert `Start` returns:

```go
// Partial: e is the router under test.
ctx, cancel := context.WithCancel(context.Background())
addr := make(chan string, 1)
done := make(chan error, 1)
cfg := echo.StartConfig{
	Address:          "127.0.0.1:0",
	ListenerAddrFunc: func(a net.Addr) { addr <- a.String() },
}
go func() { done <- cfg.Start(ctx, e) }()

resp, err := http.Get("http://" + <-addr + "/healthz")
if err != nil {
	t.Fatal(err)
}
_ = resp.Body.Close()
cancel()
if err := <-done; err != nil {
	t.Fatalf("start returned %v", err)
}
```

- Never `time.Sleep` after starting; wait on the address channel. Run with
  `-race`; general test design is `../testing.md#http-tests`.

## Bad to good

| Do not write | Write |
| --- | --- |
| `e.Start(":8080")` in a service | `StartConfig.Start(ctx, e)` with timeouts |
| `http.Server{Handler: e}` with no timeouts | Set all server timeouts in `BeforeServeFunc` |
| Ignore `Start`'s error | Return or log it once |
| `time.Sleep` after starting a test server | Wait on `ListenerAddrFunc`, then cancel |
| `TLSConfig: &tls.Config{}` | Set `MinVersion` to 1.2 or 1.3 |
| Trusting `X-Forwarded-*` from any peer | `TrustIPRange` with the proxy `*net.IPNet` |

## Verify

- [ ] The repository gate passes; `go test -race ./...` covers handler,
      middleware, and shutdown; `go vet ./...` is clean.
- [ ] Timeout defaults: 30 s read, 0 write, 10 s drain.

## Sources

- [Echo v5 graceful shutdown](https://echo.labstack.com/cookbook/graceful-shutdown/)
- [Echo v5 testing](https://echo.labstack.com/guide/testing/)
- [IP address and trusted proxies](https://echo.labstack.com/guide/ip-address/)
- [Echo repository, tag v5.4.7](https://github.com/labstack/echo/tree/v5.4.7)
