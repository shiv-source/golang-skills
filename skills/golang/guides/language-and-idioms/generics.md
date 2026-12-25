# Generics

## Read this when

Writing generic functions/types, choosing constraints, using generic methods or
method expressions, or deciding whether generics are warranted.

**Version:** Go 1.27.x. Generic methods require Go 1.27; generic type aliases
are available since Go 1.24.

## Hard rules

- Use a type parameter only when the algorithm is the same across types and the
  constraint is meaningful; prefer a concrete type or a small interface when
  clear.
- Constrain with the smallest interface (`cmp.Ordered`, `~int`, method set);
  don't use generics for two short functions or reflection over a type
  parameter.
- `comparable` supports `==`/`!=` only; use `cmp.Ordered` or an ordered type set
  (`~int | ~string`) when `<` is required.
- Use a type set when the operation is valid for several underlying types; do
  not use `any` and assert inside.
- Zero value is `var zero T`; do not require a constructor or reflection just to
  obtain it.
- Never make a type parameter satisfy behavior you can express with a small
  interface; generics do not replace polymorphism at a runtime boundary.

## Constraints and type sets

```go
func Sum[T ~int | ~int64 | ~float64](values []T) T {
	var total T
	for _, v := range values {
		total += v
	}
	return total
}
```

- Use `~` when the operation works on defined types with the same underlying
  type; omit it when only the exact named type should satisfy the constraint.
- Do not embed `comparable` in an interface intended as a constraint with type
  set operations unless every type is comparable; `comparable` is not a type set
  you can iterate.
- Keep constraints public only when users need them; unexported constraints are
  fine for internal helpers.

## Generic methods and inference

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

var f func(List[int], func(int) string) List[string] = List[int].Map[string]
```

- Interface methods cannot declare type parameters, and a generic method cannot
  implement an interface method. Use a generic function or a separate interface
  instead.
- A method expression can turn a generic method into a function when a function
  value is needed.
- Go 1.27 infers type arguments when a generic function is assigned, converted,
  or sent to a matching function type; check inference failures with explicit
  instantiation when the error message is unclear.
- Keep generic APIs small and test with at least two concrete types, including a
  defined type and a pointer/interface edge where relevant.

## Checklist

- [ ] Generics remove real duplication rather than adding abstraction for two
      short functions.
- [ ] Constraint is minimal and matches `==` vs ordered operations.
- [ ] Type-set elements and `~` are intentional.
- [ ] Generic methods do not attempt to satisfy interfaces or use type
      parameters on interface methods.
- [ ] Tests cover multiple concrete types and zero values.

## Related references

- Read `iterators-and-range.md` for `iter.Seq` and generic iterator helpers.
- Read `../interfaces/interfaces.md` for interface constraints and method sets.

## Sources

- [Go generics tutorial](https://go.dev/doc/tutorial/generics)
- [The Go language specification: Type parameters](https://go.dev/ref/spec#Type_parameter_declarations)
- [Generic Methods](https://go.dev/blog/generic-methods)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
