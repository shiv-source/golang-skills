# Unsafe and Cgo

## Read this when

Considering `unsafe`, reviewing pointer arithmetic or zero-copy slices, writing
a cgo wrapper, passing Go pointers to C, or deciding whether cgo is required.

**Version:** Go 1.27.x only. `runtime.Pinner` is available in modern Go;
`checkptr` is a compiler debug flag (`-gcflags=all=-d=checkptr=2`) that
instruments unsafe pointer conversions; checks run at execution time. Verify
cgo/platform behavior on the target toolchain and OS.

## Hard rules

- `unsafe` is allowed only when a measured need cannot be met in safe Go, such
  as a zero-copy boundary in a proven hot path or a syscall wrapper.
- Isolate `unsafe` in one small package with a documented invariant and a test
  that exercises the boundary, including empty and misaligned cases.
- Convert `unsafe.Pointer` to `uintptr` and back in one expression; never store
  a `uintptr` in a variable, struct, map, or C memory. Keep the original Go
  object reachable across syscalls/C calls with `runtime.KeepAlive` when the
  compiler cannot see the use.
- Do not add `//go:linkname`, and do not use deprecated `reflect.SliceHeader` or
  `reflect.StringHeader`.
- `unsafe.String`/`unsafe.Slice` do not copy bytes: the backing memory must stay
  valid and unmodified while the derived value is used. A derived
  string/slice keeps a reachable Go-heap backing object alive, but for C/mmap/raw
  memory keep the source storage valid and unmodified for the derived value's
  lifetime.
- Never use `unsafe` to bypass a bounds check on untrusted input. Prefer
  `encoding/binary`, `math/bits`, or a safe copy before pointer arithmetic.
- Isolate cgo in one package. Follow the cgo pointer-passing rules: Go code may
  pass a Go pointer to C only if the memory it points to contains no Go
  pointers; C must not keep a Go pointer after the call returns.
- Define who frees C memory; never use cgo to call a C function that has a
  standard-library equivalent unless measured and isolated.

## Unsafe rules and verification

- Keep the unsafe surface tiny: convert to safe types at the boundary and expose
  a safe API whose invariants the package tests.
- Check alignment, length, and integer overflow before constructing a slice or
  pointer; never derive a length from untrusted input.
- Use `unsafe.String`/`unsafe.Slice` only with storage that stays valid and
  unmodified while the derived value is used; document the owner. For non-Go
  memory (C/mmap/raw buffers), keep the source storage alive independently of
  the Go value; `unsafe.StringData`/`SliceData` pointers must not outlive their
  backing storage or be modified through.
- `reflect.SliceHeader`/`StringHeader` are deprecated and easy to misuse; use
  `unsafe.Slice`/`unsafe.String` or safe copies instead.
- Run `go test -gcflags=all=-d=checkptr=2 ./...` on the package. `checkptr`
  catches many invalid pointer conversions, but not all of them.
- Test on race-enabled builds and with boundary sizes (zero, one, max, misaligned
  offsets); fuzz any parser that uses unsafe manipulation.
- Measure before keeping unsafe: benchmark the safe version and the unsafe
  version; if the gain is noise, delete the unsafe code.

## Cgo pointer passing and lifetime

- Go code may pass a Go pointer to C only if the memory it points to contains no
  Go pointers. C must not keep a Go pointer after the call returns.
- `runtime.Pinner` is only for the narrow case where C must retain a Go pointer
  beyond the call under cgo rules; passing a Go pointer for the duration of a
  call does not require pinning. The `Pinner` must remain reachable for as long
  as C retains the pinned pointer; call `Unpin` when C no longer retains it.
- Use `cgo.Handle` to give C an opaque handle to a Go value instead of a raw
  pointer; delete handles when done so they do not leak.
- Do not store Go pointers in C global state or long-lived C structs; pass
  copies/handles and pin only when the documented rules require it.
- Define ownership for every allocation crossing the boundary: `C.malloc`
  needs a matching `C.free`; `C.CString` needs `C.free`; double free is a crash
  and missing free is a leak. Use wrappers with `defer` cleanup.
- Respect platform ABI/type widths and calling conventions; avoid assuming C
  `int` equals Go `int` or that struct layouts match. Use explicit C types and
  generated bindings where possible.
- Do not call C from hot paths without measuring overhead; cgo calls are
  expensive and can interact with scheduler/stack growth.

## Build, portability, and tests

- Prefer `CGO_ENABLED=0` for a portable static binary. If cgo is required, test
  with `-race` and the relevant sanitizer where available.
- Do not use cgo to call a C function that has a standard-library equivalent;
  wrap only what is missing and document the platform support matrix.
- Guard platform-specific files with `//go:build` constraints and test compile
  failures on unsupported targets.
- Isolate unsafe/cgo helpers in internal packages and forbid their import outside
  the approved boundary (lint rule or review check).
- Log/return errors from C failures without exposing raw pointers or secrets;
  tests cover allocation failure, invalid UTF-8/bytes, and cleanup on error.
- Verify with `go vet ./...`, `go test -race ./...`, and
  `go test -gcflags=all=-d=checkptr=2 ./...`; run sanitizer builds where the
  platform supports them.

## Checklist

- [ ] `unsafe` has a measured reason, one isolated package, documented
      invariants, and boundary tests.
- [ ] No `//go:linkname`, no `SliceHeader`/`StringHeader`, no bounds bypass on
      untrusted input; derived strings/slices respect backing-storage
      validity/immutability and non-Go lifetime rules.
- [ ] `checkptr=2`, race tests, and boundary/fuzz tests run on every unsafe
      package.
- [ ] Cgo follows pointer-passing rules, uses `Pinner`/`cgo.Handle` only for
      their narrow cases, and has explicit allocation/free ownership.
- [ ] Platform build constraints, ABI/type widths, and static-build preference
      are handled and tested.
- [ ] Unsafe/cgo helpers are isolated and their imports are restricted.

## Related references

- Read `../security/security.md` for trust boundaries, crypto, and secret handling.
- Read `../performance/performance.md` for measurement, profiling, and when
  optimization is justified.

## Sources

- [`unsafe`](https://pkg.go.dev/unsafe)
- [cgo pointer passing](https://pkg.go.dev/cmd/cgo#hdr-Passing_pointers)
- [`runtime.Pinner`](https://pkg.go.dev/runtime#Pinner)
- [`cgo.Handle`](https://pkg.go.dev/runtime/cgo#Handle)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
