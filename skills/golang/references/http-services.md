# HTTP Services

## Read this when

Building or reviewing a `net/http` service: routing, handlers, middleware,
request limits, shutdown, or handler tests. Framework and package selection is
in `ecosystem-packages.md`; a framework's own reference owns its APIs. Outbound
clients are in `http-operations.md`.

**Version:** Go 1.27.x only.

## Hard rules

- Use `http.NewServeMux()`, never `http.DefaultServeMux`, so tests and multiple
  servers do not share routes.
- Never call `http.ListenAndServe` in production. Build an `http.Server` with
  timeouts and header caps, then `Serve` a listener.
- Bound every request body with `http.MaxBytesReader` before decoding.
- Decode into a concrete request type, validate, then call the service; never
  `map[string]any`.
- Return one stable JSON error shape. Log internal detail; never return it.
- A canceled request is not a 500: map `context.Canceled` to 499 and a deadline
  to 504 before the generic 500, matching `errors.md`.
- Shut down from a signal-aware context with `Shutdown` and a bounded timeout.
- TLS, certificate verification, and header policy belong to `security.md`.

## Routing

`net/http.ServeMux` patterns carry the method and path.

```go
mux := http.NewServeMux()
mux.HandleFunc("POST /orders", createOrder)
mux.HandleFunc("GET /orders/{id}", getOrder)
mux.HandleFunc("GET /files/{path...}", serveFile)
mux.HandleFunc("GET /healthz", health)
```

- A method in the pattern restricts the handler: `"POST /orders"`.
- `{id}` matches one path segment; read it with `r.PathValue("id")`.
- `{path...}` matches the rest of the path and must be last.
- `{$}` matches the end of the URL, so `/exact/{$}` matches `/exact/` and
  `/{$}` matches only `/`.
- Registering `"GET"` also registers `"HEAD"`.
- The more specific pattern wins; registration order does not matter.
- Conflicting patterns panic at registration time; test the mux at startup.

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
	MaxHeaderValueCount: maxHeaderValues, // Go 1.27
	BaseContext: func(net.Listener) context.Context {
		return appCtx // process lifetime, not canceled before Shutdown completes
	},
}
```

- `ReadHeaderTimeout` protects against slow-header attacks.
- `ReadTimeout` and `WriteTimeout` bound the whole request.
- `IdleTimeout` bounds keep-alive connections.
- `MaxHeaderBytes` and `MaxHeaderValueCount` are the header caps; choose their
  values with `security.md`.
- TLS defaults, certificate verification, and header policy are owned by
  `security.md`; pass a configured TLS listener to `Serve`.
- Do not use `http.ListenAndServe` in production; it has no timeouts.

Graceful shutdown:

```go
ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
defer stop()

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
}
```

## Middleware

A middleware is `func(http.Handler) http.Handler`.

```go
import (
	"context"
	"net/http"
	"regexp"
	"uuid"
)

type requestIDKey struct{}

var requestIDPattern = regexp.MustCompile(`^[A-Za-z0-9._-]{1,128}$`)

func withRequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := r.Header.Get("X-Request-ID")
		if !requestIDPattern.MatchString(id) {
			id = uuid.New().String()
		}
		ctx := context.WithValue(r.Context(), requestIDKey{}, id)
		w.Header().Set("X-Request-ID", id)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}
```

- Keep middleware small and composable.
- Order matters: recovery outermost, then request ID, logging, auth, body
  limit, handler.
- Do not log a request body or an authorization header; secret handling and
  redaction are in `security.md`.
- Use `slog` with the request context.

## Requests and responses

```go
// 499: not in net/http; the client went away.
const statusClientClosedRequest = 499

func createOrder(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)

	var req CreateOrderRequest
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	order, err := service.Create(r.Context(), req)
	if err != nil {
		switch {
		case errors.Is(err, context.Canceled):
			writeError(w, statusClientClosedRequest, "request canceled")
		case errors.Is(err, context.DeadlineExceeded):
			writeError(w, http.StatusGatewayTimeout, "request timed out")
		default:
			writeError(w, http.StatusInternalServerError, "internal error")
		}
		return
	}
	writeJSON(w, http.StatusCreated, order)
}
```

- Bound the body with `http.MaxBytesReader`; input-limit policy is in
  `security.md`.
- Check cancellation and deadline before the generic 500; the caller's context,
  not the server, owns both conditions. The mapping is the same one in
  `errors.md`; Echo services belong to the `golang-echo` skill.
- Decode into a concrete request type, not `map[string]any`.
- Reject trailing JSON if the API requires one object: call `dec.Decode(&struct{}{})`
  and require `io.EOF`.
- Validate before calling the service.
- Return a stable JSON error shape; do not expose internal error text.
- Set `Content-Type` before writing the body.
- Close the request body in a client; the server closes it for you.

## Testing

- `httptest.NewServer` for a real listener.
- `httptest.NewTestServer(t, handler)` (1.27) inside `synctest` for a fake
  network.
- `httptest.NewRecorder` for a handler unit test.
- Table-test status codes, error bodies, and the happy path.
- Test a missing body, an oversized body, invalid JSON, and a canceled request;
  assert 499 and 504, not 500.

## Bad to good

| Do not write | Write |
| --- | --- |
| `http.ListenAndServe(":8080", mux)` | `http.Server` with timeouts, `Serve(ln)`, `Shutdown(ctx)` |
| `http.HandleFunc` on the default mux | `http.NewServeMux()` registered explicitly |
| Decoding into `map[string]any` | A concrete DTO with `DisallowUnknownFields` |
| `http.Error(w, err.Error(), 500)` | A stable error body; log the cause |
| Decoding `r.Body` with no limit | `http.MaxBytesReader` before decoding |

## Verify

```bash
go vet ./...
go test ./...
go test -race ./...
```

Run a smoke request against the built binary. A unit test does not prove the
server starts, binds, or shuts down.

## Sources

- [`net/http`](https://pkg.go.dev/net/http)
- [`net/http/httptest`](https://pkg.go.dev/net/http/httptest)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
