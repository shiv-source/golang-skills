# Memory Model

## Read this when

Reasoning about which writes another goroutine must observe, happens-before edges, data races, DRF-SC, package
initialization, goroutine creation or exit, channel/lock/atomic/`sync.Once` ordering, or incorrect-synchronization bugs.

**Version:** Go 1.27.x. Ordering guarantees follow [The Go Memory Model](https://go.dev/ref/mem), version of June
6, 2022.

## Hard rules

- Two goroutines accessing the same variable concurrently, where at least one access is a write, is a data race unless
  every access is atomic via `sync/atomic` or ordered by synchronization. Data races are errors; use `go test -race`.
- Establish every cross-goroutine handoff with an explicit happens-before edge: a channel operation, `sync`
  lock/`Once`/wait primitive, an atomic operation, or package initialization. Never rely on sleeps, scheduling, or "it
  works on my machine".
- A data-race-free program executes sequentially consistently (DRF-SC); a program with a data race has no such
  guarantee, even when one run looks correct.
- The exit of a goroutine is not guaranteed to be synchronized before any event in the program; wait for it on a channel
  or wait primitive before reading its writes.
- Never use plain flags for readiness, busy-waiting, or double-checked locking; observe readiness only through a
  synchronizing operation.
- Apply the API discipline in `synchronization.md` and `goroutines-and-channels.md`; this guide owns the ordering rules
  those APIs rely on.

## Happens-before

- `sequenced before` is the order within one goroutine defined by the language specification's control flow and
  expression evaluation order.
- `synchronized before` relates synchronizing memory operations: if a synchronizing read-like operation `r` observes the
  value written by a synchronizing write-like operation `w`, then `w` is synchronized before `r`. Synchronizing
  operations must admit an implicit total order consistent with sequencing and the values read and written.
- Read-like operations include ordinary reads, atomic reads, mutex locks, and channel receives. Write-like operations
  include ordinary writes, atomic writes, mutex unlocks, channel sends, and channel closes. An atomic compare-and-swap
  is both read-like and write-like.
- `happens before` is the transitive closure of `sequenced before` and `synchronized before`. It is the only ordering
  you may rely on between goroutines.
- An ordinary read `r` of variable `x` must observe a write `w` that happens before `r`; no other write `w'` to `x` may
  satisfy `w` happens before `w'` and `w'` happens before `r`. Without a happens-before edge, a concurrent conflicting
  access is a data race.
- A read-write data race is a read-like and a write-like access to `x`, at least one non-synchronizing, unordered by
  happens-before. A write-write data race is two write-like accesses to `x`, at least one non-synchronizing, unordered
  by happens-before.
- If a program has no read-write or write-write data races, every outcome is explained by some sequentially consistent
  interleaving of the goroutine executions (DRF-SC). Design and test for this guarantee.

## Synchronization sources

| Mechanism              | Ordering guarantee                                                                                                                                                                                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Package initialization | If package `p` imports package `q`, completion of `q`'s `init` functions happens before the start of any of `p`'s `init` functions. Completion of all `init` functions is synchronized before `main.main` starts.                                                       |
| Goroutine creation     | The `go` statement that starts a goroutine is synchronized before the start of the new goroutine's execution.                                                                                                                                                           |
| Goroutine destruction  | Exit is not guaranteed to be synchronized before any other event; synchronize explicitly before another goroutine relies on its writes.                                                                                                                                 |
| Channel communication  | A send on a channel is synchronized before the completion of the corresponding receive. Closing a channel is synchronized before a receive that returns the zero value because the channel is closed.                                                                   |
| Unbuffered channel     | A receive from an unbuffered channel is synchronized before the completion of the corresponding send.                                                                                                                                                                   |
| Buffered channel       | The kth receive from a channel of capacity C is synchronized before the completion of the (k+C)th send; this is why a buffered channel can act as a counting semaphore.                                                                                                 |
| Locks                  | For `n < m`, call `n` of `Unlock` on a `sync.Mutex` or `sync.RWMutex` is synchronized before call `m` of `Lock` returns. `RLock`/`RUnlock` have matching rules; successful `TryLock`/`TryRLock` act like `Lock`/`RLock`, and a failed call has no synchronizing effect. |
| Lazy initialization    | Completion of the single `f()` call from `once.Do(f)` is synchronized before any call of `once.Do(f)` returns.                                                                                                                                                          |
| Atomics                | If the effect of atomic operation `A` is observed by atomic operation `B`, `A` is synchronized before `B`; all atomic operations behave as if executed in a sequentially consistent order.                                                                              |
| Finalizers             | A `runtime.SetFinalizer(x, f)` call is synchronized before the finalization call `f(x)`.                                                                                                                                                                                |

- Program initialization runs in a single goroutine, but it may start other goroutines that run concurrently; the
  ordering above does not wait for those goroutines before `main.main` starts.
- Packages that expose their own synchronization abstractions must document the guarantees they make; do not assume
  ordering from an API that does not state it.

## Incorrect synchronization

- Racing programs are not sequentially consistent: a read may observe a concurrent write `w` without observing writes
  that happened before `w`. With independent `a = 1; b = 2` and `print(b); print(a)`, a run can print `2` then `0`.
- Polling a plain flag (`for !done {}`), double-checked locking on a plain pointer, or publishing a struct pointer
  before its fields are initialized is unsafe: observing the flag or pointer does not imply observing the earlier
  writes, and the loop may never observe the change.
- The fix is an explicit synchronization edge: send the value on a channel, guard it with a mutex, publish it via
  `sync.Once` or an atomic store, or wait for the owning goroutine before reading. Do not add sleeps; they hide the race
  rather than establish ordering.
- Under the memory model's implementation restrictions for racing programs, an implementation may report the race and
  halt (the race detector does), and a word-sized read must observe a value that was actually written and not
  overwritten. Multiword values such as interfaces, slices, maps, and strings may tear and corrupt memory. Never rely on
  this behavior.

## Compiler restrictions

- The memory model also restricts compilers: they must not introduce writes absent from the source, allow one read to
  observe multiple values, allow one write to write multiple values, move writes out of conditionals, assume loops
  terminate, or assume called functions return or avoid synchronization. Do not depend on a compiler turning a race into
  benign behavior.

## Checklist

- [ ] Each shared variable has one documented synchronization discipline: channel, lock, atomic, or ownership by one
      goroutine.
- [ ] Each cross-goroutine handoff has an explicit happens-before edge; no sleeps, busy-waits, or plain readiness flags.
- [ ] Goroutine exit is observed through a channel or wait primitive before a reader depends on its writes.
- [ ] Atomics are used as synchronizing operations with no mixed atomic and non-atomic access.
- [ ] `go test -race` and `go vet` pass; no race is dismissed as harmless or compiler-dependent.

## Related references

- Read `synchronization.md` for mutex, `WaitGroup.Go`, `Once`, typed atomic, and `sync.Map` API discipline.
- Read `goroutines-and-channels.md` for goroutine ownership, channel patterns, and channel-closing rules.

## Sources

- [The Go Memory Model](https://go.dev/ref/mem) (June 6, 2022 version)
- [`sync` package](https://pkg.go.dev/sync)
- [`sync/atomic` package](https://pkg.go.dev/sync/atomic)
- [`runtime.SetFinalizer`](https://pkg.go.dev/runtime#SetFinalizer)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
