# Style and Design

## Read this when

Writing or reviewing any package.

**Version:** Go 1.27.x only.

## Hard rules

- Name a literal whose meaning is not evident, and give a constant a unit when
  the type does not.
- A function does one thing; split by responsibility, not by line count. Split a
  file that serves several responsibilities.
- Names read well at the call site: MixedCaps, consistent initialisms, no `Get`
  prefix, no package stutter.
- `NewX` validates its invariants and returns a usable value or an error.
- Dependencies point inward; no mutable package global, no service locator, no
  logic in `init`.

## Scope

These rules cover hand-written first-party code. Do not edit files marked
`// Code generated ... DO NOT EDIT.`, `vendor/`, or the module cache. Report an
issue there and name the generator or upstream source as the place to fix it.

## Magic values

Name a literal when its meaning is not evident from the expression, or when it
is repeated. `0`, `1`, and `len(x) == 0` are fine; a timeout, limit, status
code, header name, or domain value is not.

Before: `if time.Since(created) > 86400*time.Second` and
`if status == "active"`.

After:

```go
const secondsPerDay = 24 * 60 * 60

type Status string

const (
	StatusActive   Status = "active"
	StatusInactive Status = "inactive"
)

if time.Since(created) > secondsPerDay*time.Second {
	expire()
}
if status == StatusActive {
	notify()
}
```

Rules:

- Name timeouts, limits, retry counts, status codes, header names, queue names,
  and domain values.
- Give a constant a unit in its name when the type does not: `secondsPerDay`,
  `maxUploadBytes`, `defaultTimeout`.
- Use a typed string or integer for a closed set of values. Do not pass raw
  strings through the program.
- A group of related settings becomes a typed configuration struct, not a long
  parameter list.

## Functions and modularity

A function does one thing. Split by responsibility, not by line count.

- One function parses, one validates, one persists, one formats a response.
- About one screen (roughly 40–50 lines) is a warning sign, not a mechanical
  cap. A longer function is acceptable only when it is one indivisible
  operation.
- Prefer early returns to deep nesting.
- Do not add a boolean flag that switches behavior. Write two functions with
  names that say what they do.
- More than three or four related parameters become an input struct.
- Keep pure logic separate from I/O so both can be tested without a server,
  database, or clock.
- Name a function for what it does: `ValidateOrder`, `StoreOrder`,
  `WriteOrderResponse`; not a vague `Process`, `Handle`, or `Do` when a domain
  verb is available.

A handler that decodes, validates, stores, and writes in one 120-line block
becomes:

```go
func (s *Service) ProcessOrder(w http.ResponseWriter, r *http.Request) {
	order, err := decodeOrder(w, r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	if err := validateOrder(order); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	created, err := s.store.Create(r.Context(), order)
	if err != nil {
		slog.Error("create order", "err", err)
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	writeJSON(w, http.StatusCreated, created)
}
```

A file is also a unit. If a file serves several responsibilities, split it by
responsibility rather than growing it.

## Naming

Go names are read at the call site. Make the call site read well.

| Context | Rule | Example |
| --- | --- | --- |
| Package | Short, lowercase, one word; no `util`, `common`, `helpers`, `models` | `order`, `billing`, `postgres` |
| Exported identifier | MixedCaps, noun or verb; no stutter | `order.Service`, not `order.OrderService` |
| Initialism | Consistent case | `URL`, `ID`, `HTTP`, `userID`, not `userId` |
| Receiver | Short, consistent for the type | `func (s *Service)`, not `func (service *Service)` |
| Getter | Drop `Get` | `User(ctx, id)`, not `GetUser(ctx, id)` |
| Setter | `SetX` only when it sets one field | `SetStatus` |
| Error variable | `Err` prefix, lowercase message | `var ErrNotFound = errors.New("not found")` |
| Error type | `Error` suffix | `type NotFoundError struct{}` |
| Test | `TestThing_Behavior` | `TestParse_InvalidUTF8` |
| Boolean | `isReady`, `hasItems`; avoid a bare negative | `hasPermission`, not `notDenied` |
| Constant | Role, not value | `MaxRetries`, not `Three` |

