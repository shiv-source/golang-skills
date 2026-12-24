# Design Patterns

## Read this when

Choosing how to structure a type, seam, or extension point: adding options,
middleware, a strategy, or a worker pool, or reviewing an abstraction that may
be speculative.

**Version:** Go 1.27.x only.

## Hard rules

- Define an interface in the consuming package, with only the methods that
  consumer calls; justify it with a second implementation or a real test seam.
  No preemptive abstraction.
- Compose with named fields and small interfaces. Embed only when the whole
  method set is the API you want to expose.
- Functional options are for genuinely optional, cross-cutting settings;
  required settings belong in a configuration struct.
- Middleware and decorators call the next layer once, preserve the context, and
  return the error unchanged.
- A strategy is a function value, or a one-method interface when it needs an
  exported name. A worker pool is bounded, cancels, and waits.
- Constructor validation, naming, and dependency direction are in
  `style-and-design.md`; wiring is in `dependency-injection.md`; concurrency
  mechanics are in `concurrency.md`.

## Interfaces

The consumer declares what it needs, so the implementation stays replaceable
without the consumer importing its package.

```go
type userStore interface {
	User(ctx context.Context, id string) (*User, error)
}

type Service struct {
	store userStore
}

func NewService(store userStore) *Service {
	return &Service{store: store}
}
```

- Keep it unexported unless another package must implement or name it.
- A producer-side `UserService` with four methods assumes every caller needs all
  four. Add a method when a caller needs it.
- Small interfaces compose: `io.ReadCloser` is `io.Reader` plus `io.Closer`.
  Do not define an interface only for a mock; a hand-written fake is smaller
  (`dependency-injection.md#test-fakes`).
- Two implementations that differ only in data do not prove an interface is
  needed. Do not add an interface for a single implementation without a real
  seam or second implementation.

## Composition

Prefer holding a dependency to inheriting it.

```go
type Server struct {
	logger *slog.Logger // named field: one method is used
	store  userStore
}
```

- Name the field unless the embedded type's whole method set is the API. An
  embedded `*slog.Logger` leaks the whole logger API; a field uses one method.
  Do not embed a concrete client or database handle to promote its methods.
- Compose a large interface from small ones; do not copy their method lists.
  Embedding mechanics are in `language-and-idioms.md#embedding`.

## Functional options

Use functional options when most settings have a good default and the call site
reads better with only the changes named.

```go
type Client struct {
	addr    string
	timeout time.Duration
}

type Option func(*Client)

func WithTimeout(d time.Duration) Option {
	return func(c *Client) { c.timeout = d }
}

func NewClient(addr string, opts ...Option) (*Client, error) {
	c := &Client{addr: addr, timeout: 5 * time.Second}
	for _, opt := range opts {
		opt(c)
	}
	if c.addr == "" {
		return nil, errors.New("addr is required")
	}
	return c, nil
}
```

- An option sets a field; it does not perform I/O, start a goroutine, or return
  an error. Validate once after all options are applied.
- Required values are parameters or configuration-struct fields, never options
  that fail when omitted. Five options at every call site mean a config struct.

## Middleware and decorators

A middleware wraps a handler; a decorator is the same shape around any function
or interface.

```go
// Partial: Request and Response are the program's own types.
type Handler func(context.Context, Request) (Response, error)

func withLogging(log *slog.Logger, next Handler) Handler {
	return func(ctx context.Context, req Request) (Response, error) {
		start := time.Now()
		resp, err := next(ctx, req)
		log.Info("call", "path", req.Path, "dur", time.Since(start))
		return resp, err
	}
}
```

- One layer does one thing: authentication, logging, recovery, or limits.
- Call `next` once and return. Do not swallow an error or write a second
  response body.
- Derive the context and pass it down; never use `context.Background()` in the
  middle of a request.
- HTTP registration, order, and request IDs are in `http-services.md#middleware`.
  A non-HTTP decorator keeps the wrapped signature.

## Strategy

A strategy is a choice of behavior. Model it as a function unless the behavior
is stateful or part of an exported API.

```go
type Discount func(amount int64) int64

func NoDiscount(amount int64) int64 { return amount }

type Checkout struct{ discount Discount }

func NewCheckout(d Discount) *Checkout {
	if d == nil {
		d = NoDiscount
	}
	return &Checkout{discount: d}
}
```

