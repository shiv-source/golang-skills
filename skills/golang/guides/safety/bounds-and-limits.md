# Bounds, Aliasing, and Limits

## Read this when

Checking narrowing conversions, integer overflow, binary parsing bounds,
aliasing/retention at API boundaries, cache growth, leaks, or untrusted input
limits.

**Version:** Go 1.27.x only. `runtime.AddCleanup` is Go 1.24+;
`crypto/rand.Text`/`os.Root` are Go 1.24+; `runtime/secret` is an experimental
Linux amd64/arm64 facility (Go 1.26+) enabled only with
`GOEXPERIMENT=runtimesecret` at build time.

## Hard rules

- Go checks slice and array bounds. Never bypass the check with `unsafe` on
  untrusted input.
- Check every narrowing conversion, bounds calculation, and size multiplication
  before it is used; `n * size` can wrap before allocation.
- Use `strconv.Atoi`/`ParseInt`/`ParseUint` for text, not a cast. Check lengths
  before fixed-size header reads.
- Bound every read from an untrusted source; prefer `io.LimitReader`,
  `http.MaxBytesReader`, checked `binary` decoding, and validated JSON. Bound
  nested JSON/decoder depth and total size; a single length field is not a trust
  boundary.
- Clone at a boundary: `append` and a subslice can share or retain a larger
  backing array; a substring can retain the whole string.
- A map is not safe for concurrent writes; guard it or use channels.
- Every goroutine has an owner, a cancellation path, and a wait; bound
  goroutines and queues. `sync.Mutex` has no timeout; use a context-aware
  semaphore or bounded `TryLock` backoff when acquisition must be abandoned.
- Use `runtime.AddCleanup` instead of `runtime.SetFinalizer` for new code and
  bound any global cache with a size limit and eviction policy. Cleanups run
  concurrently and are not guaranteed before exit; their cleanup/arg must not
  retain `ptr` (`AddCleanup` panics if `arg == ptr`).

## Bounds and conversions

```go
if n < 0 || n > math.MaxInt32 {
	return fmt.Errorf("value %d out of range", n)
}
v := int32(n)
```

- Check narrowing conversions explicitly; on 32-bit platforms `int` is 32 bits.
  Check `n <= math.MaxInt`/`MaxInt32` as appropriate and document the domain.
- Use `strconv.Atoi`/`ParseInt`/`ParseUint` for text, not a cast; check range
  errors and handle overflow.
- Check `len(b)` before reading a fixed-size header; use `io.ReadFull` and check
  `io.ErrUnexpectedEOF`.
- Use `binary.BigEndian.Uint32` on a checked slice, not a pointer cast.
- Watch for integer overflow in size calculations: `n * size` can wrap before
  the allocation; check `n > max/size` and use `int64`/`uint64` where needed.
- Bound nested JSON/decoder depth and total input size; a single length field is
  not a trust boundary. Reject negative/absurd dimensions before allocation.
- Use `io.LimitReader` and check for overflow; set `http.MaxBytesReader` on
  request bodies, `bufio.Scanner.Buffer` for long lines, and maximum upload,
  page, and batch sizes.

## Aliasing and retention

- `append` may reuse a backing array; clone at an API boundary with
  `slices.Clone(s)` before returning or storing caller-owned data.
- A subslice (`b[:n]`) keeps the entire backing array alive. Copy the small
  piece before returning it from a long-lived function:

```go
func head(b []byte) []byte {
	if len(b) > 10 {
		b = b[:10]
	}
	return bytes.Clone(b)
}
```

- A substring keeps the whole string alive. Use `strings.Clone` for a small
  piece of a large string.
- Copy a map or slice before handing it to a caller that may mutate it; document
  whether APIs take ownership.
- Returning `&local` is safe; escape analysis moves it to the heap. Do not
  return a pointer into a reused or shared buffer.
- A map is not safe for concurrent writes; guard it or use channels. Iteration
  order is unspecified; do not depend on it for tests or output.

## Races, leaks, caches, and input limits

- Run `go test -race ./...` on concurrent code; every goroutine has an owner, a
  cancellation path, and a wait.
- Bound the number of goroutines and the size of every queue; see
  `../concurrency/concurrency.md`.
- Use `runtime.AddCleanup` instead of `runtime.SetFinalizer` for new code. Do
  not retain a large object in a global cache without a size limit and an
  eviction policy.
- Set `GOMEMLIMIT` when the process has a hard memory budget; use
  `runtime/secret` only as the narrow experimental Linux facility for secrets
  (requires `GOEXPERIMENT=runtimesecret` at build time).
- `io.LimitReader` for a stream; `http.MaxBytesReader` for a request body;
  `bufio.Scanner.Buffer` for a long line; a maximum upload, page size, and batch
  size; a timeout on every network call.
- `sync.Mutex` has no timeout; use a context-aware semaphore or bounded
  `TryLock` backoff when acquisition must be abandoned.
- Test limits at `max-1`, `max`, and `max+1`, plus overflow inputs; fuzz every
  parser and add a negative test for every boundary.

## Checklist

- [ ] Narrowing conversions, bounds, header lengths, and size multiplication are
      checked before use; overflow inputs are tested.
- [ ] Untrusted streams/JSON/binary decoding are size- and depth-bounded; limits
      check overflow (`max+1`).
- [ ] Clone/copy rules are followed for slices, maps, substrings, and buffers;
      ownership is documented at API boundaries.
- [ ] Global caches have size limits/eviction; cleanup uses `AddCleanup`; memory
      limits are set where the process has a budget.
- [ ] Concurrent maps are guarded; goroutines/queues/timers and blocking
      acquisition are bounded.
- [ ] `go vet`, `-race`, `checkptr` (for unsafe), fuzz targets, and boundary
      tests pass.

## Related references

- Read `../security/trust-boundaries.md` for input validation, untrusted data,
  and resource limits.
- Read `../concurrency/concurrency.md` for goroutine ownership, bounded queues,
  and leak detection.

## Sources

- [Go memory model](https://go.dev/ref/mem)
- [`io`](https://pkg.go.dev/io)
- [`runtime.AddCleanup`](https://pkg.go.dev/runtime#AddCleanup)
- [`runtime` environment variables](https://pkg.go.dev/runtime#hdr-Environment_Variables)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