Other rules:

- Error strings are lowercase and have no trailing punctuation.
- Do not repeat the package name in an exported name: `order.New`, not
  `order.NewOrder`.
- A name that needs a comment to explain it is a name that needs changing.
- Keep the existing repository style when it is deliberate and consistent.

## Constructors

```go
type Config struct {
	Addr        string
	ReadTimeout time.Duration
}

func (c Config) validate() error {
	if c.Addr == "" {
		return errors.New("addr is required")
	}
	if c.ReadTimeout <= 0 {
		return errors.New("read timeout must be positive")
	}
	return nil
}

func NewServer(cfg Config) (*Server, error) {
	if err := cfg.validate(); err != nil {
		return nil, fmt.Errorf("new server: %w", err)
	}
	return &Server{cfg: cfg}, nil
}
```

Rules:

- `NewX` returns a usable value or an error. Validate required fields, ranges,
  and invariants there.
- Make the zero value useful when it can be. If it cannot, say so in the type's
  doc comment.
- Use a configuration struct by default. Functional options are for optional,
  cross-cutting settings; the rule and example are in
  `design-patterns.md#functional-options`.
- Do not start goroutines, open network connections, or read files in a
  constructor unless that is the type's explicit job. Prefer an explicit
  `Start`/`Open` with a context.
- Return concrete types from constructors. Let the caller decide which
  interface it needs; interface design is in `design-patterns.md#interfaces`.

## Dependencies

- Dependencies point inward: a domain package does not import a transport,
  database, or framework package. An adapter imports the domain, not the
  reverse.
- Pass dependencies as fields or parameters. Do not reach for a mutable package
  global or a service locator.
- `init` is only for registration that cannot be explicit, such as a driver
  import. Do not open a database, read configuration, or start a server in
  `init`.
- Do not create a package only to hold a single helper. Put the helper next to
  its consumer, or in `internal/` when it is shared.
- Constructor injection, the composition root, and framework choice live in
  `dependency-injection.md`.
- Package selection, default choices, reputation, and the latest-compatible
  version rule live in `ecosystem-packages.md`. Do not duplicate them here.

## Comments

- Every package has a package comment in one file.
- Every exported identifier has a doc comment that starts with the identifier's
  name and describes behavior, not implementation.
- Document concurrency safety: "Safe for concurrent use", "Not safe for
  concurrent use", or the lock that protects it.
- Document units and ownership: who closes a channel, who frees a buffer, who
  cancels a context.
- Keep comments about the current code. Delete a comment that describes an old
  implementation.

## Package boundaries

Place a package by audience: `cmd/` for binaries, `internal/` for private
code, and `pkg/` for genuinely reusable packages. One responsibility per
package; no `pkg/util` or `internal/common`. The detailed layout, exceptions,
and module-boundary rules live in `modules-and-tooling.md#layout`.

## Bad to good

| Bad | Good |
| --- | --- |
| `if status == "active"` | `if status == StatusActive` on a typed constant |
| `func (service *Service) GetUser(ctx context.Context, id string)` | `func (s *Service) User(ctx context.Context, id string)` |
| `func NewServer(addr string, timeout, retries int) (*Server, error)` | `func NewServer(cfg Config) (*Server, error)` with validation |
| A domain package importing `database/sql` | The adapter imports the domain; dependencies point inward |

## Verify

```bash
gofmt -l .
go vet ./...
go test ./...
go test -race ./...
```

## Sources

- [Effective Go](https://go.dev/doc/effective_go)
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [Go Doc Comments](https://go.dev/doc/comment)
- [Google Go Style Decisions](https://google.github.io/styleguide/go/decisions)
- [Google Go Style Best Practices](https://google.github.io/styleguide/go/best-practices)
- [Organizing a Go Module](https://go.dev/doc/modules/layout)
