# Style and Design

## Read this when

Writing or reviewing any package.

**Version:** Go 1.27.x only. Run `gofmt` from Go 1.27; its column-alignment
rules can change a small number of files on upgrade.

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
- Dependencies are parameters; no package-level route, logger, validator, or
  database handle mutable state.

## Scope

These rules cover hand-written first-party code. Do not edit files marked
`// Code generated ... DO NOT EDIT.`, `vendor/`, or the module cache. Report an
issue there and name the generator or upstream source as the place to fix it.

## Magic values

Name a literal when its meaning is not evident from the expression, or when it
is repeated. `0`, `1`, and `len(x) == 0` are fine; a timeout, limit, status
code, header name, queue name, or domain value is not. Snippets use illustrative
literals; production code names them.

Before: `if time.Since(created) > 86400*time.Second` and `if status == "active"`.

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

Give a constant a unit when the type does not (`secondsPerDay`,
`maxUploadBytes`), use a typed string or integer for closed sets, and turn a
group of related settings into a validated configuration struct.

## Functions and modularity

A function does one thing. Split by responsibility, not by line count.

- One function parses, one validates, one persists, one formats a response.
- About one screen (40–50 lines) is a warning sign, not a cap; a longer function
  is acceptable only when indivisible. Prefer early returns; avoid boolean
  behavior flags—write two named functions. More than three or four related
  parameters become an input struct.
- Keep pure logic separate from I/O so both are testable. Name a function for
  what it does: `ValidateOrder`, `StoreOrder`, not vague `Process` or `Do`.

A handler that decodes, validates, stores, and writes in one 120-line block
becomes:

```go
func (s *Service) CreateResource(w http.ResponseWriter, r *http.Request) {
	req, err := decodeRequest(w, r)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid request")
		return
	}
	if err := validateRequest(req); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	resource, err := s.store.Create(r.Context(), req)
	if err != nil {
		slog.Error("create resource", "err", err)
		writeError(w, http.StatusInternalServerError, "internal error")
		return
	}
	writeJSON(w, http.StatusCreated, resource)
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
- A name that needs a comment to explain it needs changing.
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
  version rule live in `ecosystem-packages.md`.

## Comments and documentation

- Put one package comment immediately before the `package` clause in one file.
- Every exported identifier gets a doc comment starting with its name, ending
  with a period, and describing behavior, not implementation.
- Document concurrency safety, units, and ownership (who closes a channel, frees
  a buffer, or cancels a context). Keep comments about the current code; delete
  stale implementation notes. Doc comment syntax: <https://go.dev/doc/comment>.

## Package boundaries

Place a package by audience: `cmd/` for binaries, `internal/` for private
code, and `pkg/` for genuinely reusable packages. One responsibility per
package; no `pkg/util` or `internal/common`. The detailed layout, exceptions,
and module-boundary rules live in `modules-and-tooling.md#layout`.

## Bad to good

```go
// Bad: unexplained literals, a flag parameter, vague names, and mixed concerns.
func (service *Service) processRequest(req Request, dryRun bool) error {
	if time.Since(req.Created) > 86400*time.Second {
		return errors.New("Expired.")
	}
	if dryRun {
		return nil
	}
	return service.db.Save(&req)
}
```

```go
// Good: named values, focused functions, clear names, and wrapped errors.
const requestTTL = 24 * time.Hour

func (s *Service) ValidateRequest(req Request) error {
	if time.Since(req.Created) > requestTTL {
		return errors.New("request expired")
	}
	if req.Status == "" {
		return errors.New("status is required")
	}
	return nil
}

func (s *Service) SaveRequest(ctx context.Context, req Request) error {
	if err := s.ValidateRequest(req); err != nil {
		return fmt.Errorf("save request: %w", err)
	}
	return s.store.Save(ctx, req)
}
```

## Verify

```bash
gofmt -l .
go vet ./...
go test ./...
go test -race ./...
```

## Related references

- Read `design-patterns.md` for interfaces, options, and composition.
- Read `modules-and-tooling.md` for package layout and module tooling.

## Sources

- [Effective Go](https://go.dev/doc/effective_go)
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [Go Doc Comments](https://go.dev/doc/comment)
- [Google Go Style Decisions](https://google.github.io/styleguide/go/decisions)
- [Google Go Style Best Practices](https://google.github.io/styleguide/go/best-practices)
- [Organizing a Go Module](https://go.dev/doc/modules/layout)
- [Go 1.27 release notes: gofmt](https://go.dev/doc/go1.27#gofmt)
