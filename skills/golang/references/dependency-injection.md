# Dependency Injection

## Read this when

Wiring a service's dependencies, replacing a package global with a constructor
parameter, building the composition root, or deciding between hand-written
wiring, Fx, and Wire.

**Version:** Go 1.27.x. Fx v1.24.0 (2025-05-13). Wire v0.7.0 is archived and
unmaintained (verified 2026-12-25).

## Hard rules

- Constructor injection is the default: every dependency is a parameter stored
  in an unexported field. `NewService(store, log)` beats package globals or a
  context lookup.
- Wire the graph explicitly in `main` or one `run` function. That function is
  the composition root; no other package constructs the application's
  dependencies.
- One owner closes each resource: the constructor that opens it exposes or
  arranges its close. Do not close another package's resource.
- Do not pass dependencies through `context.Context` or a package-level
  registry. Context carries request data (`context.md`).
- No DI framework by default: hand-written wiring keeps a missing dependency a
  compile error. Fx is opt-in for a large graph with lifecycle hooks and shared
  singletons, never a reason to keep a bad design.
- **Wire is unmaintained.** The GitHub repository is archived, its README says
  "This project is no longer maintained", and the newest release is v0.7.0
  (2025-08-22). Do not add it to a new project. Keep existing generated code if
  it works, and write new wiring with constructors or Fx.
- Test with small hand-written fakes at the consumer seam, not by booting the
  production container.

## Constructor injection

```go
type userStore interface {
	User(ctx context.Context, id string) (*User, error)
}

type UserService struct {
	store userStore
	log   *slog.Logger
}

func NewUserService(store userStore, log *slog.Logger) *UserService {
	return &UserService{store: store, log: log}
}

func (s *UserService) Name(ctx context.Context, id string) (string, error) {
	u, err := s.store.User(ctx, id)
	if err != nil {
		s.log.Error("load user", "id", id, "err", err)
		return "", err
	}
	return u.ID, nil
}
```

- Required dependencies are parameters. Optional behavior is an explicit option
  or a no-op implementation, not a nil field with a later setter.
- Do not construct a dependency inside a method or a handler; pass it in.
- Do not store a context in the struct; it is per call (`context.md`).
- Take the narrow interface when the consumer needs a seam
  (`design-patterns.md#interfaces`); the adapter and the `*sql.DB` pool stay in
  their own package (`database.md`).

## Composition root

```go
type Config struct {
	DatabaseURL string
	Addr        string
}

type App struct {
	server *HTTPServer
	db     *sql.DB
}

// Partial: newPostgresStore and NewHTTPServer are repository constructors.
func newApp(cfg Config, log *slog.Logger) (*App, error) {
	db, err := sql.Open("postgres", cfg.DatabaseURL)
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}
	svc := NewUserService(newPostgresStore(db), log)
	return &App{server: NewHTTPServer(cfg.Addr, svc), db: db}, nil
}

func (a *App) Close() error { return a.db.Close() }
```

- Read configuration once, open resources, construct in dependency order, then
  start. Close in reverse order in the root; a constructor that opens a resource
  exposes a `Close` or returns a cleanup function.
- Return a struct when the root produces more than one value. Keep the root in
  `cmd/<binary>/main.go` or one small `internal/app` package; `main` calls
  `run`, logs the error once, and exits non-zero.
- A CLI command passes a signal-aware context into its work function and
  returns errors to `main`; Cobra command trees are owned by the
  `golang-cobra` skill.

## Test fakes

```go
type fakeUserStore struct {
	user *User
	err  error
}

func (f fakeUserStore) User(context.Context, string) (*User, error) {
	return f.user, f.err
}
```

- The fake implements only the consumer interface. Construct the service under
  test directly with the fake; no container, registry, or mocking framework.
- Keep fakes in `_test.go`; move a shared one to a small `internal/testutil`
  package. General test-double policy is in `testing.md#golden-files-and-test-doubles`.
