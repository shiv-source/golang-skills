# Concurrency

## Read this when

Any goroutine, channel, lock, or background job.

**Version:** Go 1.27.x. `sync.WaitGroup.Go` is Go 1.25+; `testing/synctest` is
stable since Go 1.25 and adds `synctest.Sleep` in Go 1.27; `goroutineleak` is GA
in Go 1.27.

## Hard rules

- Every goroutine has an owner, a cancellation path, and a wait. An unbounded
  `go` per item is a denial-of-service risk.
- Closing a channel is the sender's job, exactly once, after the last send.
- Never hold a lock across I/O, a channel operation, or a call that can block.
- Use `sync.WaitGroup.Go`, not `Add` plus a closure; `f` passed to `Go` must not
  panic. Use `errgroup` with `SetLimit` for a bounded fan-out that returns an
  error.
- A goroutine that outlives its caller is a leak until proven otherwise; the
  race detector and `goroutineleak` profile are evidence, not a license to
  ignore ownership.

## Goroutines

Every goroutine needs an owner and a termination path.

- Do not start a goroutine in a request path without a way to cancel and wait
  for it.
- Pass the caller's context. A goroutine that ignores cancellation can outlive
  the request and leak.
- Recover at the goroutine boundary so one panic does not take down the process
  silently, or document why the panic is allowed to crash.
- Bound the number of goroutines. An unbounded `go` per item is a denial-of-
  service risk.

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
- A worker that returns early after sending on an unbuffered channel can strand
  senders; make the result channel buffered to the item count or drain it with a
  cancellation-aware collector.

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
- `errgroup.Go` and `WaitGroup.Go` do not recover panics. `WaitGroup.Go`
  requires its function not to panic; recover inside a worker when a panic must
  not crash the process.
- Use `golang.org/x/sync/singleflight` to deduplicate identical in-flight work,
  and `semaphore.Weighted` when the limit must be shared across subsystems.
- Close the results channel exactly once, after all senders are done.
- Preserve the first error; do not overwrite it with a later one.
- If order matters, collect by index rather than relying on completion order.

## Leaks and diagnostics

Common leaks:

- An early return while goroutines are blocked sending on an unbuffered
  channel.
- A goroutine waiting on a context that is never canceled.
- A ticker or timer that is never stopped.
- A send on a channel whose receiver has gone away.
- A lock held across a channel operation.
- A `range` over a channel that is never closed.

Prevention:

- Give every goroutine a `ctx` and a `done` path.
- Use `defer cancel()`.
- Use `time.NewTimer` and `Reset` in a loop, not `time.After`.
- Use `runtime.AddCleanup` rather than `runtime.SetFinalizer` for cleanup.
- Test the failure path, not only the success path.

Diagnostics:

- `go test -race ./...` is mandatory for concurrent code.
- The `goroutineleak` profile (GA in 1.27) reports goroutines permanently
  blocked on channels, blocking `select`, or `sync` primitives (`Mutex`,
  `RWMutex`, `WaitGroup`, `Cond`). It is available at
  `/debug/pprof/goroutineleak` when pprof is mounted.
- It does not detect goroutines blocked on network/file I/O, syscalls, or custom
  locks; GC reachability can hide a leak referenced by a global/runnable
  goroutine. Use it periodically and combine with `goleak`/`synctest` in tests.
- The regular goroutine profile shows what exists now; `goroutineleak` shows
  what can never finish.
- `runtime/trace.FlightRecorder` keeps the last few seconds of a trace and
  writes it on a trigger.
- `GOMAXPROCS` is container-aware by default. Do not override it without a
  measured reason.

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

- `synctest.Wait` blocks until other goroutines in the bubble are durably
  blocked; `synctest.Sleep(d)` is `time.Sleep(d)` plus `Wait`.
- Inside a bubble, do not call `t.Run`, `t.Parallel`, or `t.Deadline`; use fake
  network/`httptest.NewTestServer` rather than real I/O; cleanup runs inside the
  bubble.
- Do not use `time.Sleep` to synchronize a concurrent test. It is slow and
  flaky.

## Bad to good

```go
// Bad: unbounded fan-out and an early return that strands senders forever.
type Result struct {
	Value int
	Err   error
}

func processAll(ctx context.Context, items []int) ([]int, error) {
	ch := make(chan Result)
	for _, item := range items {
		go func() {
			v, err := process(ctx, item)
			ch <- Result{Value: v, Err: err}
		}()
	}
	results := make([]int, 0, len(items))
	for range items {
		r := <-ch
		if r.Err != nil {
			return nil, r.Err // remaining senders block on unbuffered ch
		}
		results = append(results, r.Value)
	}
	return results, nil
}
```

```go
// Good: bounded workers, cancellation, one wait, and one result per index.
func processAll(ctx context.Context, items []int) ([]int, error) {
	g, ctx := errgroup.WithContext(ctx)
	g.SetLimit(8)
	results := make([]int, len(items))
	for i, item := range items {
		g.Go(func() error {
			v, err := process(ctx, item)
			if err != nil {
				return fmt.Errorf("process item %d: %w", i, err)
			}
			results[i] = v
			return nil
		})
	}
	if err := g.Wait(); err != nil {
		return nil, err
	}
	return results, nil
}
```

## Verify

```bash
go vet ./...
go test -race ./...
go test -count=100 ./...   # for a suspected race or leak
```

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
