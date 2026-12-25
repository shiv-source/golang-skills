# Object Lifetime and Cleanup

## Read this when

Using `runtime.AddCleanup`, finalizers, weak pointers, `runtime.KeepAlive`,
`runtime.Pinner`, or fixing use-after-free/lifetime bugs.

**Version:** Go 1.27.x. `runtime.AddCleanup` and `weak` are available; compare
`runtime.SetFinalizer` only for existing code.

## Hard rules

- Cleanup is for reclaiming resources when the caller forgot; it is not a
  correctness mechanism. Close files, connections, and handles explicitly on
  every path.
- Use `runtime.AddCleanup` for new cleanup hooks. `cleanup` and `arg` must not
  retain `ptr`, or the object will never be collected; `AddCleanup` panics if
  `arg == ptr`.
- Cleanups run concurrently in separate goroutines and are not guaranteed
  before process exit. Make them idempotent, non-blocking, and safe with
  concurrent user code.
- `runtime.KeepAlive(x)` marks `x` reachable until that point. Use it when
  passing a pointer to a syscall, C, or another callback whose lifetime the
  compiler cannot see; keep the call after the last use.
- A `runtime.Pinner` must stay reachable for as long as C retains a pinned Go
  pointer. Pin only for the documented cgo case and `Unpin` when done.
- `weak.Pointer[T]` does not keep its object alive; `Value()` may return nil at
  any time after the last strong reference disappears. Check nil on every use.

## Cleanup and finalizers

```go
type File struct {
	fd int
}

func newFile(fd int) *File {
	f := &File{fd: fd}
	runtime.AddCleanup(f, func(fd int) {
		_ = syscall.Close(fd)
	}, fd)
	return f
}
```

- Do not capture the object itself in the cleanup closure or arg. Capture only
  the underlying resource identifier.
- A cleanup must not assume it runs on the allocating goroutine, at shutdown,
  or exactly once in a deterministic order.
- Finalizers delay reclamation, run serially, and can resurrect objects; do
  not add new finalizers. If migrating, keep cleanup separate from the
  finalizer until verified.
- Zero-size objects and package-level allocations may never get cleanup
  hooks; explicit `Close` is required for those resource owners.

## Weak pointers and reachability

- Use `weak.Make(ptr)` for caches/canonicalization where an entry must not
  keep a large object alive. Recheck `Value()` before dereferencing and avoid
  relying on reclamation timing in tests.
- `KeepAlive` is a liveness barrier, not a lock. It does not synchronize data
  access and does not replace a `sync.WaitGroup` or channel wait.
- For unsafe pointer arithmetic, keep the original Go pointer live across the
  conversion and any call that uses the derived pointer
  (`unsafe-and-cgo.md`).
- `Pinner.Unpin` unpins all objects pinned by that Pinner; do not share a
  Pinner across unrelated ownership domains without a clear lifecycle.

## Verification

- Test nil/cleaned weak values, explicit close, cleanup under concurrent
  allocation, and shutdown paths. Do not assert exact GC timing; stress with
  `GOGC` variations if lifetime is critical.
- Run `go test -race ./...` and `go test -gcflags=all=-d=checkptr=2 ./...` for
  unsafe/cgo paths.
- Review every `KeepAlive`, `AddCleanup`, `weak`, and `Pinner` call for an
  owner and a lifetime argument.

## Checklist

- [ ] Explicit close remains the primary resource path; cleanup is a backstop.
- [ ] Cleanup closures do not retain the owning object and tolerate concurrent
      execution/process exit.
- [ ] `KeepAlive` covers calls whose reachability the compiler cannot see.
- [ ] Weak values are nil-checked; no test depends on GC timing.
- [ ] Pinner ownership, reachability, and `Unpin` are documented.

## Related references

- Read `unsafe-and-cgo.md` for pointer conversion, cgo, and `Pinner` rules.
- Read `../os-and-files/file-io-and-atomicity.md` for explicit file close and durability.

## Sources

- [`runtime.AddCleanup`](https://pkg.go.dev/runtime#AddCleanup)
- [`runtime.KeepAlive`](https://pkg.go.dev/runtime#KeepAlive)
- [`runtime.Pinner`](https://pkg.go.dev/runtime#Pinner)
- [`weak` package](https://pkg.go.dev/weak)
