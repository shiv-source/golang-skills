# Testing: Time and Concurrency

## Read this when

Testing timers, timeouts, goroutines, cancellation, or deterministic concurrency
with `testing/synctest`, `testing/cryptotest`, or the race detector.

**Version:** Go 1.27.x. `testing/synctest` is stable since Go 1.25 (experimental
in 1.24); `t.Context` is Go 1.24+; `testing/cryptotest` is Go 1.26+;
`synctest.Sleep` and `httptest.NewTestServer` are Go 1.27+.

## Hard rules

- Never `time.Sleep` to synchronize; use a channel, `synctest.Wait`, or
  `synctest.Sleep`.
- `t.Fatal`/`t.FailNow` only from the test goroutine; send a spawned goroutine's
  error back to it.
- Use `synctest.Test` for time-dependent/concurrent behavior; build fake-clock
  bubbles with deterministic goroutines, timers, and cleanup.
- Inside a bubble do not call `t.Run`, `t.Parallel`, or `t.Deadline`; cleanup
  functions run inside the bubble. Do not call `Wait` concurrently.
- Avoid real network and external processes inside a bubble; use
  `httptest.NewTestServer` for an in-memory network. Mutexes and ordinary I/O
  are not durably blocking.
- Run `go test -race ./...` for concurrent code and ensure every goroutine has
  an owner, cancellation path, and wait before the test returns.

## Synctest example

```go
func TestWorkerTimeout(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ctx, cancel := context.WithTimeout(t.Context(), 100*time.Millisecond)
		defer cancel()

		done := make(chan error, 1)
		go func() { done <- slowWork(ctx) }()

		synctest.Wait()
		if err := <-done; !errors.Is(err, context.DeadlineExceeded) {
			t.Fatalf("got %v, want deadline exceeded", err)
		}
	})
}
```

- `synctest.Test` runs the body in a bubble with a fake clock and waits for all
  its goroutines before returning.
- `synctest.Wait()` blocks until every other goroutine in the bubble is durably
  blocked; `synctest.Sleep(d)` (1.27) is `time.Sleep(d)` plus that wait.

## Durable blocking and cleanup

- A goroutine is durably blocked only by a blocking send/receive or select on
  channels created inside the bubble, `sync.Cond.Wait`, `sync.WaitGroup.Wait`
  when `Add`/`Go` ran in the bubble, or `time.Sleep`. Mutex locks, I/O, and
  syscalls are not durably blocking. `synctest.Wait` blocks the caller until
  other bubble goroutines are durably blocked.
- Start goroutines with a result channel; wait for completion or cancellation
  before leaving the test. Stop owned timers/tickers (`Timer.Stop`,
  `Ticker.Stop`) and ensure every spawned goroutine exits before the test
  returns; active timers alone do not keep the bubble open.
- Assert both the value/error and that the goroutine finished; leaked goroutines
  fail the test or the leak check (`../concurrency/concurrency.md`).
- For real listeners/processes, test outside `synctest` with cancellation and
  cleanup instead of faking the network inside a bubble.

## Deterministic randomness

`testing/cryptotest.SetGlobalRandom(t, seed)` makes deterministic crypto
randomness for tests; prefer it over deprecated `tls.Config.Rand` or real
entropy. It affects the whole process and cannot be used in parallel tests or
tests with parallel ancestors; it is also unsupported against Go Cryptographic
Module v1.0.0. Keep seeds fixed so failures reproduce.

## Checklist

- [ ] No sleep-based synchronization; channels/`synctest` coordinate goroutines.
- [ ] Failures happen on the test goroutine; spawned errors return via channels.
- [ ] Bubble avoids `t.Run`/`t.Parallel`/`t.Deadline` and real
      network/processes.
- [ ] Timers/tickers stopped; goroutines awaited; `-race` passes.
- [ ] Deterministic crypto uses `cryptotest.SetGlobalRandom` in a non-parallel
      test.

## Verify

```bash
go test -race ./...
go test -shuffle=on ./...
go test -count=1 ./...
```

## Related references

- Read `testing.md` for the hub to table tests, fuzzing, HTTP, and running.
- Read `../concurrency/concurrency.md` for goroutine ownership, leaks, and race
  rules.

## Sources

- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [`testing/cryptotest`](https://pkg.go.dev/testing/cryptotest)
- [Testing concurrent code with testing/synctest](https://go.dev/blog/synctest)
- [Go 1.25 release notes: stable `testing/synctest`](https://go.dev/doc/go1.25)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
