# Errors

## Read this when

Any function that returns, wraps, inspects, or maps an error.

**Version:** Go 1.27.x. `errors.AsType` is Go 1.26+; the `%w` pointer vet check is Go 1.27.

## Hard rules

- Wrap with `%w` when the caller must inspect the cause; use `%v` only when the cause is deliberately opaque. Either
  way, add context: `fmt.Errorf("load user %q: %w", id, err)`.
- Wrapping is an API commitment: a `%w` chain promises callers that `errors.Is`/`errors.AsType` can reach the wrapped
  value. Do not wrap a vendor error when that promise is not one you can keep.
- Do not double-wrap the same error; use `errors.Join` for independent errors.
- Error strings are lowercase, have no trailing punctuation, and name the operation.
- Never put a stack trace, request body, password, token, or connection string in an error.
- Return the zero value with the error, never a half-built value.
- Define a sentinel with `errors.New` for one condition and export it only when callers must branch on it.
- Do not compare errors with `==` unless both sides are the same unwrapped sentinel. Use `errors.Is`. Do not match on
  error text; it is not an API.

## The `%w` pointer rule (Go 1.27)

The Go 1.27 release notes state:

> The `printf` analyzer now reports calls such as `fmt.Errorf("...: %w", p)` in which the `%w` operand `p` has type
> `*E`, where the type `E` itself implements `error`. Wrapping a pointer in this way is usually a latent bug since it
> causes spurious failures of operations that test for a particular error type, such as a type assertion or call to
> `errors.Is`.

Do not _merely_ delete the `&`. If `E` holds a map, slice, or function, `E` is not comparable; `errors.Is` checks
comparability on the target, so it skips `==` and silently returns false. Pick one canonical form.

**Fix 1: make `*E` the error.** Move `Error` to the pointer receiver. Only `*E` implements `error`, so `%w` with `*E` is
correct and vet is quiet.

```go
type NotFoundError struct{ ID string }

func (e *NotFoundError) Error() string { return "user not found: " + e.ID }

var _ error = (*NotFoundError)(nil)
```

**Fix 2: make `E` the error.** Keep `Error` on the value and wrap the value. If `E` is not comparable, add
`Is(error) bool`; without it, `errors.Is` cannot match a sentinel.

```go
type MissingError struct {
	ID     string
	Fields map[string]string // makes the value non-comparable
}

func (e MissingError) Error() string { return "user not found: " + e.ID }

func (e MissingError) Is(target error) bool {
	t, ok := target.(MissingError)
	return ok && t.ID == e.ID
}
```

`errors.Join` is for independent errors; it does not make `E` and `*E` interchangeable, so do not use it to silence this
check.

### Inspection

```go
if errors.Is(err, ErrNotFound) {
	return "", false // handle sentinel
}

if nf, ok := errors.AsType[*NotFoundError](err); ok {
	return nf.ID, true
}

var c interface{ Timeout() bool }
if errors.As(err, &c) && c.Timeout() {
	return "", true // handle timeout
}
```

- `errors.Is` walks the tree and reports whether any error matches. The target must be comparable; a match is `==` or an
  `Is(error) bool` method.
- `errors.AsType[E]` returns the first error in the tree assignable to `E`; `E` must satisfy `error`. This is the
  default typed extraction.
- Use `errors.As` when the target must be an interface that does not implement `error`, as above. It panics unless the
  target is a non-nil pointer to an error type or to an interface.
- `errors.Join` combines independent errors, discards nil, and returns an error with `Unwrap() []error`. `Is` and
  `AsType` traverse it.
- `Unwrap(err)` only calls `Unwrap() error`; it does not unwrap a `Join`, which has `Unwrap() []error`. Tree traversal
  reaches joined children.

### Custom errors

- Use a sentinel for one condition and a struct for structured details.
- Put `Error()` on the pointer receiver and use `*E` everywhere, or keep `Error()` on the value and use `E` everywhere.
  Never mix `E` and `*E` in one API.
- Implement `Unwrap() error` only when the error wraps one error, and `Unwrap() []error` when it wraps several. Add `Is`
  or `As` only for a documented equivalence, and keep it shallow.
- Export the error type or sentinel only when callers must inspect it.
- Never put secrets or unbounded request data in an error string.

### Panic and recover

- Panic only for a programmer error or broken invariant: a nil receiver where nil is invalid, an impossible state, a
  failed `Must` in initialization.
- Never panic for a missing record, invalid input, a network failure, or a timeout.
- Recover at a goroutine boundary. Log the value with `debug.Stack()`, then return an error or shut the unit down; do
  not continue as if nothing happened.
- Since Go 1.21, `panic(nil)` is a `*runtime.PanicNilError` and `recover()` returns non-nil. Do not use
  `recover() == nil` to detect a nil panic.

### Boundary mapping

- Map a sentinel or typed error to an HTTP or gRPC status at the boundary; do not let a database or vendor error choose
  the status.
- A canceled request is not a `500`. `context.Canceled` usually means the client went away (499 HTTP convention); a
  deadline is usually `504`. See `../context/context.md` for the cancellation chain.
- Log once at the boundary with structured fields; do not log secrets.

## Bad to good

```go
// Partial: Service/store/User/NotFoundError/log are app-supplied.
// Bad: loses the cause, leaks internal detail, and checks only the top-level error.
func (s *Service) Load(ctx context.Context, id string) (*User, error) {
	u, err := s.store.User(ctx, id)
	if err != nil {
		return nil, errors.New("failed: " + err.Error())
	}
	return u, nil
}

func handle(err error) {
	// A wrapped *NotFoundError fails this direct type assertion.
	if e, ok := err.(*NotFoundError); ok {
		log.Printf("not found: %v", e)
	}
}
```

```go
// Partial: Service/store/User/NotFoundError/log are app-supplied.
// Good: wraps the cause with operation context and inspects with AsType.
func (s *Service) Load(ctx context.Context, id string) (*User, error) {
	u, err := s.store.User(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("load user %q: %w", id, err)
	}
	return u, nil
}

func handle(err error) {
	if nf, ok := errors.AsType[*NotFoundError](err); ok {
		log.Printf("not found: id=%s", nf.ID)
	}
}
```

## Checklist

- [ ] Every wrap adds operation context and uses `%w` once.
- [ ] No `%w` operand is `*E` where `E` implements `error`.
- [ ] Sentinels use `errors.Is`; typed errors use `errors.AsType`.
- [ ] `go vet ./...` is clean, including the Go 1.27 `printf` check.
- [ ] The boundary maps errors, not raw driver messages, and distinguishes cancellation from timeout.

## Related references

- Read `../modern-go/modern-go.md` for the modernization router, version gates, and Go 1.27 error changes.
- Read `../context/context.md` for cancellation, deadlines, and cause propagation.

## Sources

- [`errors` package](https://pkg.go.dev/errors)
- [Go 1.27 release notes: Vet](https://go.dev/doc/go1.27#vet)
- [Working with Errors in Go 1.13](https://go.dev/blog/go1.13-errors)
- [Go 1.26 release notes: `errors.AsType`](https://go.dev/doc/go1.26)
- [Go 1.21 release notes: `panic(nil)`](https://go.dev/doc/go1.21)
- [Go Code Review Comments: Handle Errors](https://go.dev/wiki/CodeReviewComments#handle-errors)
