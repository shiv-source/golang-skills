# Worker Pools, Leaks, and Testing

## Read this when

Building bounded fan-out/worker pools, deduplicating concurrent work, tracking goroutine/timer leaks, using `synctest`
for time-dependent concurrency, or verifying concurrency fixes with race/leak tooling.

**Version:** Go 1.27.x. `testing/synctest` is stable since Go 1.25 and adds `synctest.Sleep` in Go 1.27; `goroutineleak`
is GA in Go 1.27; `golang.org/x/sync/errgroup`/`singleflight`/`semaphore` are third-party.

## Hard rules

- Prefer `errgroup` with `SetLimit` for a bounded fan-out. It cancels siblings on the first error and returns that error
  from `Wait`.
- `errgroup.Go` and `WaitGroup.Go` do not recover panics. `WaitGroup.Go` requires its function not to panic; recover
  inside a worker when a panic must not crash the process.
- Use `golang.org/x/sync/singleflight` to deduplicate identical in-flight work, and `semaphore.Weighted` when the limit
  must be shared across subsystems.
- Close the results channel exactly once, after all senders are done. Preserve the first error; do not overwrite it with
  a later one. If order matters, collect by index rather than relying on completion order.
- Bound worker count, queue depth, batch size, and task lifetime; a pool without backpressure is an unbounded
  memory/goroutine risk.
- Run `go test -race ./...` on concurrent code. Do not use `time.Sleep` to synchronize a test; use channels or
  `testing/synctest`.
- Clean up every goroutine, ticker, timer, and background worker on success, error, and cancellation paths.

## Worker pools and shared limits

- `errgroup.SetLimit(n)` bounds concurrency; calling `Go` blocks when the limit is reached, applying backpressure to the
  producer. Size `n` from measured downstream capacity/CPU, not a magic constant.
- `errgroup.WithContext` cancels sibling work on first error; return the first error with context
  (`fmt.Errorf("item %d: %w", i, err)`) and ignore later errors. Preserve deterministic results by storing into
  preallocated `results[i]` or returning indexed results.
- `singleflight.Group.Do` returns shared result/error and reports whether the value was shared; cancel/context behavior
  matters—don't share a result across callers with different deadlines/permissions unless safe.
- `semaphore.Weighted.Acquire(ctx, n)` supports cancellation and weighted limits; release in `defer` on every path after
  a successful acquire. Do not acquire a semaphore while holding a mutex that another waiter needs.
- A bounded result channel + collector is fine for streaming results; close only from the sender/coordinator after all
  workers exit. Never close a channel from multiple workers.
- Bound the queue feeding workers (or let producers block on `errgroup.Go`); an unbounded input slice/channel defeats
  the pool limit.
- For long-running pools, stop on context cancellation, drain/reject pending work, wait with a deadline, and report
  dropped/backlog work.
- Tests: concurrency limit (observed max), first-error cancellation, ordered results, panic recovery, singleflight
  sharing, semaphore cancellation, and queue bounds.

## Leak shapes and prevention

Common leaks:

- An early return while goroutines are blocked sending on an unbuffered channel.
- A goroutine waiting on a context that is never canceled.
- A retained ticker/timer or channel whose owner never stops/releases it (unreferenced tickers/timers are GC-recoverable
  since Go 1.23).
- A send on a channel whose receiver has gone away.
- A lock held across a channel operation.
- A `range` over a channel that is never closed.
- A worker waiting on stdin/pipe after the parent exits.

Prevention:

- Give every goroutine a `ctx` and a `done` path; derive and call `defer cancel()`.
- `time.After` is fine for one-shot waits (GC recovers unreferenced timers since Go 1.23); use `NewTimer`/`Reset` when
  you must stop or reschedule. Since Go 1.23 timer channels are unbuffered and Go 1.27 removed `asynctimerchan`,
  `Stop`/`Reset` guarantee no stale values—do not drain `t.C` after them.
- Use `runtime.AddCleanup` rather than `runtime.SetFinalizer` for cleanup.
- Test the failure path, not only the success path; cancel and assert exit.
- Close result channels once from the owner; buffer or drain sends so early returns cannot strand senders.
- For child processes/connections, close descriptors on cancellation and bound `WaitDelay`/I/O waits.

