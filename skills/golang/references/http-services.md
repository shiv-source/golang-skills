# HTTP Services

## Read this when

Building or reviewing a `net/http` service: routing, handlers, middleware,
request limits, shutdown, cross-origin protection, or handler tests. Framework
and package selection is in `ecosystem-packages.md`; a framework's own reference
owns its APIs. Outbound clients are in `http-operations.md`.

**Version:** Go 1.27.x. `http.CrossOriginProtection` is Go 1.25+;
`http.Server.MaxHeaderValueCount`, HTTP/2 priority handling, and
`httptest.NewTestServer` are Go 1.27.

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
- TLS, certificate verification, PQC, and header policy belong to `security.md`.

## Routing

`net/http.ServeMux` patterns carry the method and path.

```go
mux := http.NewServeMux()
mux.HandleFunc("POST /orders", createOrder)
mux.HandleFunc("GET /orders/{id}", getOrder)
mux.HandleFunc("GET /files/{path...}", serveFile)
mux.HandleFunc("GET /healthz", health)
```

- A method in the pattern restricts the handler: `"POST /orders"`. `{id}`
  matches one segment; read with `r.PathValue("id")`. `{path...}` matches the
  rest and must be last. `{$}` matches the end: `/exact/{$}` matches `/exact/`,
  `/{$}` matches only `/`.
- Registering `"GET"` also registers `"HEAD"`. More specific pattern wins;
  registration order does not matter. Conflicts panic at registration time;
  test the mux at startup.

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
		return appCtx // process lifetime, not canceled before Shutdown completes
	},
}
```

- `ReadHeaderTimeout` protects against slow headers; `ReadTimeout`/`WriteTimeout`
  bound the whole request; `IdleTimeout` bounds keep-alive.
- `MaxHeaderBytes` (default 1 MiB) and `MaxHeaderValueCount` (1.27, default 500)
  cap headers; choose with `security.md`.
- HTTP/2 honors RFC 9218 client priority by default; set `DisableClientPriority`
  only for a measured old round-robin requirement.
- For streaming, flushing, hijacking, or response deadlines, use
  `http.NewResponseController(w)`; check its error instead of asserting optional
  interfaces. Never use `http.ListenAndServe` in production (no timeouts).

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

## Cross-origin protection

`http.CrossOriginProtection` rejects unsafe cross-origin browser requests using
Fetch metadata and Origin/Host comparison. It is not a CSRF-token replacement
for non-browser clients or state-changing GETs; keep safe-method semantics.

```go
protection := http.NewCrossOriginProtection()
if err := protection.AddTrustedOrigin("https://app.example.com"); err != nil {
	return err
}
handler = protection.Handler(handler)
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
- Order matters: recovery outermost, then request ID, logging, cross-origin
  protection/auth, body limit, handler.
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

- Bound the body with `http.MaxBytesReader` (`security.md`); decode into a
  concrete DTO, not `map[string]any`. Reject trailing JSON when one object is
  required: `dec.Decode(&struct{}{})` must return `io.EOF`.
- Validate before calling the service; return a stable JSON error shape; set
  `Content-Type` before writing. Use `http.NewResponseController(w).Flush()` for
  streaming and check its error instead of asserting `http.Flusher`. The server
  closes the request body; clients close response bodies.

## Testing

- `httptest.NewTestServer(t, handler)` (1.27) creates an in-memory network for
  `synctest`; `server.Client().Get("http://example.com/")` works.
  `httptest.NewServer` is for a real listener; `NewRecorder` for unit tests.
- Table-test statuses, error bodies, and happy path; test missing/oversized
  body, invalid JSON, canceled request (assert 499/504).

## Bad to good

```go
// Bad: default mux, no timeouts, no body limit, and leaked error text.
func main() {
	http.HandleFunc("/orders", func(w http.ResponseWriter, r *http.Request) {
		var req CreateOrderRequest
		_ = json.NewDecoder(r.Body).Decode(&req)
		if err := service.Create(r.Context(), req); err != nil {
			http.Error(w, err.Error(), 500)
		}
	})
	http.ListenAndServe(":8080", nil)
}
```

```go
// Good: explicit mux, configured server, bounded body, stable errors, shutdown.
func newServer(addr string, handler http.Handler) *http.Server {
	return &http.Server{
		Addr:                addr,
		Handler:             handler,
		ReadHeaderTimeout:   5 * time.Second,
		ReadTimeout:         10 * time.Second,
		WriteTimeout:        10 * time.Second,
		IdleTimeout:         60 * time.Second,
		MaxHeaderBytes:      1 << 20,
		MaxHeaderValueCount: 100,
	}
}

func createOrder(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	var req CreateOrderRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request")
		return
	}
	if _, err := service.Create(r.Context(), req); err != nil {
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	writeJSON(w, http.StatusCreated, req)
}
```

## Verify

```bash
go vet ./...
go test ./...
go test -race ./...
```

Run a smoke request against the built binary. A unit test does not prove the
server starts, binds, or shuts down.

## Related references

- Read `errors.md` for wrapping errors and mapping cancellation/timeouts.
- Read `security.md` for TLS, PQC, headers, and cross-origin policy.

## Sources

- [`net/http`](https://pkg.go.dev/net/http)
- [`net/http/httptest`](https://pkg.go.dev/net/http/httptest)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.25 release notes: `CrossOriginProtection`](https://go.dev/doc/go1.25)
- [Go 1.27 release notes: `httptest.NewTestServer`](https://go.dev/doc/go1.27)
