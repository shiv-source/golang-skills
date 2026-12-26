# Language and Idioms

## Read this when

Writing ordinary Go code: values, receivers, collections, generics, iterators, closures, interface method sets,
embedding, type assertions, and core language mechanics.

**Version:** Go 1.27.x only. Generic methods, promoted-field literal keys, and generalized function inference require Go
1.27.

## Hard rules

- A value receiver copies; never give a struct with a mutex a value receiver, and never mix receiver kinds without a
  reason.
- Clone at an API boundary: `append` may share a backing array and `s[:n]` keeps the whole array alive.
- A nil map is safe to read and panics on write; initialize it before storing.
- Constrain a type parameter with the smallest interface that supports the operations; prefer a concrete type or a small
  interface when it is clearer.
- Use comma-ok assertions and type switches on input you did not construct; see `interfaces.md`.
- Ranging over an iterator stops when `yield` returns false; honor that immediately and release resources with `defer`.
  Never write to an iterator's shared state after yielding.

## Route this topic

| Task or need                                                                        | Read                                                   |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Values/pointers, receivers, zero values, slices, maps, strings, struct-literal keys | [values-and-collections.md](values-and-collections.md) |
| Type parameters, constraints, inference, generic methods, method expressions        | [generics.md](generics.md)                             |
| `iter.Seq`, range-over-func, yield/early stop, `iter.Pull`, iterator helpers        | [iterators-and-range.md](iterators-and-range.md)       |
| Defer timing, closures, loop variables, range over channels/maps                    | [defer-and-closures.md](defer-and-closures.md)         |
| Interfaces, method sets, embedding, assertions, consumer seams                      | [interfaces.md](interfaces.md)                         |

Load the hub plus one leaf; add a second only for a cross-layer review.

## Related references

- Read `../design-patterns/design-patterns.md` for composition, options, and extension seams.
- Read `../modern-go/modern-go.md` for Go 1.27 language changes and migration.

## Sources

- [The Go language specification](https://go.dev/ref/spec)
- [Effective Go](https://go.dev/doc/effective_go)
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
