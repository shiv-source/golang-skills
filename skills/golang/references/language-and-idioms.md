# Language and Idioms

## Read this when

Writing ordinary Go code: types, receivers, slices, maps, strings, generics,
assertions, embedding, or range loops.

**Version:** Go 1.27.x only. Generic methods, promoted fields in struct
literals, and generalized function type inference require Go 1.27.

## Hard rules

- A value receiver copies; never give a struct with a mutex a value receiver,
  and never mix receiver kinds without a reason.
- Clone at an API boundary: `append` may share a backing array and `s[:n]` keeps
  the whole array alive.
- A nil map is safe to read and panics on write; initialize it before storing.
- Constrain a type parameter with the smallest interface that supports the
  operations; prefer a concrete type or a small interface when it is clearer.
- Use the comma-ok assertion on input you did not construct; a bare assertion
  panics.

## Values and pointers

- Use a pointer receiver when the method mutates the value, when the value is
  large, or when consistency with the type's other methods requires it.
- Use a value receiver for a small immutable value, such as a `time.Time`
  wrapper or a two-field struct.
- Do not mix pointer and value receivers for the same type without a reason.
- A method on a value receiver gets a copy. That is fine for small values and
  wrong for a struct with a mutex.
- Returning a pointer to a local (`&local`) is safe in Go: escape analysis moves
  it to the heap when it outlives the function. Do not return a pointer into a
  reused or shared buffer.
- A `nil` pointer is not an empty value. Return `(nil, ErrNotFound)` when
  absence is an error, and document when `nil, nil` is valid.

## Zero values

Make the zero value useful when the type allows it.

```go
// Good: the zero value is ready.
var buf bytes.Buffer

// Good: a nil map is safe to read and range over.
var counts map[string]int
_ = counts["missing"]
```

A zero value that cannot work must be documented, and the constructor must
produce a usable value. Do not make callers remember a hidden `Init`.

## Slices

- Test emptiness with `len(s) == 0`, not `s == nil`. A nil slice and an empty
  slice behave the same for `len`, `cap`, `range`, and `append`.
- Use `nil` when the distinction matters for JSON (`null` versus `[]`) and
  document it. Note: `encoding/json/v2` marshals nil slices as `[]`; v1 keeps
  `null`.
- Preallocate when the size is known: `make([]T, 0, n)`. Go 1.25/1.26 also
  introduced small speculative stack backing stores; measure instead of
  assuming every slice needs manual preallocation.
- `append` may share a backing array. Clone at an API boundary when the caller
  might mutate the result: `slices.Clone(s)`.
- Use `slices.Contains`, `slices.Index`, `slices.Delete`, `slices.Concat`, and
  `slices.SortFunc` instead of hand-written loops.
- `s[:n]` keeps the whole backing array alive. Copy a small piece with
  `bytes.Clone(b[:10])` before returning it from a long-lived function. Do not
  compare slices with `==`; use `slices.Equal`.

## Maps

- A nil map is safe to read and range over; writing to it panics. Initialize
  before writing.
- Use the comma-ok form when absence matters:

```go
v, ok := m[key]
if !ok {
	// ...
}
```

- Use `clear(m)` to remove all entries and `maps.Clone` to copy.
- Map iteration order is unspecified. Deleting an entry not yet reached prevents
  it from being produced; entries added during iteration may or may not be
  produced. Do not rely on insertion/removal order for correctness.
- A map is not safe for concurrent writes. Guard it or use a channel that owns
  it.
- Use `maps.Collect` and `maps.All` when working with iterators.

## Strings

- Strings are immutable UTF-8 byte sequences. Indexing returns bytes, not
  characters.
- Use `strings.Builder` for repeated concatenation.
- Use `strings.Cut` instead of `strings.SplitN` when you need the part before
  and after a separator. Go 1.27 provides `strings.CutLast` and `bytes.CutLast`.
- Use `strings.EqualFold` for case-insensitive comparison.
- Use `strings.TrimSpace`, `strings.TrimPrefix`, and `strings.TrimSuffix`
  instead of slicing by hand.
- Converting `[]byte` to `string` copies. Do it at the boundary, not in a hot
  loop.
- A substring keeps the whole string alive; `strings.Clone` a small piece of a
  large string when retention matters.

## Generics

Use a type parameter when the algorithm is the same for several types and the
constraint is meaningful.

