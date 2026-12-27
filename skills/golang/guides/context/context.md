# Context

## Read this when

Any function that accepts, passes, cancels, or times out a context.

**Version:** Go 1.27.x. `WithCancelCause` and `Cause` are Go 1.20+; `WithoutCancel` and `AfterFunc` are Go 1.21+.

## Hard rules

- `context.Context` is the first parameter, named `ctx`:
  `func (s *Service) User(ctx context.Context, id string) (*User, error)`.
- Do not store a context in a struct or a global. Pass it through the call chain; store the request's data, not the
  context. The only struct exception is a type whose method signature must match an existing interface.
- Never pass `nil`. Use `context.Background()` at the top of a call chain. `context.TODO()` is a temporary marker while
  you thread a context through code you have not fixed yet, not production code.
- In an HTTP handler use `r.Context()`, not a fresh `context.Background()`.
- Do not put a database handle, logger, or configuration in a context; dependencies come from constructors or
  parameters.
- Every derived context is canceled: `defer cancel()` on every path. `go vet`'s `lostcancel` check enforces this.

## Derivation and cancellation

```go
func (s *Service) Create(ctx context.Context, req CreateRequest) (*Order, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	return s.store.Create(ctx, req)
}
```

- `WithCancel` derives a child canceled when `cancel` is called or the parent is canceled, whichever happens first.
- `WithTimeout` is `WithDeadline(parent, time.Now().Add(timeout))`. `WithDeadline` never extends a parent deadline
  already earlier.
- Call `cancel` as soon as the operation completes, not only on the error path. A `CancelFunc` is idempotent and safe to
  call concurrently; later calls do nothing, and it does not wait for work to stop.
- `ctx.Err()` is `nil` until cancellation, then `context.Canceled` or `context.DeadlineExceeded`. Return it unchanged,
  or wrap it at a boundary (`../errors/errors.md`); do not construct those sentinels yourself.

## Causes

```go
ctx, cancel := context.WithCancelCause(parent)
defer cancel(nil)

cancel(ErrShutdown)
ctx.Err()          // context.Canceled
context.Cause(ctx) // ErrShutdown
```

- `WithCancelCause` returns a `CancelCauseFunc`: a non-nil cause is recorded, and `nil` records `context.Canceled`. The
  first cancellation wins.
- `WithTimeoutCause` and `WithDeadlineCause` record their cause when the deadline expires; their returned `CancelFunc`
  does not set the cause.
- `Cause` returns nil while the context is live, otherwise the recorded cause or the same value as `ctx.Err()`.
- Use a cause only to distinguish shutdown, supersession, or a domain reason; keep checking `ctx.Err()` for `Canceled`
  and `DeadlineExceeded`.

## Outliving the parent

- `WithoutCancel` keeps the parent's values but returns no deadline, no `Err`, a nil `Done`, and a nil `Cause`. Use it
  only for work that must finish after the caller returns, such as an audit write or flush, and give that work its own
  timeout.
- `AfterFunc` runs `f` in its own goroutine after cancellation, or immediately if already canceled. The returned `stop`
  reports whether it prevented `f` and does not wait for `f`; use it for cleanup instead of a goroutine blocking on
  `Done`.

```go
stop := context.AfterFunc(ctx, func() { conn.Close() })
defer stop()
```

## Values

```go
type requestIDKey struct{}

func WithRequestID(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, requestIDKey{}, id)
}

func RequestID(ctx context.Context) (string, bool) {
	id, ok := ctx.Value(requestIDKey{}).(string)
	return id, ok
}
```

- Use an unexported, comparable, typed key; never a string or built-in type.
- Keep the accessor beside the key, return the comma-ok form, and document the value's scope.
- Use values only for request-scoped data that crosses an API boundary: request ID, trace context, authenticated
  principal. Not optional parameters or dependencies.
- `Value` returns `any`; a missing key is `nil` and a wrong type fails the assertion. Never assume presence.
- Do not put secrets in a context; they leak into logs, traces, and errors.

## Propagation

- HTTP: `r.Context()` is canceled when the client disconnects or the handler returns. Pass it to every database, HTTP,
  and queue call.
- Database: use `QueryContext`, `ExecContext`, and `BeginTx` with the request context; otherwise a canceled request
  keeps a query and connection alive.
- `errgroup.WithContext` cancels siblings on the first error. Pass the derived context to each `g.Go` worker and return
  the first error.
- A background job inherits cancellation unless it must outlive the request. If it must, use `context.WithoutCancel`
  plus its own bounded timeout.
- Do not call `context.Background()` deep in a call chain; it severs cancellation silently.
- Contexts are immutable and safe to pass to multiple calls that share the same deadline, cancellation, credentials, and
  trace.

## Bad to good

```go
// Partial: s.load is another method.
// Bad: stores a context in a struct and uses it instead of the caller's chain.
type Store struct {
	ctx context.Context
	db  *sql.DB
}

func NewStore(ctx context.Context, db *sql.DB) *Store {
	return &Store{ctx: ctx, db: db}
}

func (s *Store) User(id string) (*User, error) {
	ctx, cancel := context.WithTimeout(s.ctx, time.Second)
	defer cancel()
	return s.load(ctx, id)
}
```

```go
// Partial: s.load is another method; User and imports are app-supplied.
// Good: first parameter, caller-owned chain, bounded child context.
type Store struct {
	db *sql.DB
}

func (s *Store) User(ctx context.Context, id string) (*User, error) {
	ctx, cancel := context.WithTimeout(ctx, time.Second)
	defer cancel()
	return s.load(ctx, id)
}

func (s *Store) load(ctx context.Context, id string) (*User, error) {
	var u User
	err := s.db.QueryRowContext(ctx, "SELECT id, name FROM users WHERE id = $1", id).Scan(&u.ID, &u.Name)
	if err != nil {
		return nil, fmt.Errorf("get user %q: %w", id, err)
	}
	return &u, nil
}
```

## Verify

```bash
go vet ./...        # lostcancel
go test -race ./...
```

- Test cancellation and the deadline with an expiring parent. Assert `errors.Is(err, context.Canceled)` or
  `context.DeadlineExceeded`, check `context.Cause`, and see `../errors/errors.md` for the matching rules.
- Assert the function returns instead of hanging after `Done` closes. A blocking fake store or a stalled `httptest`
  server is enough; use `testing/synctest` for time control in Go 1.27 (`../testing/testing.md`).

## Related references

- Read `../errors/errors.md` for wrapping cancellation and mapping errors at boundaries.
- Read `../concurrency/goroutines-and-channels.md` for goroutine lifetimes, cancellation, and waits.

## Sources

- [`context` package](https://pkg.go.dev/context)
- [Go Concurrency Patterns: Context](https://go.dev/blog/context)
- [Contexts and structs](https://go.dev/blog/context-and-structs)
- [Go 1.21 release notes](https://go.dev/doc/go1.21)
- [Go Code Review Comments: Contexts](https://go.dev/wiki/CodeReviewComments#contexts)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
