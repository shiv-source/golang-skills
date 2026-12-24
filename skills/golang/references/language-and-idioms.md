# Language and Idioms

## Read this when

Writing ordinary Go code: types, receivers, slices, maps, strings, generics,
assertions, embedding, or range loops.

**Version:** Go 1.27.x only.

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
- Return values, not pointers to locals, unless the pointer is part of the
  API's meaning.
- A `nil` pointer is not an empty value. Return `(nil, ErrNotFound)` rather
  than `(nil, nil)` when absence is an error, and document when `nil, nil` is
  valid.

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
  document it.
- Preallocate when the size is known: `make([]T, 0, n)`.
- `append` may share a backing array. Clone at an API boundary when the caller
  might mutate the result: `slices.Clone(s)`.
- Use `slices.Contains`, `slices.Index`, `slices.Delete`, `slices.Concat`, and
  `slices.SortFunc` instead of hand-written loops.
- `s[:n]` keeps the whole backing array alive. Copy the small piece before
  returning it from a long-lived function.

```go
func firstTen(b []byte) []byte {
	return bytes.Clone(b[:10])
}
```

- Do not compare slices with `==`; compare element by element or use
  `slices.Equal`.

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

- Use `clear(m)` to remove all entries, and `maps.Clone` to copy.
- Do not rely on map iteration order.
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

func Max[T cmp.Ordered](a, b T) T {
	if a > b {
		return a
	}
	return b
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

Go 1.27 adds generic methods:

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
```

Limits: interface methods cannot declare type parameters, and a generic method
cannot implement an interface method. A method expression can turn a generic
method into a function when a function value is needed.

## Defer and closures

- A deferred call's arguments are evaluated when `defer` runs, not when the
  function returns.
- `defer` inside a long loop accumulates until the function returns. Extract
  the loop body into a function when each iteration must release a resource.
- A closure captures the variable, not its value. With per-iteration loop
  variables, capturing the loop variable is safe; a shared variable outside the
  loop is still shared.
- Do not return a pointer to a local that the caller will outlive unless escape
  analysis makes that intentional. Returning `&local` is safe; returning a
  pointer into a reused buffer is not.
- Use `defer func() { ... }()` when the cleanup needs to read a named return or
  a variable that changes later.

## Type assertions and switches

Use the comma-ok form. A bare assertion panics on the wrong type.

```go
s, ok := v.(string)
if !ok {
	return fmt.Errorf("want string, got %T", v)
}
```

- Prefer a type switch when there are several cases.
- For errors, use `errors.AsType[T]`; do not assert an error to a concrete type
  by hand.
- `any` is an alias for `interface{}`. Use `any` at a boundary and convert to a
  concrete type immediately.
- Do not build an internal data model out of `map[string]any`.

## Embedding

- Embed to promote behavior, not to inherit data.
- Keep embedding shallow; a field named `Inner.Inner.Inner` is a design smell.
- An embedded type's methods become methods of the outer type. Make sure that
  is what the API means.
- Prefer a named field when the outer type does not want the full method set.

## Range

```go
for i := range 10 {
	_ = i
}

for v := range seq {
	_ = v
}
```

- Go creates a new loop variable per iteration. Do not copy the variable into a
  new one for a closure; that workaround is obsolete.
- Range over a nil channel blocks forever. Range over a closed channel drains
  the remaining values, then exits.
- Do not modify a map's keys while ranging over it.
- Use `slices.All`, `slices.Values`, `slices.Backward`, and `slices.Collect`
  when working with iterators.

## Bad to good

| Bad | Good |
| --- | --- |
| Returning `b[:10]` from a long-lived function | Return `bytes.Clone(b[:10])` |
| `var m map[string]int; m["k"] = 1` | `m := make(map[string]int)` before writing |
| `func F[T any](v T) bool { return v == zero }` | Constrain with `comparable` or a narrower interface |
| `s := v.(string)` on external input | `s, ok := v.(string)` and return an error when `!ok` |

## Verify

```bash
gofmt -l .
go vet ./...
go build ./...
go test ./...
```

Build with `go 1.27.x`. Generic methods require the 1.27 language version.

## Sources

- [The Go language specification](https://go.dev/ref/spec)
- [Effective Go](https://go.dev/doc/effective_go)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Generic Methods](https://go.dev/blog/generic-methods)
