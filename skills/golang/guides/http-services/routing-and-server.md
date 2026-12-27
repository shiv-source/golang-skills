# HTTP Services: Routing and Server

## Read this when

Designing `net/http.ServeMux` routes, configuring an `http.Server` with timeouts/header caps, or implementing graceful
shutdown.

**Version:** Go 1.27.x. `http.Server.MaxHeaderValueCount` and HTTP/2 client priority handling are Go 1.27;
`http.CrossOriginProtection` is Go 1.25+.

## Hard rules

- Use `http.NewServeMux()`, never `http.DefaultServeMux`, so routes stay isolated per server/test.
- Never use `http.ListenAndServe`; build an `http.Server` with explicit timeouts and header caps, then `Serve` a
  listener you own.
- Register method/path patterns explicitly. Conflicts panic at registration; test the mux at startup. `GET` also
  registers `HEAD`.
- For streaming, flushing, hijacking, or response deadlines, use `http.NewResponseController(w)` and check its error;
  never type-assert optional interfaces.
- TLS/PQC and header policy belong to `../security/security.md`.

## Routing

`ServeMux` patterns carry the method and path.

```go
mux := http.NewServeMux()
mux.HandleFunc("POST /orders", createOrder)
mux.HandleFunc("GET /orders/{id}", getOrder)
mux.HandleFunc("GET /files/{path...}", serveFile)
mux.HandleFunc("GET /healthz", health)
```

- The method restricts the handler; `{id}` matches one segment via `r.PathValue("id")`; `{path...}` matches the rest and
  must be last; `{$}` matches the end (`/exact/{$}` matches `/exact/`, `/{$}` only `/`).
- More specific patterns win regardless of registration order; conflicts panic at registration. Host-qualified patterns
  (`GET example.com/healthz`) restrict by host when multiple hosts share one mux.
- Keep patterns resource-oriented; do not encode state-changing actions in GET query strings. Mount file serving behind
  explicit path/ACL checks.

## Server

Every production server sets timeouts and limits.

```go
const maxHeaderValues = 100 // a named, reviewed cap

srv := &http.Server{
	Addr:                addr,
	Handler:             mux,
	ReadHeaderTimeout:   5 * time.Second,
	ReadTimeout:         10 * time.Second,
	WriteTimeout:        10 * time.Second,
	IdleTimeout:         60 * time.Second,
	MaxHeaderBytes:      1 << 20,
	MaxHeaderValueCount: maxHeaderValues, // Go 1.27; zero -> default 500
	BaseContext: func(net.Listener) context.Context {
		return appCtx // process lifetime; Shutdown does not cancel it or request contexts
	},
}
```

| Field                                    | Purpose                                                               |
| ---------------------------------------- | --------------------------------------------------------------------- |
| `ReadHeaderTimeout`                      | Stops slow-header clients.                                            |
| `ReadTimeout` / `WriteTimeout`           | Bound non-streaming request/response work.                            |
| `IdleTimeout`                            | Bounds keep-alive idle connections.                                   |
| `MaxHeaderBytes` / `MaxHeaderValueCount` | Cap header bytes/count (defaults 1 MiB; 1.27 count default 500).      |
| `BaseContext`                            | Process-lifetime context; do not cancel it before shutdown completes. |

- HTTP/2 honors RFC 9218 client priority by default; set `DisableClientPriority` only for a measured old round-robin
  requirement.
- The server closes the request body; clients close response bodies. For streaming handlers, remember
  `ReadTimeout`/`WriteTimeout` can kill long-lived responses; use per-connection deadlines or `ResponseController`.

## Graceful shutdown

```go
ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
defer stop()

drain := make(chan struct{})
srv.RegisterOnShutdown(func() { close(drain) }) // handlers select on <-drain or r.Context().Done()

ln, err := net.Listen("tcp", addr)
if err != nil {
	return fmt.Errorf("listen: %w", err)
}
go func() {
	if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
		slog.Error("serve", "err", err)
	}
}()

<-ctx.Done()
shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
defer cancel()
if err := srv.Shutdown(shutdownCtx); err != nil {
	slog.Error("shutdown", "err", err)
	_ = srv.Close() // force-close active connections; hijacked connections need separate tracking
}
```

- `Shutdown` closes listeners and idle connections and waits for active handlers until the deadline; it does not cancel
  active request contexts or wait for/close hijacked connections. Signal streams through an application-owned drain
  channel (`RegisterOnShutdown`), and call `Close()` after the bound expires or if a handler will not stop.
- Handle `http.ErrServerClosed` as normal shutdown; report other serve errors.
- Do not exit from a library handler; return errors to `main` and let the process-level signal loop own shutdown.

## Checklist

- [ ] `ServeMux` explicit, method/path patterns registered, conflicts tested.
- [ ] Server has read/header/write/idle timeouts and header caps.
- [ ] `BaseContext` lives for the process lifetime; shutdown is signal-driven, drains streams via an app-owned signal,
      and is bounded (then `Close()`).
- [ ] HTTP/2 priority left default unless a measured reason exists.
- [ ] Streaming uses `ResponseController` with checked errors.

## Verify

```bash
go vet ./...
go test -race ./...
```

Run a smoke request against the built binary. A unit test does not prove the server starts, binds, or shuts down.

## Related references

- Read `http-services.md` for the hub to request/middleware/testing leaves.
- Read `../streaming-and-realtime/streaming-http.md` for long-lived streaming deadlines, flushing, and shutdown.

## Sources

- [`net/http`](https://pkg.go.dev/net/http)
- [`net/http.ServeMux`](https://pkg.go.dev/net/http#ServeMux)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.22 routing enhancements](https://go.dev/blog/routing-enhancements)
