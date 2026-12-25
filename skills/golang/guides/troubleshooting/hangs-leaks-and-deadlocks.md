# Hangs, Leaks, and Deadlocks

## Read this when

A process hangs, deadlocks, leaks goroutines or memory, or you need to interpret
goroutine dumps, `goroutineleak`/`goleak` output, or heap snapshots.

**Version:** Go 1.27.x. `goroutineleak` is GA in 1.27 and available under
`/debug/pprof/goroutineleak` when pprof is mounted; `goleak` v1.3.0 is the
current release verified for this guide. `GOTRACEBACK` widens crash dumps.

## Hard rules

- Reproduce first and capture the cheapest evidence: a goroutine dump, stack
  trace, or leak profile before tuning anything.
- `fatal error: all goroutines are asleep - deadlock!` means every goroutine is
  blocked and no timer can wake one. The dump names each wait; fix the cycle,
  don't add a timeout to hide it.
- On a server, a hang is usually a stuck request path or lock cycle, not the
  runtime deadlock detector; dump with `kill -QUIT <pid>` (it exits the process)
  or `/debug/pprof/goroutine?debug=2`.
- A steady-state pool is not a leak; a count that rises and never falls is. Use
  `goroutineleak` for blocked goroutines and heap `inuse_space` snapshots for
  retention.
- `goroutineleak` does not detect I/O/syscall blocking or custom locks; inspect
  `goroutine?debug=2` and network/DB timeouts instead.
- Run leak checks (`goleak`/`goroutineleak`) in tests where possible; combine
  with `-race` and a repeated run. Do not raise `GOGC`/`GOMEMLIMIT`/`GOMAXPROCS`
  to hide a leak.

## Hangs and deadlocks

- `fatal error: all goroutines are asleep - deadlock!` means every goroutine is
  blocked and no timer can wake one. The dump names each wait.
- A server rarely reaches it because listeners and timers run. A hang is a stuck
  request path or lock cycle: dump with `kill -QUIT <pid>` (it exits the
  process) or `/debug/pprof/goroutine?debug=2`. Look for `[chan receive]`,
  `[chan send]`, `[select]`, `[sync.Mutex.Lock]`, and `[IO wait]`; a lock held
  across `[IO wait]` is the bug.
- `GOTRACEBACK=all|system|crash` widens a panic dump; `crash` writes a core for
  `dlv core`.
- `go test -timeout=30s` prints every goroutine.
- Common leak shapes: early return with unbuffered senders, missing `close`,
  `range` over an unclosed channel, double send, channel/lock cycles, and a
  missing unlock on an early return.
- Lock order: record which lock each goroutine holds/waits for; block/mutex
  profiles show contention, but a dump proves the cycle. Never hold a lock
  across I/O/channel operations; use a consistent global order or remove shared
  state.
- For deadlocked request handlers, add request IDs to goroutine labels so the
  dump links requests to code; keep labels bounded.

## Goroutine and heap leaks

- `go test -race ./...` is mandatory for concurrent code; repeated runs
  (`-count=100`) can expose intermittent leaks/races.
- The `goroutineleak` profile (GA in 1.27) reports goroutines permanently
  blocked on channels, blocking `select`, or `sync` primitives (`Mutex`,
  `RWMutex`, `WaitGroup`, `Cond`). It is available at
  `/debug/pprof/goroutineleak` when pprof is mounted.
- It does not detect goroutines blocked on network/file I/O, syscalls, or custom
  locks; GC reachability can hide a leak referenced by a global/runnable
  goroutine. Use it periodically and combine with `goleak`/`synctest` in tests.
- The regular goroutine profile shows what exists now; `goroutineleak` shows
  what can never finish. Leaked stacks print as `[chan receive (leaked)]` (and
  similar wait states).
- In tests, `goleak.VerifyTestMain(m)` (`go.uber.org/goleak` v1.3.0) fails a
  surviving goroutine. It can confuse `t.Parallel` work with a leak, so prefer
  `TestMain` and allow known background goroutines explicitly.
- Heap: two `inuse_space` snapshots after warm-up. High `alloc_space` with flat
  `inuse_space` is churn, not retention; compare consumers/retained sizes and
  look for slices/maps/global caches/goroutine stacks holding memory.
- A blocked network read or syscall is not reported by `goroutineleak`; inspect
  `goroutine?debug=2` and the relevant net/http or database timeouts instead.
- Use `runtime/trace.FlightRecorder` for a recent trace when a leak/hang trigger
  is intermittent; see `profiles-and-traces.md`.
- Every leak fix adds an ownership/cancel/wait path and a test that fails if the
  goroutine survives; `../concurrency/concurrency.md` owns the prevention rules.

## Checklist

- [ ] The symptom is reproduced with a recorded command; a goroutine dump or
      `goroutineleak`/heap snapshot backs the claim.
- [ ] Deadlock dumps are interpreted by wait state/lock order; locks are never
      held across I/O or channel operations.
- [ ] `goroutineleak` limits (I/O/syscall/custom locks/GC reachability) are
      understood; network/DB timeouts and dumps are checked for those cases.
- [ ] Tests use `goleak`/`goroutineleak` + `-race` where appropriate and avoid
      confusing parallel test goroutines with leaks.
- [ ] Heap evidence compares `inuse_space` after warm-up; retention paths are
      identified instead of tuning GC knobs.
- [ ] The fix has an ownership/cancel/wait path and a regression test; repeated
      runs verify it.

## Related references

- Read `../concurrency/concurrency.md` for goroutine ownership, cancellation,
  bounded queues, and leak prevention.
- Read `profiles-and-traces.md` for pprof/trace commands, labels, and profile
  interpretation.

## Sources

- [Diagnostics](https://go.dev/doc/diagnostics)
- [`runtime/pprof`](https://pkg.go.dev/runtime/pprof)
- [Goroutine Leak Profiles](https://go.dev/blog/goroutine-leak-profiles)
- [`go.uber.org/goleak`](https://pkg.go.dev/go.uber.org/goleak)
- [`runtime` environment variables](https://pkg.go.dev/runtime#hdr-Environment_Variables)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
