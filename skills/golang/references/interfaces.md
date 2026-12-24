# Interfaces

## Read this when

Declaring, implementing, or reviewing interfaces, method sets, embedding, type
assertions, type switches, consumer seams, or interface/generic constraints.

**Version:** Go 1.27.x. Interface methods cannot declare type parameters, and
generic methods cannot implement interface methods.

## Hard rules

- Define an interface in the consuming package, with only the methods that
  consumer calls; accept interfaces and return concrete types.
- Keep interfaces small and justify each one with a real seam or second
  implementation. Do not define a producer-side interface for mocking.
- A pointer receiver's methods belong only to `*T`; value receiver methods are
  available on both `T` and `*T`. Do not mix receiver kinds without a reason.
- Check satisfaction at compile time with `var _ Interface = (*T)(nil)`; use
  `T{}` only when `T` is a struct/composite value.
- Use comma-ok assertions on input you did not construct; a bare assertion
  panics. Use `errors.AsType[T]` for typed errors.
- Embed only when the whole method set is the API you want to expose; otherwise
  use a named field. Keep embedding shallow.
- Prefer concrete types and small interfaces over generics; use a type
  parameter only when the algorithm is genuinely shared and the constraint is
  meaningful.

## Consumer-side interfaces

The consumer declares what it needs, so the implementation stays replaceable
without the consumer importing the implementation package.

```go
type userLoader interface {
	User(ctx context.Context, id string) (*User, error)
}

type Service struct {
	users userLoader
	log   *slog.Logger
}

func NewService(users userLoader, log *slog.Logger) *Service {
	return &Service{users: users, log: log}
}
```

- Keep the interface unexported unless another package must implement or name it.
- A producer-side `UserService` with four methods assumes every caller needs all
  four. Add a method only when a caller needs it.
- Small interfaces compose: `io.ReadCloser` is `io.Reader` plus `io.Closer`.
- Two implementations that differ only in data do not justify an interface. Do
  not add an interface for a single implementation without a real seam.

## Method sets and receivers

```go
type Store struct {
	db *sql.DB
}

func (s *Store) User(ctx context.Context, id string) (*User, error) {
	var u User
	err := s.db.QueryRowContext(ctx,
		"SELECT id, name FROM users WHERE id = $1", id).Scan(&u.ID, &u.Name)
	if err != nil {
		return nil, fmt.Errorf("load user %q: %w", id, err)
	}
	return &u, nil
}

var _ userLoader = (*Store)(nil)
```

- If a method mutates state, contains a `sync.Mutex`, or the value is large,
  use a pointer receiver. Use a value receiver for small immutable values.
- A value of type `T` cannot satisfy an interface requiring a pointer-receiver
  method; pass `*T`. A `*T` can use value-receiver methods.
- Do not mix pointer and value receivers for one type without a reason; when in
  doubt, use a pointer receiver.
- A nil interface is not a typed nil pointer: `var err error = (*MyError)(nil)`
  is non-nil as an interface. Guard the extracted concrete pointer before reading fields.
- Method expressions (`(*T).Method`) can convert a method to a function; a
  generic method cannot implement an interface method.

## Embedding and composition

- Embed an interface to compose its method set (`io.ReadCloser`); do not copy
  method lists.
- Embed a struct only to promote its whole method set. Embedding `*slog.Logger`
  or a database client leaks unrelated methods; use a named field and call what
  you need.
- Keep embedding shallow; `outer.Inner.Inner` is a design smell. Prefer a named
  field when the outer type does not want the full API.

## Type assertions and switches

```go
s, ok := v.(string)
if !ok {
	return fmt.Errorf("want string, got %T", v)
}

switch x := v.(type) {
case string:
	use(x)
case []byte:
	use(string(x))
default:
	return fmt.Errorf("unsupported type %T", v)
}
```

- Use comma-ok for one type; use a type switch for several cases.
- Use `errors.AsType[T]` for typed errors; use `errors.As` only for a target
  interface that does not implement `error`.
- `any` is an alias for `interface{}`. Accept it at serialization, plugin, or
  generic boundaries, then convert to a concrete type immediately. Do not build
  an internal model from `map[string]any`.
- A type assertion returns the zero value on failure with `ok == false`; never
  dereference or call methods on it without checking `ok`.

## Interfaces and generics

```go
type Number interface {
	~int | ~int64 | ~float64
}

func Sum[T Number](values []T) (total T) {
	for _, v := range values {
		total += v
	}
	return total
}
```

- Use an interface constraint when the algorithm only needs a method set or
  type set; use `comparable` when `==`/`!=` is required.
- Prefer a concrete type or a small interface when it is clearer; do not use
  generics to avoid writing two short functions.
- Go 1.27 generic methods are for type-scoped generic operations on concrete
  types. An interface method cannot declare type parameters, and a generic
  method cannot implement an interface method.

## Testing seams

- Define the interface at the consumer; keep it to the method the test needs.
- A small hand-written fake in `_test.go` is usually clearer than a generated
  mock (`testing.md`, `dependency-injection.md`).
- Assert on behavior and public API; assert call order/count only when the
  interaction is the behavior under test.

## Anti-patterns

- Producer-side interface per concrete type or for a single implementation.
- Broad god interfaces with unused methods; split into consumer-owned pieces.
- Interface only to enable a mocking framework; use a real value or small fake.
- `any` or empty interfaces in internal domain models; use typed values.
- Embedding a concrete dependency to avoid naming a field.

## Bad to good

```go
// Partial: User and slog are package types.
// Bad: producer-side interface, leaked embedding, bare assertion.
type UserService interface {
	User(ctx context.Context, id string) (*User, error)
	DeleteUser(ctx context.Context, id string) error
}

type Server struct {
	*slog.Logger
	svc UserService
}

func (s *Server) load(v any) *User {
	return v.(*User)
}
```

```go
// Partial: User is a package type.
// Good: consumer-owned interface, named field, checked assertion.
type User struct{ ID string }

type userLoader interface {
	User(ctx context.Context, id string) (*User, error)
}

type Server struct {
	log   *slog.Logger
	users userLoader
}

func (s *Server) load(v any) (*User, error) {
	u, ok := v.(*User)
	if !ok {
		return nil, fmt.Errorf("want *User, got %T", v)
	}
	return u, nil
}
```

## Checklist

- [ ] Every interface is consumer-side, small, and justified by a real seam or
      second implementation.
- [ ] Constructors accept interfaces and return concrete types; no producer
      interface or mock-only interface.
- [ ] Method sets and receivers are consistent; compile-time satisfaction
      checks exist where useful.
- [ ] Embedding promotes only the intended API; named fields replace broad
      embedding.
- [ ] Assertions use comma-ok/type switches; `errors.AsType` handles typed
      errors; `any` is converted at the boundary.
- [ ] Generic constraints are minimal; no generic method is expected to
      implement an interface method.
- [ ] `go vet ./...` and `go test -race ./...` pass.

## Related references

- Read `language-and-idioms.md` for pointers, receivers, values, and generics.
- Read `design-patterns.md` for composition, options, middleware, and pools.

## Sources

- [Go language specification: interface types](https://go.dev/ref/spec#Interface_types)
- [Go language specification: method sets](https://go.dev/ref/spec#Method_sets)
- [Effective Go: Interfaces](https://go.dev/doc/effective_go#interfaces)
- [Go Code Review Comments: Interfaces](https://go.dev/wiki/CodeReviewComments#interfaces)
- [Generic Methods](https://go.dev/blog/generic-methods)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
