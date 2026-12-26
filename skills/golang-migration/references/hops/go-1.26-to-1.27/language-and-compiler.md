# Language and compiler: Go 1.26 to 1.27

## Read this when

Applying or reviewing language and compiler changes for the Go 1.26 → 1.27 hop: generic methods, struct literals,
inference, and compiler/linker changes. Read with `coverage.md` and the shared workflow.

**Version:** Hop `go-1.26-to-1.27`; source Go 1.26.x → destination Go **1.27.5** (verified 2026-12-26). Standalone.

## Hard rules

- Write the destination `go 1.27` line; a newer toolchain does not authorize Go 1.28 features, and `stdversion` failures
  belong in code, not a lowered `go` line.
- Optional language features (generic methods, promoted struct-literal keys, generalized inference) are non-blocking
  adoptions for new or changed code; do not mass-rewrite untouched code. Record adoption or deferral.
- Compiler/linker changes are recommended verification items for symbol tests, code-pointer comparisons, and macOS build
  settings; verify with `GOTOOLCHAIN=go1.27.5`.

## Generic methods (optional)

- A concrete method may declare its own type parameters (Go 1.27). Interface methods cannot declare type parameters, and
  a generic method cannot satisfy an interface method; when the operation must satisfy an interface contract, use a
  package-level generic function or a non-generic method instead.
- Instantiate generic methods explicitly or implicitly where the receiver/argument types determine the parameters. Adopt
  only in changed code; run `go test ./...` with `GOTOOLCHAIN=go1.27.5` and record the decision.

## Struct literals and inference (optional)

- Struct literal keys may be any valid field selector, including promoted fields of embedded structs. Adopt only where
  it improves clarity in changed code.
- Generalized function type inference allows a generic function to be assigned, converted, or passed where the target
  type determines type arguments. Test explicitly when inference is part of an API boundary; record decisions.

## Compiler and linker changes (recommended)

- Relative `//line` names resolve relative to the directive directory; closure names are simpler/stable. Symbol-name
  tests, code-pointer comparisons, profilers, and crash symbolizers may need updates—run them against representative
  builds.
- The linker's `-macos`/`-macsdk` defaults are macOS 13.0.0 / SDK 26.2.0. Verify any overridden macOS build flags,
  minimum deployment target, and signing/notarization steps; record results.

## Before and after

```go
// Partial: List is the application's concrete list type.
// Before (Go 1.26 source): mapping uses a package-level generic function only.
type List[E any] struct{ items []E }

func mapList[E, R any](items []E, f func(E) R) []R {
	out := make([]R, len(items))
	for i, v := range items {
		out[i] = f(v)
	}
	return out
}
```

```go
// Partial: List is the application's concrete list type.
// After (Go 1.27 destination): generic method on the concrete type; mapList keeps the same signature.
type List[E any] struct{ items []E }

func (l List[E]) Map[R any](f func(E) R) List[R] {
	out := make([]R, len(l.items))
	for i, v := range l.items {
		out[i] = f(v)
	}
	return List[R]{items: out}
}

func mapList[E, R any](items []E, f func(E) R) []R {
	return List[E]{items: items}.Map(f).items
}
```

## Checklist

- [ ] `go.mod` uses `go 1.27`; no Go 1.28 feature was introduced; `stdversion` failures fixed in code.
- [ ] Optional generic-method, promoted-field, and inference adoptions were limited to changed code or explicitly
      deferred with recorded decisions.
- [ ] Interface-contract code does not rely on a generic method satisfying an interface method.
- [ ] Symbol-name/code-pointer tests, profilers, and macOS build flags were verified on `go1.27.5`; results recorded.

## Related references

- Read `toolchain-and-modules.md` for destination toolchain pins, `go fix`, and `go mod` updates.
- Read `coverage.md` for the source ledger, action classes, and verification rows for this dimension.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.27 release blog](https://go.dev/blog/go1.27)
- [Generic methods](https://go.dev/blog/generic-methods)
- [Go source at go1.27.5](https://github.com/golang/go/tree/go1.27.5)
