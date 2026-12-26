# Synchronization

## Read this when

Protecting shared state with mutexes/RWMutex, choosing lazy initialization, using typed atomics, deciding on `sync.Map`,
handling lock acquisition cancellation, or validating with the race detector.

**Version:** Go 1.27.x. `sync.WaitGroup.Go` is Go 1.25+; `sync.OnceValue`/ `OnceValues`/`OnceFunc` are Go 1.21+; typed
`atomic.Int64`/`atomic.Pointer[T]` are modern replacements for `atomic.Value` and `unsafe` casts.

## Hard rules

- Use `sync.Mutex` to protect state. Keep the critical section small; never hold a lock across I/O, a channel operation,
  or a call that can block.
- Use `sync.RWMutex` only after measuring read contention. It is not automatically faster.
- Use `sync.WaitGroup.Go` instead of `Add` plus a closure; `f` must not panic and `WaitGroup` must not be copied after
  first use.
- Use `sync.OnceValue` or `sync.OnceValues` for lazy initialization; do not hand-roll double-checked locking.
- Use typed atomics (`atomic.Int64`, `atomic.Pointer[T]`) instead of `atomic.Value` and `unsafe.Pointer` casts. Never
  mix atomic and non-atomic access to the same variable.
- Use `sync.Map` only for the measured cases it is designed for: append-only maps or disjoint key sets. A plain map plus
  a mutex is usually clearer.
- `sync.Mutex` has no timeout; use a context-aware semaphore/channel or bounded `TryLock` backoff only when acquisition
  must be abandoned.
- The happens-before guarantees behind these primitives live in `memory-model.md`; this guide owns API discipline.

## Mutex and RWMutex discipline

- A mutex protects an invariant, not a list of fields; document the invariant and keep all reads/writes under the same
  lock (or atomic) discipline.
- Zero-value `sync.Mutex`/`sync.RWMutex` is ready to use; never copy a mutex after use (copylocks vet catches most
  cases). Don't return structs containing locks by value.
- Keep critical sections free of I/O, network calls, channel sends, logging with side effects, and calls back into user
  code; release before blocking.
- Avoid recursive locking: Go mutexes are not reentrant and self-deadlock. Use a single lock owner or split state so one
  path locks at most once.
- Establish a global lock order if multiple locks are required; never acquire a second lock while holding a first unless
  the order is documented and tested.
- `RWMutex`: readers exclude writers; when a writer is waiting, new readers block so the writer is not starved
  indefinitely. Recursive read-locking is prohibited, and a read lock cannot be upgraded to a write lock (deadlock);
  measure contention before choosing it.
- `TryLock` reports whether it acquired; it is rare and often a symptom of a design issue. Do not use it as a polling
  loop without backoff/cancellation; prefer a bounded channel/semaphore for cancellable waits.
- `sync.Cond` waits have no context/timeout; prefer channels/context-aware semaphores for cancelable waits. `Cond.Wait`
  must be paired with the same lock, and broadcast/signal must happen under the lock when required.
- Prefer immutable values, per-request state, channels, or `sync/atomic` for simple counters/flags; do not share mutable
  maps/slices without guarding.

## WaitGroup, Once, atomics, and sync.Map

- `sync.WaitGroup.Go` is the preferred API:

```go
var wg sync.WaitGroup
for _, it := range items {
	wg.Go(func() {
		process(it)
	})
}
wg.Wait()
```

- `WaitGroup.Go` calls `Add` and starts the goroutine; the function must not panic (use a recover wrapper if a worker
  can panic). Do not copy a WaitGroup. On an empty WaitGroup, `Go` must happen before `Wait`; on a non-empty group, `Go`
  may happen at any time (including from a task). Reusing a WaitGroup for a new set requires all previous `Wait` calls
  to return first.
- `sync.OnceValue`/`OnceValues` return functions that run once and are safe for concurrent callers. If `f` panics, the
  returned function panics with the same value on every call; use `OnceFunc` when you need a side-effect once fn.
- Typed atomics (`atomic.Int64`, `atomic.Bool`, `atomic.Pointer[T]`) should be zero-value ready and not copied; use
  `Store`/`Load`/`Add`/`CompareAndSwap` and document the happens-before relation. Do not use atomics for multi-field
  invariants that need a lock.
- `sync.Map` is optimized for write-once/append-only or disjoint-key workloads; most maps are better as `map[K]V`
  guarded by a mutex. Range over `sync.Map` is not a consistent snapshot; do not build correctness on iteration order.
- Maps/slices are safe for concurrent reads only when no goroutine writes; concurrent map writes panic. Guard or copy at
  boundaries.

## Verification

- Run `go test -race ./...` on every shared-state change; `go vet ./...` catches copied locks and common misuse. Repeat
  with `-count=100` for suspected races.
- The race detector only sees executed interleavings; add targeted tests for concurrent readers/writers, cancellation,
  and lock-order paths.
- Do not use `runtime.Gosched`/sleeps to "fix" races; fix ownership or synchronization.
- Fuzz/benchmark contended paths when performance is claimed; measure before changing mutex/RWMutex/atomic choices.

## Checklist

- [ ] Each shared invariant has one documented lock/atomic discipline; critical sections are small and contain no
      I/O/channel/blocking calls.
- [ ] Mutexes/WaitGroups/atomics are not copied after use; zero values and initialization are correct; lock order is
      documented/tested.
- [ ] `RWMutex`/`TryLock`/`Cond` use is measured and cancellable where required; no recursive locking or upgrade
      deadlocks.
- [ ] Lazy init uses `sync.OnceValue`/`OnceValues`/`OnceFunc`; panics are understood.
- [ ] Typed atomics are used without mixed non-atomic access; `sync.Map` is limited to measured append-only/disjoint
      cases.
- [ ] `go vet`, `-race`, and targeted concurrency tests pass.

## Related references

- Read `../context/context.md` for cancellation and context-aware concurrency.
- Read `worker-pools-and-leaks.md` for leak diagnostics, contention testing, and `synctest` verification.

## Sources

- [`sync` package](https://pkg.go.dev/sync)
- [`sync/atomic` package](https://pkg.go.dev/sync/atomic)
- [Go memory model](https://go.dev/ref/mem)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
