# Values and Collections

## Read this when

Choosing receivers, handling nil/zero values, or working with slices, maps, strings, regular expressions, or struct
literals.

**Version:** Go 1.27.x. Promoted fields as struct-literal keys require Go 1.27.

## Hard rules

- Use a pointer receiver when the method mutates the value, when the value is large, or when consistency with the type's
  other methods requires it.
- Use a value receiver for a small immutable value, such as a `time.Time` wrapper or a two-field struct; do not mix
  receiver kinds without a reason.
- Returning `&local` is safe in Go: escape analysis moves it to the heap when it outlives the function. Do not return a
  pointer into a reused/shared buffer.
- Test slice emptiness with `len(s) == 0`, not `s == nil`; nil and empty slices range/append alike but differ in JSON
  and capacity.
- `append` may share a backing array and a subslice keeps it alive; clone at an API boundary with `slices.Clone` or copy
  the small piece you retain.
- A nil map reads/ranges safely and panics on write; initialize before storing.
- Strings are immutable UTF-8 bytes; indexing returns bytes, and a substring keeps the whole string alive.

## Values and pointers

- A method on a value receiver gets a copy. That is fine for small values and wrong for a struct with a mutex.
- A `nil` pointer is not an empty value. Return `(nil, ErrNotFound)` when absence is an error, and document when
  `nil, nil` is valid.
- Make the zero value useful when the type allows it:

```go
// Good: the zero value is ready.
var buf bytes.Buffer

// Good: a nil map is safe to read and range over.
var counts map[string]int
_ = counts["missing"]
```

A zero value that cannot work must be documented, and the constructor must produce a usable value. Do not make callers
remember a hidden `Init`.

## Slices and strings

- Use `nil` when the distinction matters for JSON (`null` versus `[]`) and document it. `encoding/json/v2` marshals nil
  slices as `[]`; v1 keeps `null`.
- Preallocate when the size is known: `make([]T, 0, n)`. Measure instead of assuming every slice needs manual
  preallocation.
- Use `slices.Contains`, `slices.Index`, `slices.Delete`, `slices.Concat`, and `slices.SortFunc` instead of hand-written
  loops. Compare with `slices.Equal`, never `==`.
- Use `strings.Builder` for repeated concatenation, `strings.Cut` for split-once, and `strings.CutLast`/`bytes.CutLast`
  (Go 1.27) for the last separator.
- Use `strings.EqualFold` for case-insensitive comparison and `TrimSpace`/`TrimPrefix`/`TrimSuffix` instead of manual
  slicing.
- Converting `[]byte` to `string` copies; do it at the boundary, not in a hot loop. `strings.Clone` a small piece when
  retaining a large string matters.

## Regular expressions

- Use `regexp` for genuinely regular patterns and prefer `strings` helpers (`Cut`, `Split`, `Contains`, `EqualFold`)
  when no pattern is needed. Go uses RE2 syntax (no lookaround assertions or backreferences), and matching runs in time
  linear in the input size.
- Compile once: package-level `regexp.MustCompile` for constant patterns, `regexp.Compile` for patterns from
  configuration or input. Compile at startup, not per request; a `*regexp.Regexp` is safe for concurrent use except for
  configuration methods such as `Longest`.
- Anchor deliberately: `^` and `$` match the start and end of text except in `(?m)` mode, while `\A` and `\z` always
  match text boundaries; `\b` is an ASCII word boundary.
- Quote literal text with `regexp.QuoteMeta` when building a pattern, and never embed untrusted input as pattern syntax
  without validation. `FindAll*` with `n >= 0` limits matches; bound input size and pattern complexity for user-supplied
  patterns.
- Check `Compile` errors and propagate them; do not call `MustCompile` on patterns from configuration, files, or
  requests.

## Maps

- Use comma-ok when absence matters:

```go
v, ok := m[key]
if !ok {
	// ...
}
```

- Use `clear(m)` to remove all entries and `maps.Clone` to copy.
- Map iteration order is unspecified. Deleting an entry not yet reached prevents it from being produced; entries added
  during iteration may or may not be produced. Do not rely on insertion/removal order.
- A map is not safe for concurrent writes. Guard it or use a channel that owns it; see
  `../concurrency/synchronization.md`.

## Struct literals

Go 1.27 allows a promoted field as a struct-literal key:

```go
type Habitat struct{ Burrow string }

type Gopher struct {
	Name string
	Habitat
}

g := Gopher{Name: "Gopher", Burrow: "Burrow #42"}
```

The key cannot traverse an embedded pointer field, and a literal cannot name both an embedded struct and a promoted
field inside it.

## Checklist

- [ ] Receivers match mutation, size, and consistency needs.
- [ ] Zero values are useful or explicitly initialized by constructors.
- [ ] Slice/map/string cloning and nil-vs-empty behavior are intentional.
- [ ] Collection operations use standard helpers and avoid retention leaks.
- [ ] Regular expressions are compiled once, anchored deliberately, bounded on untrusted input, and literal text uses
      `QuoteMeta`.
- [ ] Struct-literal promoted keys follow Go 1.27 restrictions.

## Related references

- Read `interfaces.md` for method sets and interface satisfaction.
- Read `../safety/bounds-and-limits.md` for aliasing, retention, and bounds checks.

## Sources

- [The Go language specification](https://go.dev/ref/spec)
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [`slices` package](https://pkg.go.dev/slices)
- [`maps` package](https://pkg.go.dev/maps)
- [`strings` package](https://pkg.go.dev/strings)
- [`regexp` package](https://pkg.go.dev/regexp)
- [`regexp/syntax` package](https://pkg.go.dev/regexp/syntax)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