- A clock, filesystem, or random source is a dependency: accept a narrow
  interface or function so a test can control it.
- A wiring test calls the real constructors with test doubles for the leaves
  (no listener, no database). A missing dependency is already a compile error,
  so booting the production graph adds little.

## Fx for a large graph

Fx v1.24.0 is the latest release. The repository is not archived, documents a
v1 SemVer guarantee, and is opt-in when hand wiring becomes a maintenance
burden: many modules, lifecycle hooks, shared singletons, and startup ordering.

```go
// Partial: providers come from the program.
app := fx.New(
	fx.Provide(
		loadConfig,
		newPostgresStore,
		NewUserService,
		NewHTTPServer,
	),
	fx.Invoke(func(*HTTPServer) {}),
)
if err := app.Err(); err != nil {
	return err
}
app.Run() // blocks until a stop signal
return nil
```

- A provider is a normal constructor returning `(T, error)`. `fx.Invoke` forces
  construction; `fx.Lifecycle` adds start and stop hooks; `fx.Module` groups
  providers; `fx.Annotate` maps a concrete type to an interface.
- `fx.Decorate` replaces a dependency for tests only; production decoration
  hides which implementation runs.
- Container errors appear at `fx.New`/`Run`, not at compile time. For a small
  graph that is a cost with no benefit.

## Wire status

Wire is unmaintained. Verified 2026-12-25: `github.com/google/wire` is archived,
its README says the project is no longer maintained, and the newest tag is
v0.7.0 (2025-08-22).

- Do not add Wire to a new project; use hand-written constructors, or Fx when
  the graph justifies it.
- Existing `wire_gen.go` is ordinary Go: keep it if it compiles and the team
  accepts the unmaintained generator, or replace it with explicit constructors.
  A generator with no fixes will eventually fail on a new toolchain; that risk
  belongs in the upgrade plan, not in a new dependency decision.

## Bad to good

```go
// Bad: global state, hidden construction, and a container for three objects.
var db *sql.DB
var log = slog.Default()

func NewService() *Service {
	db, _ = sql.Open("postgres", os.Getenv("DATABASE_URL"))
	return &Service{db: db, log: log}
}

var app = fx.New(fx.Provide(NewService))
```

```go
// Good: explicit constructor injection, one composition root, narrow fakes.
func NewService(store userStore, log *slog.Logger) *Service {
	return &Service{store: store, log: log}
}

func newApp(cfg Config, log *slog.Logger) (*App, error) {
	db, err := sql.Open("postgres", cfg.DatabaseURL)
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}
	return &App{
		server: NewHTTPServer(cfg.Addr, NewService(newPostgresStore(db), log)),
		db:     db,
	}, nil
}

type fakeStore struct{ user *User }
func (f fakeStore) User(context.Context, string) (*User, error) { return f.user, nil }
```

## Checklist

- [ ] Every dependency is a constructor parameter stored in an unexported field.
- [ ] One composition root constructs the graph; feature packages do not.
- [ ] Each opened resource has one owner and is closed in reverse order.
- [ ] No dependency travels through a context or a package global.
- [ ] Fakes implement only the consumer interface; a wiring test uses the real
      constructors with test doubles for leaves.
- [ ] A framework is justified; no new Wire dependency.
- [ ] `go vet ./...` and `go test -race ./...` pass.

## Related references

- Read `design-patterns.md` for interfaces, options, and composition.
- Read `testing.md` for fakes, test doubles, and test organization.

## Sources

- [Effective Go](https://go.dev/doc/effective_go)
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [Contexts and structs](https://go.dev/blog/context-and-structs)
- [Uber Fx repository](https://github.com/uber-go/fx)
- [Fx releases](https://github.com/uber-go/fx/releases)
- [Google Wire repository (archived)](https://github.com/google/wire)
- [Wire releases](https://github.com/google/wire/releases)
- [Best dependency injection in Go](https://stackoverflow.com/questions/46141898/what-is-the-best-way-to-have-dependency-injection-in-golang)
