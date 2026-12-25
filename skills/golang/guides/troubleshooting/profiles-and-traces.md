# Profiles and Traces

## Read this when

Reproducing and triaging a slow or memory-hungry process, choosing CPU/heap/
block/mutex/goroutine profiles, reading pprof labels, capturing execution
traces, or using `runtime/trace.FlightRecorder`.

**Version:** Go 1.27.x. `goroutineleak` is GA in 1.27; for modules whose `go`
directive is 1.27+, tracebacks include pprof labels by default
(`GODEBUG=tracebacklabels=0` hides them; added in Go 1.26; older `go` lines
default off); `go tool trace -http=:6060` binds loopback only.

## Hard rules

- Reproduce first: same binary, input, load, and environment. Number the symptom
  (p99, RSS, goroutines, CPU, error rate) before changing anything.
- Reproduce → isolate → measure → fix → verify; a fix without before/after
  measurement is a guess. One variable and one profiler at a time; profilers
  perturb the workload.
- Cheapest tool first: counters and dumps, then a profile, then a trace. Profile
  a copy or test, never permanently.
- Keep raw profiles/traces and commands as evidence; verify the fix with the
  same metric and command that reproduced the problem.
- Do not raise `GOGC`, `GOMEMLIMIT`, or `GOMAXPROCS` to hide a leak.
- Mount `net/http/pprof` only on an internal authenticated/network-policy
  listener; never the public mux
  (`../observability/health-alerts-and-pprof.md`).
- pprof labels must be bounded and PII-free; they appear in tracebacks and
  profiles.

## Diagnosis order and triage

1. **Reproduce.** Number it: p99, RSS, goroutines, CPU, error rate.
2. **Isolate.** Smallest `main` or test, or one dependency or input at a time.
3. **Measure.** Match the tool to the symptom; save the raw profile or trace.
4. **Fix.** The smallest cause the evidence supports.
5. **Verify.** Rerun step 1; keep the before/after evidence.

| Symptom                    | First check                  | Then                                 |
| -------------------------- | ---------------------------- | ------------------------------------ |
| High CPU, lower throughput | CPU profile                  | Trace scheduler and syscall blocking |
| RSS grows after warm-up    | Heap `inuse_space` snapshots | `GODEBUG=gctrace=1`, retention paths |
| Goroutine count climbs     | `goroutine?debug=2`          | `goroutineleak`; `goleak` in tests   |
| Requests hang, no progress | SIGQUIT dump                 | Block and mutex profiles, lock order |
| Latency spikes, CPU idle   | Block and mutex profiles     | Trace `-pprof=sched`, `-pprof=sync`  |

## Profiles

Import `net/http/pprof` on an internal listener, then:

```bash
go tool pprof -http=:0 'http://127.0.0.1:6060/debug/pprof/profile?seconds=30'  # CPU
go tool pprof -http=:0 'http://127.0.0.1:6060/debug/pprof/heap'                 # live heap
go tool pprof -http=:0 'http://127.0.0.1:6060/debug/pprof/goroutine'            # current
go tool pprof -http=:0 'http://127.0.0.1:6060/debug/pprof/goroutineleak'        # leaked
```

- CPU: where time goes. Start here for "slow"; it cannot see blocked goroutines.
- Heap: `-sample_index=inuse_space` for live retention, `alloc_space` for churn;
  rising `inuse_space` across snapshots is a leak candidate.
- Block and mutex: waits and contention, off by default; enable with
  `runtime.SetBlockProfileRate(1)` and `runtime.SetMutexProfileFraction(1)`
  briefly.
- Goroutine: current stacks, including idle pool workers; `?debug=2` prints the
  dump and needs no pprof client.
- `goroutineleak`: detects goroutines permanently blocked on channels, blocking
  `select`, or `sync` primitives (`Mutex`, `RWMutex`, `WaitGroup`, `Cond`). It
  does not detect I/O/syscall blocking or custom locks; GC reachability can hide
  a leak referenced by a global/runnable goroutine. It is conservative, so
  collect periodically in production and combine with tests.
- CPU and goroutine profiles take `pprof.Do` labels; tracebacks for Go 1.27+
  modules print them by default.
- Take a baseline profile and a second profile under load; compare the same
  sample index/type. Use `top`/`list`/`web` to find hot functions and consumers,
  not just aggregate totals.
- Shorter profile windows and `-seconds` limit perturbation; profile in a
  canary/copy when possible and account for sampling bias.

## Execution trace and flight recorder

```bash
go test -trace=trace.out ./pkg
go tool trace -http=:0 trace.out
go tool trace -pprof=sync trace.out > sync.pprof
go tool pprof -http=:0 sync.pprof
```

- `-pprof` types are `net`, `sync`, `syscall`, and `sched`.
- Live: `curl -o trace.out 'http://127.0.0.1:6060/debug/pprof/trace?seconds=5'`.
- Trace scheduling, GC, syscalls, and latency; profile for cost. Keep the window
  short; overhead is high.
- For rare slow events, `runtime/trace.FlightRecorder` keeps the last few
  seconds in memory and writes a snapshot when triggered:

```go
func snapshot(path string) error {
	fr := trace.NewFlightRecorder(trace.FlightRecorderConfig{
		MinAge:   2 * time.Second,
		MaxBytes: 1 << 20,
	})
	if err := fr.Start(); err != nil {
		return err
	}
	defer fr.Stop()

	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer func() { _ = f.Close() }()
	if _, err := fr.WriteTo(f); err != nil {
		return err
	}
	return nil
}
```

- Size `MinAge` around twice the event window and cap `MaxBytes`; snapshots are
  trace data, not a long-term telemetry store.
- Check `Start`/`WriteTo` errors in production; a recorder that silently fails
  gives false confidence. Stop and serialize one recorder at a time.
- Use trace analysis for scheduling/GC/syscall questions; use profiles for CPU
  and allocation cost.

## Checklist

- [ ] The symptom is a number, reproduced with the same binary/input/load and a
      recorded command.
- [ ] The cheapest tool that answers the question was chosen; raw profile/trace
      is kept as evidence.
- [ ] Profile type/sample index and window are appropriate; baseline vs load
      comparison is recorded.
- [ ] Labels are bounded/PII-free; pprof is on an internal listener with access
      policy.
- [ ] Trace window is short; FlightRecorder sizes/errors/stop behavior are
      handled.
- [ ] The fix is verified with the same metric/command and before/after
      evidence.

## Related references

- Read `../benchmarking/benchmarking.md` for measurement, PGO, and profile/trace
  overhead.
- Read `hangs-leaks-and-deadlocks.md` for goroutine dumps, deadlocks, and leak
  investigation.

## Sources

- [Diagnostics](https://go.dev/doc/diagnostics)
- [`runtime/pprof`](https://pkg.go.dev/runtime/pprof)
- [`net/http/pprof`](https://pkg.go.dev/net/http/pprof)
- [Goroutine Leak Profiles](https://go.dev/blog/goroutine-leak-profiles)
- [Flight Recorder in Go 1.25](https://go.dev/blog/flight-recorder)
- [`go tool trace`](https://pkg.go.dev/cmd/trace)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