## Diagnostics and verification

- `go test -race ./...` is mandatory for concurrent code; add `-count=100` for suspected races/leaks.
- The `goroutineleak` profile (GA in 1.27) reports goroutines permanently blocked on channels, blocking `select`, or
  `sync` primitives (`Mutex`, `RWMutex`, `WaitGroup`, `Cond`). It is available at `/debug/pprof/goroutineleak` when
  pprof is mounted.
- It does not detect goroutines blocked on network/file I/O, syscalls, or custom locks; GC reachability can hide a leak
  referenced by a global/runnable goroutine. Use it periodically and combine with `goleak`/`synctest` in tests.
- The regular goroutine profile shows what exists now; `goroutineleak` shows what can never finish.
- `runtime/trace.FlightRecorder` keeps the last few seconds of a trace and writes it on a trigger.
- `GOMAXPROCS` is container-aware by default. Do not override it without a measured reason.

## Testing with synctest

`testing/synctest` runs a test in an isolated bubble with a virtual clock.

```go
func TestRefreshTimeout(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ctx, cancel := context.WithTimeout(t.Context(), time.Second)
		defer cancel()

		done := make(chan error, 1)
		go func() { done <- slowRefresh(ctx) }()

		synctest.Wait()
		if err := <-done; !errors.Is(err, context.DeadlineExceeded) {
			t.Fatalf("got %v, want deadline exceeded", err)
		}
	})
}
```

- `synctest.Wait` blocks the caller until all other bubble goroutines are durably blocked; `synctest.Sleep(d)` is
  `time.Sleep(d)` plus `Wait`. Durable blocking is blocking channel ops/select on bubble channels, `sync.Cond.Wait`,
  `sync.WaitGroup.Wait` when `Add`/`Go` ran in the bubble, and `time.Sleep`; mutex locks, I/O, and syscalls are not
  durable.
- Inside a bubble, do not call `t.Run`, `t.Parallel`, or `t.Deadline`; cleanup runs inside the bubble before `Test`
  returns. Avoid real network I/O/external processes (use fake/in-memory transports) and avoid leaking goroutines.
- Use `synctest` for timers, context deadlines, and goroutine coordination; use `httptest.NewTestServer`/in-memory
  `net.Pipe` where network behavior is needed.
- Tests assert both value/error and goroutine exit; a leaked goroutine fails the bubble/deadlocks it or is caught by
  `goleak`.

## Checklist

- [ ] Fan-out uses `errgroup.SetLimit`/bounded pools with backpressure; worker count, queue/batch, and task lifetime are
      bounded and measured.
- [ ] First error is preserved; siblings cancel; results are ordered by index; result channels close exactly once.
- [ ] Panic recovery is explicit; singleflight/semaphore acquire/release is correct and cancellable.
- [ ] Every goroutine/ticker has a cancel/stop/cleanup path; timers use `NewTimer` only when stop/reset is needed and
      are not drained after `Stop`/`Reset`; tests cover failure and success paths.
- [ ] `-race`, `goleak`/`goroutineleak`, and `synctest` tests pass; I/O/syscall leaks are checked via dumps/timeouts.
- [ ] `synctest` bubbles avoid `t.Run`/`t.Parallel`/`t.Deadline`, real network, and external processes; timers/sleeps
      are deterministic.

## Related references

- Read `../testing/time-and-concurrency.md` for `synctest` semantics, deadlines, and deterministic crypto/test patterns.
- Read `../troubleshooting/hangs-leaks-and-deadlocks.md` for goroutine dumps, `goroutineleak`, and leak investigation.

## Sources

- [`sync` package](https://pkg.go.dev/sync)
- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [`golang.org/x/sync/errgroup`](https://pkg.go.dev/golang.org/x/sync/errgroup)
- [`golang.org/x/sync/singleflight`](https://pkg.go.dev/golang.org/x/sync/singleflight)
- [`golang.org/x/sync/semaphore`](https://pkg.go.dev/golang.org/x/sync/semaphore)
- [Goroutine Leak Profiles](https://go.dev/blog/goroutine-leak-profiles)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