- A function value is the default: one line, testable, no package to name.
- Use a one-method interface only when the strategy must be exported or carries
  a documented contract.
- Resolve the choice once in the constructor or composition root; do not
  type-switch over an enum at every call site. A configured strategy is a
  constructor returning a function; a request-scoped value is a parameter.

## Worker pools

A bounded pool controls concurrency and resource use.

```go
type Job interface {
	Do(ctx context.Context) error
}

func Process(ctx context.Context, jobs <-chan Job, limit int) error {
	if limit < 1 {
		return errors.New("limit must be positive")
	}
	g, ctx := errgroup.WithContext(ctx)
	g.SetLimit(limit)
	for {
		if err := ctx.Err(); err != nil {
			if waitErr := g.Wait(); waitErr != nil {
				return waitErr
			}
			return err
		}
		select {
		case <-ctx.Done():
			if err := g.Wait(); err != nil {
				return err
			}
			return ctx.Err()
		case job, ok := <-jobs:
			if !ok {
				return g.Wait()
			}
			g.Go(func() error { return job.Do(ctx) })
		}
	}
}
```

- Bound the pool by a configured limit, not input length. `Go` blocks at the
  limit, giving the producer backpressure. The producer closes the channel and
  stops feeding on cancellation; a worker never closes a receive-only channel.
- Cancel on the first fatal error, wait for every worker, and return nil on a
  clean close.
- `errgroup.Go` and `sync.WaitGroup.Go` do not recover panics; recover inside a
  worker only when a panic must not crash the process. `WaitGroup.Go` requires
  `f` not to panic.
- A goroutine per item is acceptable only when the count is bounded and work is
  short. A generic method (`type List[E]` with `Map[R]`) can keep a generic
  operation type-scoped in Go 1.27; generic methods cannot implement interfaces.

## Anti-patterns

- Interface per concrete type: stay concrete until a consumer needs a seam.
- `AbstractFactory`, `Builder`, or `Singleton` from another language: use a
  constructor, config struct, or package value.
- Options for required fields, middleware calling `next` twice, or an unbounded
  `go func()` per item: invalid states, duplicate side effects, and overload.

## Bad to good

```go
// Bad: producer-side interface for a single implementation and a package global.
type UserService interface {
	GetUser(ctx context.Context, id string) (*User, error)
	DeleteUser(ctx context.Context, id string) error
}

var DB *sql.DB

func (s *Service) Handle(ctx context.Context, id string) (*User, error) {
	return DB.QueryRowContext(ctx, "SELECT ...").Scan(&id)
}
```

```go
// Good: consumer-owned narrow interface, explicit dependency, composition.
type userGetter interface {
	User(ctx context.Context, id string) (*User, error)
}

type Handler struct {
	store userGetter
	log   *slog.Logger
}

func NewHandler(store userGetter, log *slog.Logger) *Handler {
	return &Handler{store: store, log: log}
}

func (h *Handler) User(ctx context.Context, id string) (*User, error) {
	u, err := h.store.User(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("get user %q: %w", id, err)
	}
	return u, nil
}
```

## Checklist

- [ ] Every interface is declared by its consumer, used by at least one caller,
      and backed by a real seam or second implementation.
- [ ] Options are optional, side-effect free, and validated once.
- [ ] Middleware calls the next handler once; the strategy is chosen once.
- [ ] The worker pool is bounded, canceled, and waited on; panic handling is
      explicit.
- [ ] `go vet ./...` and `go test -race ./...` pass.

## Related references

- Read `style-and-design.md` for naming, constructors, and package boundaries.
- Read `concurrency.md` for goroutine ownership, pools, and cancellation.

## Sources

- [Effective Go: Interfaces](https://go.dev/doc/effective_go#interfaces)
- [Go Code Review Comments: Interfaces](https://go.dev/wiki/CodeReviewComments#interfaces)
- [Go Proverbs](https://go-proverbs.github.io/)
- [`net/http` Handler](https://pkg.go.dev/net/http#Handler)
- [`errgroup` package](https://pkg.go.dev/golang.org/x/sync/errgroup)
- [Generic Methods](https://go.dev/blog/generic-methods)
