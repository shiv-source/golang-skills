# Concurrency

## Read this when

Any goroutine, channel, lock, background job, or happens-before/data-race question.

**Version:** Go 1.27.x. `sync.WaitGroup.Go` is Go 1.25+; `testing/synctest` is stable since Go 1.25 and adds
`synctest.Sleep` in Go 1.27; `goroutineleak` is GA in Go 1.27.

## Hard rules

- Every goroutine has an owner, a cancellation path, and a wait. An unbounded `go` per item is a denial-of-service risk.
- Closing a channel is the sender's job, exactly once, after the last send.
- Never hold a lock across I/O, a channel operation, or a call that can block.
- Use `sync.WaitGroup.Go`, not `Add` plus a closure; `f` passed to `Go` must not panic. Use `errgroup` with `SetLimit`
  for a bounded fan-out that returns an error.
- A goroutine that outlives its caller is a leak until proven otherwise; the race detector and `goroutineleak` profile
  are evidence, not a license to ignore ownership.
- Bound every queue, worker count, and request/task lifetime; pass the caller's context and cancel timers/tickers when
  done.
- Protect shared state with a consistent lock/atomic discipline; never copy a mutex/WaitGroup after use and never mix
  atomic and non-atomic access.

## Route this topic

| Task or need                                                                                                            | Read                                                     |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Happens-before, data races, DRF-SC, initialization/goroutine lifecycle, channel/lock/atomic/`Once` ordering             | [memory-model.md](memory-model.md)                       |
| Goroutine ownership/cancel/recover, channels/select/close, Bad/Good                                                     | [goroutines-and-channels.md](goroutines-and-channels.md) |
| Mutex/RWMutex, critical sections, `WaitGroup.Go`, `Once`, typed atomics, `sync.Map`, race detection                     | [synchronization.md](synchronization.md)                 |
| `errgroup`/`SetLimit` fan-out, singleflight/semaphore, result ordering, leak shapes/diagnostics, synctest, verification | [worker-pools-and-leaks.md](worker-pools-and-leaks.md)   |

Load the hub plus one leaf; add a second leaf only for a cross-layer review.

## Related references

- Read `../context/context.md` for cancellation, deadlines, and propagating context.
- Read `../testing/testing.md` for synctest, race tests, and goroutine leak tests.

## Sources

- [`sync` package](https://pkg.go.dev/sync)
- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [Goroutine Leak Profiles](https://go.dev/blog/goroutine-leak-profiles)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go memory model](https://go.dev/ref/mem)
- [Go Code Review Comments: Goroutine Lifetimes](https://go.dev/wiki/CodeReviewComments#goroutine-lifetimes)