```go
func Map[T, R any](in []T, f func(T) R) []R {
	out := make([]R, len(in))
	for i, v := range in {
		out[i] = f(v)
	}
	return out
}
```

- Prefer a concrete type or a small interface when it is clearer.
- Constrain with the smallest interface that supports the operations:
  `cmp.Ordered`, `~int`, or a method set.
- Do not use generics to avoid writing two short functions.
- Do not use reflection where a type parameter works.
- The zero value of a type parameter is `var zero T`; do not assume it is
  `nil` or comparable. Use `comparable` or a narrower constraint when the
  algorithm needs `==` or `<`.
- Use a type set (`~int | ~string`) when the operation is valid for several
  underlying types; do not use `any` and assert inside.

Go 1.27 adds generic methods and promoted fields in struct literals:

```go
type List[E any] struct {
	items []E
}

func (l List[E]) Map[R any](f func(E) R) List[R] {
	out := make([]R, len(l.items))
	for i, v := range l.items {
		out[i] = f(v)
	}
	return List[R]{items: out}
}

type Habitat struct{ Burrow string }

type Gopher struct {
	Name string
	Habitat
}

g := Gopher{Name: "Gopher", Burrow: "Burrow #42"}
```

Limits: interface methods cannot declare type parameters, and a generic method
cannot implement an interface method. A method expression can turn a generic
method into a function when a function value is needed. Go 1.27 also infers
type arguments when a generic function is assigned, converted, or sent to a
matching function type:

```go
func Format[T any](v T) string { return fmt.Sprint(v) }

type IntFormatter func(int) string

var f IntFormatter = Format
```

## Defer and closures

- A deferred call's arguments are evaluated when `defer` runs, not when the
  function returns.
- `defer` inside a long loop accumulates until the function returns. Extract
  the loop body into a function when each iteration must release a resource.
- A closure captures the variable, not its value. With per-iteration loop
  variables, capturing the loop variable is safe; a shared variable outside the
  loop is still shared. Use `defer func() { ... }()` to read a named return or
  a variable that changes later.

## Type assertions and switches

Use the comma-ok form. A bare assertion panics on the wrong type.

```go
s, ok := v.(string)
if !ok {
	return fmt.Errorf("want string, got %T", v)
}
```

- Prefer a type switch when there are several cases. For errors, use
  `errors.AsType[T]`; do not assert an error to a concrete type by hand.
- `any` is an alias for `interface{}`. Use `any` at a boundary and convert to a
  concrete type immediately; do not build an internal model out of `map[string]any`.

## Embedding

Embed to promote behavior, not to inherit data. Keep embedding shallow; an
embedded type's methods become methods of the outer type, so prefer a named
field when the outer type does not want the full method set.

## Range

Go creates a new loop variable per iteration; do not copy the variable (`x :=
x`) for a closure. Range over a nil channel blocks forever; a closed channel
drains remaining values then exits. Do not modify a map's keys while ranging;
use the restricted delete/add behavior deliberately. Use `slices.All`,
`slices.Values`, `slices.Backward`, and `slices.Collect` with iterators.

## Bad to good

```go
// Bad: manual copies, unsafe retention, and unchecked assertions.
for _, item := range items {
	item := item
	go func() { use(item) }()
}
func head(b []byte) []byte { return b[:10] }
s := value.(string)
```

```go
// Good: Go 1.27 idioms and explicit boundaries.
for _, item := range items {
	go func() { use(item) }() // Go 1.22+ per-iteration variable
}
func head(b []byte) []byte { return bytes.Clone(b[:10]) }
s, ok := value.(string)
if !ok {
	return fmt.Errorf("want string, got %T", value)
}
```

## Verify

```bash
gofmt -l .
go vet ./...
go build ./...
go test ./...
```

Build with `go 1.27.x`. Generic methods and promoted literal keys need the
1.27 language version.

## Related references

- Read `modern-go.md` for the full Go 1.27 change list and old-to-new table.
- Read `style-and-design.md` for naming, functions, and package boundaries.

## Sources

- [The Go language specification](https://go.dev/ref/spec)
- [Effective Go](https://go.dev/doc/effective_go)
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Generic Methods](https://go.dev/blog/generic-methods)
- [A new Go API for JSON](https://go.dev/blog/jsonv2)
- [Go Memory Model](https://go.dev/ref/mem)
