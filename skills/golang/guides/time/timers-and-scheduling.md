# Timers and Scheduling

## Read this when

Writing timeouts, tickers, retries, backoff, periodic jobs, cron-like
schedules, or graceful shutdown for time-driven work.

**Version:** Go 1.27.x. Unreferenced timers are garbage-collected since
Go 1.23; `testing/synctest` and `synctest.Sleep` provide deterministic time
testing.

## Hard rules

- Use `context.WithTimeout`/`WithDeadline` for request and operation budgets;
  use timers only for local waits and scheduling.
- Stop every ticker; stop or reset timers deliberately. Do not create a new
  ticker in a loop without stopping the previous one.
- Do not use `time.Sleep` in a loop to poll; select on a context, ticker, or
  event channel. If a delay is required, make it interruptible by context.
- Periodic jobs must prevent overlap or explicitly allow bounded overlap;
  a slow run must not silently build a queue of runs.
- Every scheduled job has an owner, timeout, cancellation path, attempt
  budget, idempotency rule, and observable outcome.
- Background work must not inherit a request context; derive a bounded
  context and propagate shutdown separately.

## Timers and tickers

```go
func waitFor(ctx context.Context, d time.Duration) error {
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return nil
	}
}
```

- For one-shot waits, `time.After` is GC-recoverable since Go 1.23; use
  `NewTimer` when you need to stop or reset it.
- Reset requires stopping and draining according to the timer state; prefer
  `NewTimer` when the lifecycle is not obvious. Do not drain after `Stop`
  when the Go 1.23+ semantics guarantee no stale value.
- Create a ticker once per loop, `defer ticker.Stop()`, and select on
  `ticker.C`, `ctx.Done()`, and the work channel. Never call `time.Tick` in a
  long-lived function.
- `time.AfterFunc` runs in its own goroutine; stop it when the owner exits and
  do not capture request-scoped state without a lifetime owner.

## Retries, backoff, and schedules

- Backoff uses exponential growth with jitter, a total deadline, and a capped
  attempt count; honor `Retry-After` when the protocol provides it.
- Retry only operations that are safe or idempotent; deduplicate with an
  idempotency key when the downstream can observe duplicates.
- Cron-like schedules need an explicit timezone, overlap policy, missed-run
  policy, and distributed leader/lease rule when multiple replicas run.
  In-process tickers are not distributed schedulers.
- Keep scheduling logic separate from job execution; tests should exercise
  due-time selection, shutdown, and overlap without sleeping.
- Use `synctest` to advance time deterministically. `synctest.Sleep` waits on
  the fake clock; real I/O outside the bubble requires a separate test.

## Shutdown and observability

- Stop accepting new scheduled work during shutdown, cancel in-flight work
  with a bounded grace period, and wait for owned goroutines.
- Emit job name, attempt, duration, result, and retry reason; never log
  payloads or secrets. Alert on missed schedules and growing queue depth.
- Test cancellation during backoff, ticker stop, duplicate tick, slow job
  overlap, and shutdown while a job is running.

## Checklist

- [ ] Every timer/ticker is stopped; no ticker is created repeatedly in a loop.
- [ ] Wait loops select on context; no production `time.Sleep` polling.
- [ ] Schedule timezone, overlap, retry, timeout, and missed-run policies are
      explicit.
- [ ] Shutdown cancels and waits for scheduled work within a bounded grace
      period.
- [ ] Tests cover fake time, cancellation, overlap, and shutdown.

## Related references

- Read `../concurrency/worker-pools-and-leaks.md` for goroutine ownership and
  bounded fan-out.
- Read `../testing/time-and-concurrency.md` for `synctest` patterns.

## Sources

- [`time` package](https://pkg.go.dev/time)
- [`time.NewTimer`](https://pkg.go.dev/time#NewTimer)
- [`time.NewTicker`](https://pkg.go.dev/time#NewTicker)
- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [Go 1.23 release notes: timer changes](https://go.dev/doc/go1.23)
