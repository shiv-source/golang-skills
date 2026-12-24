# Type and Memory Safety

## Read this when

Using `any`, `reflect`, `unsafe`, cgo, binary parsing, or reviewing a public
boundary.

**Version:** Go 1.27.x only. `runtime.AddCleanup` is Go 1.24+;
`crypto/rand.Text` and `os.Root` are Go 1.24+; `runtime/secret` is an
experimental Linux amd64/arm64 facility (Go 1.26+).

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
- Bound every read from an untrusted source; prefer `io.LimitReader`,
  `http.MaxBytesReader`, checked `binary` decoding, and validated JSON.

## Scope

Go is memory-safe unless you leave safe Go. These rules cover the exits: `any`,
reflection, `unsafe`, cgo, and data races. They do not ban those tools; they
require a boundary, a reason, and a test. They cover hand-written first-party
code, not generated or vendored code.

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
- Do not use reflection in a hot loop; cache type information or generate code.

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
- Prefer `encoding/binary`, `math/bits`, or a safe copy before pointer
  arithmetic.

## Cgo

- Isolate cgo in one package. Do not spread `import "C"` through the codebase.
- Follow the cgo pointer-passing rules: Go code may pass a Go pointer to C only
  if the memory it points to contains no Go pointers. C must not keep a Go
  pointer after the call returns.
- `runtime.Pinner` is only for the narrow case where C must retain a Go pointer
  beyond the call under cgo rules; passing a Go pointer for the duration of a
  call does not require pinning. `Unpin` when C no longer retains it.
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
- Bound nested JSON/decoder depth and total input size; a single length field
  is not a trust boundary.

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
  return a pointer into a reused or shared buffer.
- A map is not safe for concurrent writes; guard it or use channels.

## Races, leaks, and input limits

- Run `go test -race ./...` on concurrent code.
- Every goroutine has an owner, a cancellation path, and a wait.
- Bound the number of goroutines and the size of every queue.
- Use `runtime.AddCleanup` instead of `runtime.SetFinalizer` for new code.
- Do not retain a large object in a global cache without a size limit and an
  eviction policy.
- Set `GOMEMLIMIT` when the process has a hard memory budget; use
  `runtime/secret` only as the narrow experimental Linux facility for secrets.
- `io.LimitReader` for a stream; `http.MaxBytesReader` for a request body;
  `bufio.Scanner.Buffer` for a long line; a maximum upload, page size, and batch
  size; a timeout on every network call. `sync.Mutex` has no timeout; use a
  context-aware semaphore or bounded `TryLock` backoff when acquisition must be
  abandoned.

## Bad to good

```go
// Bad: unchecked assertion, reflection panic, unchecked cast, unbounded read.
func decode(v any, n int64, b []byte) ([]byte, int32) {
	_ = v.(string)
	rv := reflect.ValueOf(v)
	_ = rv.Interface().(string)
	data, _ := io.ReadAll(bytes.NewReader(b))
	return data, int32(n)
}
```

```go
// Good: checked assertions, explicit bounds, and a typed result.
func decode(v any, n int64, r io.Reader) ([]byte, int32, error) {
	s, ok := v.(string)
	if !ok {
		return nil, 0, fmt.Errorf("want string, got %T", v)
	}
	if n < 0 || n > math.MaxInt32 {
		return nil, 0, fmt.Errorf("value %d out of range", n)
	}
	const maxBytes = 1 << 20
	data, err := io.ReadAll(io.LimitReader(r, maxBytes+1))
	if err != nil {
		return nil, 0, fmt.Errorf("read %s: %w", s, err)
	}
	if len(data) > maxBytes {
		return nil, 0, fmt.Errorf("input exceeds %d bytes", maxBytes)
	}
	return data, int32(n), nil
}
```

## Verify

```bash
go vet ./...
go test -race ./...
go test -gcflags=all=-d=checkptr=2 ./...
```

Add a fuzz target for every parser and a negative test for every boundary.

## Related references

- Read `../security/security.md` for trust boundaries, crypto, and secret handling.
- Read `../os-and-files/os-and-files.md` for path confinement, permissions, and bounded file I/O.

## Sources

- [Go memory model](https://go.dev/ref/mem)
- [`unsafe`](https://pkg.go.dev/unsafe)
- [cgo pointer passing](https://pkg.go.dev/cmd/cgo#hdr-Passing_pointers)
- [`runtime.Pinner`](https://pkg.go.dev/runtime#Pinner)
- [`runtime.AddCleanup`](https://pkg.go.dev/runtime#AddCleanup)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
