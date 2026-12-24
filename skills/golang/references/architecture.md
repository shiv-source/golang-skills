# Architecture

## Read this when

Designing package boundaries, layers, dependency direction, ports and adapters,
service/repository structure, import cycles, or module/monorepo architecture.

**Version:** Go 1.27.x only. Architecture rules are independent of
version-specific language features; see `modern-go.md` (modernization router)
for Go 1.27 changes.

## Hard rules

- Dependencies point inward: domain and application code never import transport,
  database, UI, or framework packages. Adapters depend on the domain, not the
  reverse.
- The domain model does not depend on `net/http`, `database/sql`, `encoding/json`,
  logging, or configuration packages. Map at the boundary.
- Define interfaces at the consumer, not in a shared "contracts" package. A
  producer-side interface for a single implementation is not a seam
  (`interfaces.md`).
- No import cycles. If two packages need each other, extract the shared policy or
  types to a package both can import, or invert the dependency with a consumer
  interface.
- One package owns each invariant. Do not duplicate validation in transport and
  domain layers; the domain owns the rule, the boundary rejects malformed input.
- Keep package boundaries meaningful: a package is a unit of ownership and
  change, not a directory tax. Avoid `common`, `shared`, `models`, `utils`, and
  `types` dumping grounds.
- The composition root wires concrete implementations; domain packages receive
  dependencies as parameters and do not construct infrastructure
  (`dependency-injection.md`).
- Keep architecture proportional to the problem. Feature-first packages are fine
  for a small service; do not introduce layers, ports, or abstractions without a
  real dependency or test seam.

## Dependency direction

A typical dependency graph points inward and is acyclic:

```mermaid
graph LR
    cmd["cmd/api"] --> checkout["internal/checkout"]
    cmd --> postgres["internal/postgres"]
    cmd --> httpapi["internal/httpapi"]
    postgres --> checkout
    httpapi --> checkout
```

Adapters (`internal/postgres`, `internal/httpapi`) depend on domain packages
(`internal/checkout`); the domain imports none of them.

- `cmd/` and adapters (`internal/httpapi`, `internal/postgres`) are the outer
  layer. They translate wire/SQL data to domain types.
- Domain packages (`internal/checkout`) own entities, value objects, business
  rules, and consumer-owned interfaces for what they need.
- Application/services orchestrate use cases: load, decide, persist, emit. They
  accept `context.Context` and return domain errors.
- Infrastructure implements ports: HTTP handlers, repositories, queues, mailers,
  clocks, and third-party clients.
- A package should be importable without pulling in a server, database driver,
  or global state.

```go
// Domain package: no HTTP, SQL, or JSON tags.
package checkout

type Repository interface {
	Save(ctx context.Context, o Order) error
}

type Service struct {
	repo   Repository
	clock  func() time.Time
	logger *slog.Logger
}
```

The adapter maps its own row/request type to `checkout.Order`. Do not leak HTTP
status codes, SQL errors, or JSON tags into the domain; map errors at the
boundary (`errors.md`).

## Package boundaries

- Split by capability and change rate, not by technical type alone. A feature
  package (`order`, `billing`) is often better than a global `handlers/`,
  `services/`, and `repositories/` tree.
- Keep `internal/` for private code. Use `pkg/` only for a package genuinely
  reused by other modules; most applications need no `pkg/` (`modules-and-tooling.md`).
- Do not create a package for one tiny helper. Put it next to its consumer or in
  the package that owns the concept.
- Avoid name collisions with the standard library (`http`, `url`, `errors`,
  `json`) unless the package is intentionally a wrapper; import selectors should
  be unambiguous.
- A package should have one reason to change. Large multi-purpose packages are
  harder to test and review.
- If a package exposes concrete types, its constructors return them; callers
  define the interfaces they consume (`interfaces.md`).

## Ports and adapters

A port is a consumer-owned interface; an adapter implements it. Do not create a
port for every function.

```go
package checkout

type PaymentGateway interface {
	Charge(ctx context.Context, amountCents int64) (Receipt, error)
}
```

- The domain defines the interface it needs and owns the value types in its
  signature.
- The adapter wraps the vendor SDK, translates errors, and applies timeouts and
  retries in the outer layer.
- Do not pass a vendor client or database handle through the domain.
- Keep transaction boundaries explicit. A repository may accept a transaction or
  the use case may own a `UnitOfWork`; do not let transactions leak across
  layers accidentally.
- Side effects (email, events, payment) should be explicit ports or an outbox;
  do not hide them in a transaction callback when crashes matter.

## Modules and monorepos

- Start with a single Go module unless there is a real versioning or ownership
  boundary. Multiple modules add replace directives, versioning, and CI cost.
- A small number of multi-module repos should use `go.work` for local
  development; `go.work` does not raise a module's `go` version
  (`modules-and-tooling.md`).
- Keep shared internal packages in the same module when possible. Cross-module
  internal code requires a real API and semantic versioning.
- Avoid a "monorepo package hierarchy" that imports across every boundary
  without ownership; assign owners and keep dependency paths shallow.
- Do not create `v2+` module paths until an actual breaking API change requires
  it (`api-design.md`).

## Bad to good

```go
// Bad: domain imports HTTP and SQL concepts; handler validation is duplicated.
package checkout

import "net/http"

type Order struct {
	ID       int
	Status   string `json:"status"`
	RequestID string
}

func (s *Service) HandleCreate(w http.ResponseWriter, r *http.Request) {
	if r.ContentLength > 1<<20 {
		http.Error(w, "too large", http.StatusRequestEntityTooLarge)
		return
	}
	// business validation and persistence in one place
}
```

```go
// Good: domain owns rules and depends only on its own types.
package checkout

import (
	"context"
	"errors"
)

var ErrInvalidAmount = errors.New("invalid amount")

type Order struct {
	ID     int64
	Amount int64
}

type Repository interface {
	Save(ctx context.Context, o Order) error
}

type Service struct {
	repo Repository
}

func (s *Service) Create(ctx context.Context, amount int64) error {
	if amount <= 0 {
		return ErrInvalidAmount
	}
	return s.repo.Save(ctx, Order{Amount: amount})
}
```

## Checklist

- [ ] Dependencies point inward and the import graph is acyclic.
- [ ] Domain packages import no HTTP, SQL, JSON, logging, or config packages.
- [ ] Interfaces are consumer-owned and small; no speculative abstraction.
- [ ] Each invariant has one owner; no duplicated validation or error mapping.
- [ ] `internal/` vs `pkg/` is deliberate; no dumping-ground packages.
- [ ] Module/monorepo boundaries match real ownership and versioning needs.
- [ ] Side effects and transaction boundaries are explicit.

## Related references

- Read `style-and-design.md` for package selection, functions, and scope rules.
- Read `dependency-injection.md` for wiring and the composition root.

## Sources

- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [Organizing a Go Module](https://go.dev/doc/modules/layout)
- [Go blog: Organizing Go code](https://go.dev/blog/organizing-go-code)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go Modules Reference](https://go.dev/ref/mod)
