# API Design

## Read this when

Designing or reviewing an exported package API, constructors, options, error
contracts, compatibility, deprecation, or semantic versioning.

**Version:** Go 1.27.x only. `errors.AsType` and generic methods are available,
but API compatibility rules follow Go module semantic versioning.

## Hard rules

- Design for the caller. Exported names, signatures, and error behavior are a
  contract; unexported code can change freely.
- Return concrete types from constructors and accept interfaces only where the
  caller needs a seam. Do not return an interface just to hide a concrete type
  (`interfaces.md`).
- Keep zero values useful where possible; when a zero value is not usable,
  document it on the type and provide a validating constructor.
- Validate inputs in constructors and boundary methods, and return errors with
  enough context to act on without leaking secrets (`errors.md`).
- Prefer options/config that validate before doing work. Functional options are
  for optional settings; a configuration struct is better for required or
  grouped settings (`design-patterns.md`).
- Do not expose mutable internal state: return copies, iterators, or read-only
  views; document ownership and concurrency safety.
- Follow semantic versioning. A breaking change needs a new major module path;
  never silently change exported behavior in a minor or patch release.
- Deprecate explicitly: doc comment starting with `Deprecated:`, a replacement,
  and a migration window. Do not remove an API without a major version.
- Every exported identifier has a behavior-focused doc comment starting with
  its name; document panics, side effects, concurrency, and error contracts.
- Error contracts are part of the API: document sentinel errors and typed errors
  callers may inspect, and do not wrap `*E` when value `E` implements `error`.

## Package and signature shape

- Keep the exported surface small. Every exported symbol is maintenance and
  compatibility debt; prefer unexported implementation details.
- Put the package name in every call: `json.Decoder`, not `json.JSONDecoder`.
- Use a small number of focused functions over a "god object" with many modes.
  Boolean parameters usually mean two APIs (`style-and-design.md`).
- Accept `context.Context` as the first parameter on blocking or I/O operations;
  do not store it in a struct (`context.md`).
- Take `io.Reader`/`io.Writer` when the caller does not need a concrete type.
- Use a struct for more than three or four related parameters or results.
- Do not return `bool` to signal failure when an error is available.

## Constructors, options, and zero values

```go
type Client struct {
	baseURL string
	timeout time.Duration
	http    *http.Client
}

type Option func(*Client) error

func WithTimeout(d time.Duration) Option {
	return func(c *Client) error {
		if d <= 0 {
			return errors.New("timeout must be positive")
		}
		c.timeout = d
		return nil
	}
}

func NewClient(baseURL string, opts ...Option) (*Client, error) {
	if baseURL == "" {
		return nil, errors.New("base url is required")
	}
	c := &Client{baseURL: baseURL, timeout: defaultTimeout}
	for _, opt := range opts {
		if opt == nil {
			continue
		}
		if err := opt(c); err != nil {
			return nil, err
		}
	}
	c.http = &http.Client{Timeout: c.timeout}
	return c, nil
}
```

- Apply and validate all options before starting goroutines, dialing, or doing I/O.
- `Option` must not be `nil`-intolerant: skip nil or document the panic; skipping
  is friendlier for tests and generated callers.
- Copy the final configuration; do not let callers mutate shared state after
  construction.
- A zero-value `Client` may not be usable when it needs a URL; document that
  and rely on `NewClient`. Make maps/slices lazy or initialize them safely.
- Do not use options to hide required fields; require them in the constructor or
  config struct.

## Errors and compatibility

- Define sentinel errors with `errors.New` (`var ErrNotFound = ...`) and typed
  errors when callers need fields. Methods like `Is`/`As` are optional; prefer
  standard `errors.Is`/`errors.AsType` (`errors.md`).
- Do not expose third-party error types in your public contract; wrap and map
  them so a dependency upgrade does not break callers.
- Document retryability, whether an error is permanent, and whether a partial
  result is returned with an error.
- Error strings are lowercase, unpunctuated, and name the operation; do not
  include secrets, raw SQL, or full paths unless needed for the caller.
- Additive changes are compatible: new fields with useful zero values, new
  methods only where they do not break embedding or interfaces (adding a method
  to a public interface breaks implementers). Avoid adding methods to exported
  interfaces; define a new interface or helper instead.
- Changing an interface to require a new method, removing a field, or changing
  an enum's meaning is breaking.
- Serialization structs are an API: JSON tags, validation, and unknown-field
  behavior are compatibility contracts; test them (`data-json-io.md`).
- Before a `v2` module path, prefer backwards-compatible additions; document
  migration and deprecations in the changelog.

## Generics and interface boundaries

- Use type parameters when algorithms are identical across types; do not turn a
  simple concrete helper into a generic abstraction.
- Constraints should be minimal and local; do not export a constraint unless
  callers must write generic code against it.
- Go 1.27 supports generic methods with the type parameters declared on the
  method (subject to current language rules); do not use them to fake dynamic
  typing. If callers need runtime-selected types, interfaces are simpler.
- Public interfaces should be small and consumer-owned; do not publish a broad
  "service interface" for mocking (`interfaces.md`).

## Package documentation and versioning

- Put the package comment immediately before `package` in one file; explain what
  the package does, its main entry points, and any invariants.
- Add runnable examples (`Example...`) for the primary flow; examples compile
  and test as part of `go test`.
- Version with Go modules. Keep the `go` line at `1.27` or later within the
  supported line; do not downgrade to support old modules.
- For a breaking change, create a new major version (`/v2`) and keep the old
  major maintained for a stated window; never reuse the old module path.
- Deprecate with a doc comment and, when possible, a vet-visible note; do not
  leave dead exported code undocumented.

## Bad to good

```go
// Bad: returns an interface, hidden required config, mutable exported state.
type StoreInterface interface {
	Lookup(key string) (string, error)
}

type Cache struct {
	Data map[string]string
	Mode int
}

func NewCache(mode int) StoreInterface {
	return &Cache{Data: map[string]string{}, Mode: mode}
}
```

```go
// Good: concrete return, validated config, documented error contract.
type Cache struct {
	entries map[string]string
}

var ErrCacheMiss = errors.New("cache miss")

func NewCache() *Cache {
	return &Cache{entries: make(map[string]string)}
}

func (c *Cache) Lookup(key string) (string, error) {
	v, ok := c.entries[key]
	if !ok {
		return "", ErrCacheMiss
	}
	return v, nil
}
```

## Checklist

- [ ] Exported surface is minimal and every identifier has a doc comment.
- [ ] Constructors validate required fields; zero-value behavior is documented.
- [ ] Options validate before side effects; nil options do not panic.
- [ ] Error contract documents sentinels/typed errors and wrapping.
- [ ] Interfaces are consumer-owned and small; concrete types are returned.
- [ ] Breaking changes use a new major version; deprecations document migration.
- [ ] Package examples compile and cover the primary flow.

## Related references

- Read `interfaces.md` for consumer-owned interfaces and method-set rules.
- Read `design-patterns.md` for options, composition, and middleware patterns.

## Sources

- [Go Doc Comments](https://go.dev/doc/comment)
- [Go Modules Reference: Versioning](https://go.dev/ref/mod#versions)
- [Go blog: Go Modules in 2019](https://go.dev/blog/modules2019)
- [Effective Go](https://go.dev/doc/effective_go)
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [Google Go Style Decisions](https://google.github.io/styleguide/go/decisions)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
