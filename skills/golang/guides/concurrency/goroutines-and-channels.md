# Goroutines and Channels

## Read this when

Starting/owning goroutines, passing data over channels, choosing buffering, closing channels, using
`select`/cancellation, or handling panics in goroutines. Pool/fan-out mechanics are owned by
`worker-pools-and-leaks.md`.

**Version:** Go 1.27.x. `sync.WaitGroup.Go` is Go 1.25+; `testing/synctest` is stable since Go 1.25. The example uses
`golang.org/x/sync/errgroup` as a bounded-fan-out illustration; pool rules live in `worker-pools-and-leaks.md`.

## Hard rules

- Every goroutine has an owner, a cancellation path, and a wait. An unbounded `go` per item is a denial-of-service risk.
- Pass the caller's context. A goroutine that ignores cancellation can outlive the request and leak.
- Recover at the goroutine boundary so one panic does not take down the process silently, or document why the panic is
  allowed to crash. `WaitGroup.Go` and `errgroup.Go` do not recover panics.
- Bound the number of goroutines and every queue/channel buffer; reject or apply backpressure instead of spawning
  unboundedly.
- Closing a channel is the sender's job, exactly once, after the last send. Never close a receive-only channel or close
  from the receiver.
- A nil channel blocks forever. A send on a closed channel panics. Use `select` with `ctx.Done()` so send/receive can be
  abandoned.
- Do not leave a sender stranded on an unbuffered channel after an early return; buffer results to the item count or
  drain with cancellation.

## Goroutines

- Do not start a goroutine in a request path without a way to cancel and wait for it; tie lifetime to the request/task
  context.
- Recover at the goroutine boundary, log the panic/stack once, and surface an error through a channel/errgroup if the
  caller must know. Never swallow panics silently or return a zero value as success.
- Bound the number of goroutines with a bounded pool/semaphore or bulkhead; an unbounded `go` per item/connection is a
  denial-of-service risk. See `worker-pools-and-leaks.md` for `errgroup`/shared limits and pool sizing.
- Keep goroutine work short or checkpoint cancellation; long CPU loops should check `ctx.Err()` or process bounded
  batches.
- Do not copy values containing locks/channels/atomic state into goroutines; pass pointers or immutable inputs and
  return results through owned channels.
- Record the owner/wait path in comments/tests; every spawn should have a test that cancels and asserts it exits.

```go
// Minimal bounded-fan-out illustration; pool rules are in worker-pools-and-leaks.md.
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

- An unbuffered channel synchronizes sender and receiver. A buffered channel decouples them; choose the buffer for a
  reason, not by habit.
- Closing is the sender's job. Never close a receive-only channel, and never close a channel from the receiver. Only the
  sender knows when no more sends will occur; closing twice panics.
- Prefer directional channel parameters (`<-chan T`, `chan<- T`) to make ownership explicit. The sender closes;
  receivers range until close/cancel.
- A nil channel blocks forever (useful to disable a `select` case); a send on a closed channel panics. Initialize
  channels before starting users.
- Use `select` with `ctx.Done()` so a send or receive can be abandoned. A `default` is correct only when the operation
  is genuinely optional; a `default` in a loop can spin the CPU.
- A worker that returns early after sending on an unbuffered channel can strand senders; make the result channel
  buffered to the item count or drain it with a cancellation-aware collector.
- `time.After` is fine for one-shot waits: since Go 1.23 unreferenced timers are GC-recoverable. Use
  `time.NewTimer`/`Reset` only when you must stop or reschedule; Go 1.27 removed `asynctimerchan`, so timer channels are
  unbuffered and `Stop`/`Reset` guarantee no stale values.
- Do not use a channel as a queue without a bound; a slow consumer must apply backpressure or be disconnected, not grow
  memory without limit.

```go
select {
case ch <- result:
case <-ctx.Done():
	return ctx.Err()
}
```

## Cancellation and goroutine lifecycle

- Derive child contexts from the caller (`context.WithCancel`/`WithTimeout`), call `cancel` on every path, and wait for
  all goroutines before returning.
- Use `sync.WaitGroup.Go` for fire-and-forget batches only when the function cannot panic and cancellation is handled
  inside; `WaitGroup.Go` does not recover panics.
- For result collection, close the results channel exactly once after all senders finish; the collector should select on
  `ctx.Done()` and not block forever on a missing close.
- For `errgroup`/fan-out limits, first-error propagation, ordered results, and worker-pool sizing, follow
  `worker-pools-and-leaks.md`.
- Avoid `time.Sleep` coordination; use channels/context/`synctest` in tests.
- Test cancellation, slow consumer, channel close/strand behavior, and goroutine exit/leaks; run `go test -race ./...`.

## Bad to good

```go
// Partial: Result and process are app-supplied.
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
// Partial: Result and process are app-supplied.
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

## Checklist

- [ ] Every goroutine has an owner, context cancellation path, wait, and bounded count; panics are recovered/logged or
      deliberately allowed.
- [ ] Channel ownership/close is sender-only, exactly once, after the last send; nil/closed channel hazards are handled.
- [ ] Buffers are sized with a reason; unbuffered sends cannot strand workers on early return; slow consumers apply
      backpressure.
- [ ] `select` always includes cancellation for potentially blocking operations; loops avoid spinning `default` and
      leaking timers.
- [ ] Fan-out cancels siblings, preserves the first error, preserves order where needed, and closes results once.
- [ ] Tests cover cancellation, first-error, slow consumer, bounds, and goroutine exit; `-race` passes.

## Related references

- Read `../context/context.md` for cancellation, deadlines, and propagation.
- Read `worker-pools-and-leaks.md` for worker-pool patterns, leak diagnostics, and `synctest` verification.

## Sources

- [`sync` package](https://pkg.go.dev/sync)
- [Go Code Review Comments: Goroutine Lifetimes](https://go.dev/wiki/CodeReviewComments#goroutine-lifetimes)
- [`golang.org/x/sync/errgroup`](https://pkg.go.dev/golang.org/x/sync/errgroup)
- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
