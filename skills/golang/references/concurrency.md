# Concurrency

## Read this when

Any goroutine, channel, lock, or background job.

**Version:** Go 1.27.x only.

## Hard rules

- Every goroutine has an owner, a cancellation path, and a wait. An unbounded
  `go` per item is a denial-of-service risk.
- Closing a channel is the sender's job, exactly once, after the last send.
- Never hold a lock across I/O, a channel operation, or a call that can block.
- Use `sync.WaitGroup.Go`, not `Add` plus a closure; use `errgroup` with
  `SetLimit` for a bounded fan-out.
- A goroutine that outlives its caller is a leak until the race detector and
  the `goroutineleak` profile say otherwise.

## Goroutines

Every goroutine needs an owner and a termination path.

- Do not start a goroutine in a request path without a way to cancel and wait
  for it.
- Pass the caller's context. A goroutine that ignores cancellation can outlive
  the request and leak.
- Recover at the goroutine boundary so one panic does not take down the process
  silently.
- Bound the number of goroutines. An unbounded `go` per item is a
  denial-of-service risk.

```go
func (s *Service) Refresh(ctx context.Context, ids []string) error {
	g, ctx := errgroup.WithContext(ctx)
	g.SetLimit(8)
	for _, id := range ids {
		g.Go(func() error {
			return s.refreshOne(ctx, id)
		})
	}
	return g.Wait()
}
```

## Channels

- An unbuffered channel synchronizes sender and receiver. A buffered channel
  decouples them; choose the buffer for a reason, not by habit.
- Closing is the sender's job. Never close a receive-only channel, and never
  close a channel from the receiver.
- A nil channel blocks forever. A send on a closed channel panics.
- Use `select` with `ctx.Done()` so a send or receive can be abandoned.
- Use `default` only when the operation is genuinely optional. A `default` in a
  loop can spin the CPU.

```go
select {
case ch <- result:
case <-ctx.Done():
	return ctx.Err()
}
```

## Synchronization

- Use `sync.Mutex` to protect state. Keep the critical section small; never
  hold a lock across I/O or a channel send.
- Use `sync.RWMutex` only after measuring read contention. It is not
  automatically faster.
- Use `sync.WaitGroup.Go` instead of `Add` plus a closure:

```go
var wg sync.WaitGroup
for _, it := range items {
	wg.Go(func() {
		process(it)
	})
}
wg.Wait()
```

- Use `sync.OnceValue` or `sync.OnceValues` for lazy initialization.
- Use typed atomics (`atomic.Int64`, `atomic.Pointer[T]`) instead of
  `atomic.Value` and `unsafe.Pointer` casts.
- Use `sync.Map` only for the measured cases it is designed for: append-only
  maps or disjoint key sets. A plain map plus a mutex is usually clearer.

## Worker pools

- Prefer `errgroup` with `SetLimit` for a bounded fan-out. It cancels siblings
  on the first error and returns that error from `Wait`.
- `errgroup.Go` and `WaitGroup.Go` do not recover a panic. Recover inside the
  worker if a panic must not crash the process.
- Use `golang.org/x/sync/singleflight` to deduplicate identical in-flight work,
  and `semaphore.Weighted` when the limit must be shared across subsystems.
- Close the results channel exactly once, after all senders are done.
- Preserve the first error; do not overwrite it with a later one.
- If order matters, collect by index rather than relying on completion order.

## Leaks

Common leaks:

- An early return while goroutines are blocked sending on an unbuffered
  channel.
- A goroutine waiting on a context that is never canceled.
- A ticker or timer that is never stopped.
- A send on a channel whose receiver has gone away.
- A lock held across a channel operation.

Prevention:

- Give every goroutine a `ctx` and a `done` path.
- Use `defer cancel()`.
- Use `time.NewTimer` and `Reset` in a loop, not `time.After`.
- Use `runtime.AddCleanup` rather than `runtime.SetFinalizer` for cleanup.
- Test the failure path, not only the success path.

## Testing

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

- `synctest.Wait` blocks until the other goroutines in the bubble are durably
  blocked.
- `synctest.Sleep` (1.27) advances the virtual clock without a real sleep.
- Do not use `time.Sleep` to synchronize a concurrent test. It is slow and
  flaky.

## Diagnostics

- `go test -race ./...` is mandatory for concurrent code.
- The `goroutineleak` profile (GA in 1.27) reports goroutines blocked on a
  concurrency primitive that can never unblock. It is available at
  `/debug/pprof/goroutineleak` when pprof is mounted.
- `runtime/trace.FlightRecorder` keeps the last few seconds of a trace
  and writes it on a trigger.
- The goroutine profile shows what exists now; the leak profile shows what can
  never finish.
- `GOMAXPROCS` is container-aware by default. Do not override it without a
  measured reason.

## Bad to good

| Bad | Good |
| --- | --- |
| `go func() { ch <- v }()` with no cancel path | A worker that selects on `ch <- v` and `<-ctx.Done()` |
| `wg.Add(1)` plus `go func() { defer wg.Done(); work() }()` | `wg.Go(func() { work() })` |
| `mu.Lock()` held across a database or HTTP call | Copy the value, `Unlock`, then make the call |
| `for _, id := range ids { go fetch(ctx, id) }` | `errgroup` with `SetLimit` and the caller's context |

## Verify

```bash
go vet ./...
go test -race ./...
go test -count=100 ./...   # for a suspected race or leak
```

## Sources

- [`sync` package](https://pkg.go.dev/sync)
- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go memory model](https://go.dev/ref/mem)
