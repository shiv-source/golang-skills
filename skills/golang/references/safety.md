# Type and Memory Safety

## Read this when

Using `any`, `reflect`, `unsafe`, cgo, binary parsing, or reviewing a public
boundary.

**Version:** Go 1.27.x only.

## Hard rules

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

## Scope

Go is memory-safe unless you leave safe Go. These rules cover the exits: `any`,
reflection, `unsafe`, cgo, and data races. They do not ban those tools; they
require a boundary, a reason, and a test.

## Type safety

Use the most specific type that expresses the value.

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

- Do not model a domain object as `map[string]any`.
- `any` is acceptable at a serialization boundary, a plugin boundary, or a
  generic container. Convert it to a concrete type immediately.
- Use the comma-ok assertion:

```go
s, ok := v.(string)
if !ok {
	return fmt.Errorf("want string, got %T", v)
}
```

- A bare assertion (`v.(string)`) panics on the wrong type. Do not use it on
  input you did not construct.
- Prefer a type switch for several cases.
- For errors, use `errors.AsType[T]`; for JSON, decode into a struct.
- Prefer generics and constraints over reflection for routine code.
- Do not return `any` or `interface{}` from an exported function.
- Validate at the boundary: length, range, enum membership, and required
  fields.

## Reflection

- Prefer a typed struct or a generic function. Use `reflect` only at a true
  boundary, such as a serializer or a test helper.
- Check `Value.IsValid`, `Kind`, and `CanInterface` before calling
  `Interface()`; it panics on an unexported field.
- Check `CanSet` before `Set`; a value obtained from an unexported field is not
  settable.
- `IsNil` only works for chan, func, interface, map, pointer, and slice kinds.
- Do not use reflection in a hot loop; cache the type information or generate
  code.

## Unsafe

`unsafe` is allowed only when a measured need cannot be met in safe Go, such as
a zero-copy boundary in a proven hot path or a syscall wrapper.

Rules:

- Isolate it in one small package with a documented invariant.
- Add a test that exercises the boundary, including the empty and misaligned
  cases.
- Do not add `//go:linkname`.
- Do not use `reflect.SliceHeader` or `reflect.StringHeader`; they are
  deprecated and easy to misuse.
- `unsafe.String`, `unsafe.StringData`, `unsafe.Slice`, and `unsafe.SliceData`
  do not extend a value's lifetime. Keep the original alive for as long as the
  derived value is used.
- Never use `unsafe` to bypass a bounds check on untrusted input.
- Run `go test -gcflags=all=-d=checkptr=2 ./...` on the package. `checkptr`
  catches many invalid pointer conversions, but not all of them.
- Prefer `encoding/binary`, `math/bits`, or a safe copy before reaching for
  pointer arithmetic.

## Cgo

- Isolate cgo in one package. Do not spread `import "C"` through the codebase.
- Follow the cgo pointer-passing rules: Go code may pass a Go pointer to C only
  if the memory it points to contains no Go pointers. C must not keep a Go
  pointer after the call returns.
- Use `runtime.Pinner` when a Go pointer must be passed to C for a
  bounded period, and `Unpin` when done.
- Use `cgo.Handle` to give C an opaque handle to a Go value instead of a raw
  pointer.
- Define who frees C memory. A `C.malloc` without a matching `C.free` is a
  leak; a double free is a crash.
- Prefer `CGO_ENABLED=0` for a portable static binary. If cgo is required, test
  with `-race` and the relevant sanitizer where available.
- Do not use cgo to call a C function that has a standard-library equivalent.

## Bounds and conversions

- Go checks slice and array bounds. Never bypass the check with `unsafe` on
  untrusted input.
- Check every narrowing conversion:

```go
if n < 0 || n > math.MaxInt32 {
	return fmt.Errorf("value %d out of range", n)
}
v := int32(n)
```

- Use `strconv.Atoi`/`ParseInt`/`ParseUint` for text, not a cast.
- Check `len(b)` before reading a fixed-size header.
- Use `binary.BigEndian.Uint32` on a checked slice, not a pointer cast.
- Watch for integer overflow in size calculations: `n * size` can wrap before
  the allocation.

## Aliasing and retention

- `append` may reuse a backing array. Clone at an API boundary:
  `slices.Clone(s)`.
- A subslice (`b[:n]`) keeps the entire backing array alive. Copy the small
  piece before returning it from a long-lived function:

```go
func head(b []byte) []byte {
	return bytes.Clone(b[:10])
}
```

- A substring keeps the whole string alive. Use `strings.Clone` for a small
  piece of a large string.
- Copy a map or slice before handing it to a caller that may mutate it.
- Returning `&local` is safe; escape analysis moves it to the heap. Do not
  return a pointer into a reused or shared buffer, and do not assume a loop
  variable's address identifies the iteration.

## Races and leaks

- Run `go test -race ./...` on concurrent code.
- Every goroutine has an owner, a cancellation path, and a wait.
- Bound the number of goroutines and the size of every queue.
- Use `runtime.AddCleanup` instead of `runtime.SetFinalizer` for new code.
- Do not retain a large object in a global cache without a size limit and an
  eviction policy.
- Set `GOMEMLIMIT` when the process has a hard memory budget.

## Input limits

- `io.LimitReader` for a stream.
- `http.MaxBytesReader` for a request body.
- `bufio.Scanner.Buffer` for a long line.
- A maximum JSON size and nesting depth.
- A maximum upload, page size, and batch size.
- A timeout on every network call. `sync.Mutex` has no timeout; use a
  context-aware semaphore (`golang.org/x/sync/semaphore`) or `TryLock` with a
  bounded backoff when lock acquisition must be abandoned.

## Bad to good

| Bad | Good |
| --- | --- |
| `reflect.Value.Interface()` without `CanInterface` | Check `IsValid`, `Kind`, and `CanInterface` first |
| A Go pointer kept by C after the call returns | `runtime.Pinner` for a bounded period, or `cgo.Handle` |
| `int32(n)` without a range check | Check `n` against the `math` bounds first |
| Returning `b[:10]` from a long-lived function | Return `bytes.Clone(b[:10])` |

## Verify

```bash
go vet ./...
go test -race ./...
go test -gcflags=all=-d=checkptr=2 ./...
```

Add a fuzz target for every parser and a negative test for every boundary.

## Sources

- [Go memory model](https://go.dev/ref/mem)
- [`unsafe`](https://pkg.go.dev/unsafe)
- [cgo pointer passing](https://pkg.go.dev/cmd/cgo#hdr-Passing_pointers)
- [`runtime.Pinner`](https://pkg.go.dev/runtime#Pinner)
- [`runtime.AddCleanup`](https://pkg.go.dev/runtime#AddCleanup)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
