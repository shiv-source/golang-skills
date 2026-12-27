# Types and Reflection

## Read this when

Modeling domain values, deciding where `any` is acceptable, using type assertions/switches, validating at a boundary, or
using `reflect` in a serializer, framework, or test helper.

**Version:** Go 1.27.x only. `errors.AsType` is Go 1.26+; use typed `reflect` APIs and check current package docs on
pkg.go.dev.

## Hard rules

- Use the most specific type that expresses the value; do not model a domain object as `map[string]any`.
- `any` is acceptable only at a serialization boundary, a plugin boundary, or a generic container. Convert it to a
  concrete type immediately.
- Use comma-ok assertions (`v, ok := x.(T)`) on input you did not construct; a bare assertion panics on the wrong type.
  Prefer a type switch for several cases.
- Prefer generics and constraints over reflection for routine code. Do not return `any` or `interface{}` from an
  exported function.
- Validate at the boundary: length, range, enum membership, and required fields. For errors use `errors.AsType[T]`; for
  JSON decode into a struct.
- Use `reflect` only at a true boundary, such as a serializer or test helper, and check `Value.IsValid`, `Kind`, and
  `CanInterface` before calling `Interface()`; check `CanSet` before `Set`.
- Never use reflection in a hot loop; cache type information or generate code.

## Type safety

```go
type UserID string
type Status int

const (
	StatusUnknown Status = iota
	StatusActive
	StatusInactive
)

type User struct {
	ID     UserID
	Status Status
}
```

- Strong named types prevent accidental ID/status swaps and make invalid states visible. Provide parsing/validation
  functions for external text (`UserID` from a request, `Status` from a DB value) instead of casting.
- `any` is acceptable at a serialization boundary, a plugin boundary, or a generic container. Convert it to a concrete
  type immediately.
- Use the comma-ok assertion; prefer a type switch for several cases. Treat unexpected types as errors with the dynamic
  type in the message (not on untrusted paths where type names leak).
- For errors, use `errors.AsType[T]`; for JSON, decode into a struct.
- Prefer generics and constraints over reflection for routine code. Generic containers should still expose concrete
  methods and validate invariants at construction.
- Validate at the boundary: length, range, enum membership, and required fields. Do not let a zero value silently mean
  "unset" if the domain requires an explicit choice; validate enumerations against the allowed set.
- Keep constructors validating and zero values useful where possible; see `../style-and-design/style-and-design.md`.

## Reflection

- Prefer a typed struct or a generic function. Use `reflect` only at a true boundary, such as a serializer or a test
  helper.
- Check `Value.IsValid`, `Kind`, and `CanInterface` before calling `Interface()`; it panics on an unexported field. A
  nil interface yields the zero (invalid) `Value`; a typed nil pointer yields a valid `Value` with
  `Kind() == reflect.Ptr` and `IsNil() == true`.
- Check `CanSet` before `Set`; a value obtained from an unexported field is not settable.
- `IsNil` only works for chan, func, interface, map, pointer, and slice kinds; calling it on other kinds panics. Check
  `Kind` first.
- Handle pointers/interfaces carefully: dereference only when the kind supports it and nil-check before `Elem` when nil
  is possible. Guard against cyclic structures in recursive walkers.
- Do not use reflection in a hot loop; cache `reflect.Type` metadata or generate code. Cache keys must be safe for
  concurrent use and bounded.
- Do not use reflection to bypass unexported/private invariants or to fabricate values that constructors would reject.

## Bad to good

```go
// Partial: callers pass app-supplied values; reflect/errors imports are assumed.
// Bad: reflection panics on nil, wrong kind, or a missing field.
func name(v any) (string, error) {
	rv := reflect.ValueOf(v)
	return rv.Elem().FieldByName("Name").String(), nil
}
```

```go
// Partial: callers pass app-supplied values; reflect/errors imports are assumed.
// Good: check validity, kind, nilability, and field presence before using it.
func name(v any) (string, error) {
	rv := reflect.ValueOf(v)
	if !rv.IsValid() || rv.Kind() != reflect.Pointer || rv.IsNil() {
		return "", errors.New("want a non-nil pointer")
	}
	rv = rv.Elem()
	if rv.Kind() != reflect.Struct {
		return "", errors.New("want a pointer to a struct")
	}
	field := rv.FieldByName("Name")
	if !field.IsValid() || field.Kind() != reflect.String || !field.CanInterface() {
		return "", errors.New("missing Name string field")
	}
	return field.String(), nil
}
```

## Checklist

- [ ] Domain values use strong types; `any` appears only at real boundaries and is converted immediately.
- [ ] Assertions use comma-ok/type switches; exported APIs avoid returning `any`; parsing/validation covers range, enum,
      and required fields.
- [ ] Reflection is isolated at a true boundary and checks validity, kind, nilability, `CanInterface`, and `CanSet`
      before use.
- [ ] Reflection metadata is cached with bounded concurrency-safe keys or replaced with generics/code generation.
- [ ] Errors use `errors.AsType`; JSON decodes into structs; invalid input produces errors, not panics.
- [ ] Tests cover nil/wrong-kind/wrong-type inputs and boundary validation.

## Related references

- Read `../security/trust-boundaries.md` for untrusted input and boundary validation rules.
- Read `../language-and-idioms/interfaces.md` for interface/type seams and consumer-side contracts.

## Sources

- [`reflect`](https://pkg.go.dev/reflect)
- [`errors.AsType`](https://pkg.go.dev/errors#AsType)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go language specification: type assertions](https://go.dev/ref/spec#Type_assertions)
- [Go memory model](https://go.dev/ref/mem)
