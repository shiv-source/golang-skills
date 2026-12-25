# Type and Memory Safety

## Read this when

Using `any`, `reflect`, `unsafe`, cgo, binary parsing, or reviewing a public
boundary.

**Version:** Go 1.27.x only. `runtime.AddCleanup` is Go 1.24+;
`crypto/rand.Text` and `os.Root` are Go 1.24+; `runtime/secret` is an
experimental Linux amd64/arm64 facility (Go 1.26+) enabled only with
`GOEXPERIMENT=runtimesecret` at build time.

## Hard rules

- Scope: Go is memory-safe unless you leave safe Go (`any`, reflection,
  `unsafe`, cgo, data races). These rules require a boundary, a reason, and a
  test for hand-written first-party code, not generated or vendored code.
- Use the most specific type; `any` only at a serialization, plugin, or generic
  boundary, converted to a concrete type immediately.
- Reflect only at a true boundary, and check `IsValid`, `Kind`, and
  `CanInterface` before calling `Interface()`.
- `unsafe` only for a measured need that safe Go cannot meet, isolated in one
  package with a documented invariant and a `checkptr` test.
- Check every narrowing conversion, bounds calculation, and size multiplication
  before it is used.
- Clone at a boundary: `append` and a subslice can share or retain a larger
  backing array.
- Bound every read from an untrusted source; prefer `io.LimitReader`,
  `http.MaxBytesReader`, checked `binary` decoding, and validated JSON.

## Route this topic

| Task or need                                                                                           | Read                                             |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| Strong types, `any` boundaries, assertions, `reflect`, generics/validation, Bad/Good                   | [type-and-reflection.md](type-and-reflection.md) |
| `unsafe`, pointer/lifetime rules, `checkptr`, cgo pointer passing, `Pinner`/`Handle`, memory ownership | [unsafe-and-cgo.md](unsafe-and-cgo.md)           |
| Bounds/conversions, integer overflow, decoder depth, aliasing/retention, races, caches, input limits   | [bounds-and-limits.md](bounds-and-limits.md)     |
| `AddCleanup`, finalizers, `KeepAlive`, weak pointers, `Pinner` lifetime                                | [object-lifetime.md](object-lifetime.md)         |

Load the hub plus one leaf; add a second leaf only for a cross-layer review.

## Related references

- Read `../security/security.md` for trust boundaries, crypto, and secret
  handling.
- Read `../os-and-files/os-and-files.md` for path confinement, permissions, and
  bounded file I/O.

## Sources

- [Go memory model](https://go.dev/ref/mem)
- [`unsafe`](https://pkg.go.dev/unsafe)
- [cgo pointer passing](https://pkg.go.dev/cmd/cgo#hdr-Passing_pointers)
- [`runtime.Pinner`](https://pkg.go.dev/runtime#Pinner)
- [`runtime.AddCleanup`](https://pkg.go.dev/runtime#AddCleanup)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
