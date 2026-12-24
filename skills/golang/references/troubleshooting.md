# Troubleshooting

## Read this when

A process is slow, stuck, hung, leaking, or crashing and you need runtime
evidence. Measurement and PGO are in [`benchmarking.md`](benchmarking.md); leak
prevention is in [`concurrency.md`](concurrency.md).

**Version:** Go 1.27.x. `goroutineleak` is GA in 1.27; tracebacks include pprof
labels by default (`GODEBUG=tracebacklabels=0` hides them); `go tool trace
-http=:6060` binds loopback only.

## Hard rules

- Reproduce first: same binary, input, load, and environment.
- Reproduce → isolate → measure → fix → verify; a fix without a before/after
  measurement is a guess.
- One variable and one profiler at a time; profilers perturb the workload.
- Cheapest tool first: counters and dumps, then a profile, then a trace.
- Profile a copy or test, never permanently. Do not raise `GOGC`, `GOMEMLIMIT`,
  or `GOMAXPROCS` to hide a leak.

## Diagnosis order

1. **Reproduce.** Number it: p99, RSS, goroutines, CPU, error rate.
2. **Isolate.** Smallest `main` or test, or one dependency or input at a time.
3. **Measure.** Match the tool to the symptom; save the raw profile or trace.
4. **Fix.** The smallest cause the evidence supports.
5. **Verify.** Rerun step 1; keep the before/after evidence.

## Triage

| Symptom | First check | Then |
| --- | --- | --- |
| High CPU, lower throughput | CPU profile | Trace scheduler and syscall blocking |
| RSS grows after warm-up | Heap `inuse_space` snapshots | `GODEBUG=gctrace=1`, retention paths |
| Goroutine count climbs | `goroutine?debug=2` | `goroutineleak`; `goleak` in tests |
| Requests hang, no progress | SIGQUIT dump | Block and mutex profiles, lock order |
| Latency spikes, CPU idle | Block and mutex profiles | Trace `-pprof=sched`, `-pprof=sync` |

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
- Block and mutex: waits and contention, both off by default; enable with
  `runtime.SetBlockProfileRate(1)` and `runtime.SetMutexProfileFraction(1)`
  briefly.
- Goroutine: current stacks, including idle pool workers; `?debug=2` prints the
  dump and needs no pprof client.
- `goroutineleak`: blocked on a primitive that can never unblock; conservative,
  so a clean result is not proof.
- CPU and goroutine profiles take `pprof.Do` labels; 1.27 tracebacks print
  them.

## Execution trace

```bash
go test -trace=trace.out ./pkg
go tool trace -http=:0 trace.out
go tool trace -pprof=sync trace.out > sync.pprof
go tool pprof -http=:0 sync.pprof
```

- `-pprof` types are `net`, `sync`, `syscall`, and `sched`.
- Live: `curl -o trace.out 'http://127.0.0.1:6060/debug/pprof/trace?seconds=5'`.
- Trace scheduling, GC, syscalls, and latency; profile for cost. Keep the window
  short; overhead is high. `runtime/trace.FlightRecorder` keeps recent events and
  writes them on a trigger.

## Hangs and deadlocks

- `fatal error: all goroutines are asleep - deadlock!` means every goroutine is
  blocked and no timer can wake one. The dump names each wait.
- A server rarely reaches it because listeners and timers run. A hang is a stuck
  request path or lock cycle: dump with `kill -QUIT <pid>` (it exits the process)
  or `/debug/pprof/goroutine?debug=2`. Look for `[chan receive]`, `[chan send]`,
  `[select]`, `[sync.Mutex.Lock]`, and `[IO wait]`; a lock held across
  `[IO wait]` is the bug.
- `GOTRACEBACK=all|system|crash` widens a panic dump; `crash` writes a core for
  `dlv core`.
- `go test -timeout=30s` prints every goroutine.

## Leaks

- A steady-state pool is not a leak; a count that rises and never falls is.
- Use `goroutineleak`; leaked stacks print as `[chan receive (leaked)]`. In
  tests, `goleak.VerifyTestMain(m)` (`go.uber.org/goleak` v1.3.0) fails a
  surviving goroutine. It confuses `t.Parallel` work with a leak, so prefer
  `TestMain`.
- Heap: two `inuse_space` snapshots after warm-up. High `alloc_space` with flat
  `inuse_space` is churn, not retention.

## GODEBUG

One run only; most are read at startup.

| Setting | Shows |
| --- | --- |
| `gctrace=1` | One line per GC: heap before→after, goal, pause |
| `schedtrace=1000` | Scheduler state once a second |
| `scheddetail=1` | Per-P/M/G detail |
| `inittrace=1` | Package init time and allocations |
| `tracebackancestors=10` | Goroutine creation ancestry in dumps |

## Version and build

```bash
go version -m ./bin/service
```

`-m` prints the module, dependencies, and settings (`GOOS`, `GOARCH`,
`CGO_ENABLED`, `vcs.revision`, `vcs.modified`). Confirm the deployed commit;
`runtime/debug.ReadBuildInfo()` returns the same data in-process.

## Delve

- `dlv debug ./cmd/app` builds with `-N -l`; `dlv test ./pkg` compiles a test
  binary; `dlv exec ./bin/app` and `dlv attach <pid>` reuse a binary. For `exec`
  and `attach`, build with `go build -gcflags=all="-N -l" ./cmd/app`; optimized
  locals may be unavailable.
- Headless: `dlv debug --headless --listen=127.0.0.1:2345`, then
  `dlv connect 127.0.0.1:2345`.
- For a hang, `goroutines`, `goroutine <id>`, and `bt` show the wait state, but a
  dump is cheaper and does not pause the process; attaching trips liveness
  probes.
- v1.27.x supports Go 1.27; `--check-go-version` rejects a mismatch by default.

## Bad to good

| Bad | Good |
| --- | --- |
| Restart and hope it clears | Reproduce the input, record the metric, then bisect |
| `kill -9` a hung process with no dump | `kill -QUIT` first, or fetch `goroutine?debug=2` |
| "Goroutines are high, so it leaks" | `goroutineleak` or `goleak`; a pool is not a leak |

## Checklist

- [ ] The symptom is a number, reproduced with a recorded command.
- [ ] A goroutine dump or `goroutineleak` backs any leak claim.
- [ ] `go version -m` confirms the commit, flags, and Go version.
- [ ] Delve supports Go 1.27 and the debug build uses `-N -l`.
- [ ] The fix is verified with the same metric; the evidence is recorded.

## Sources

- [Diagnostics](https://go.dev/doc/diagnostics)
- [GODEBUG history](https://go.dev/doc/godebug)
- [`runtime` environment variables](https://pkg.go.dev/runtime#hdr-Environment_Variables)
- [`runtime/pprof`](https://pkg.go.dev/runtime/pprof)
- [`net/http/pprof`](https://pkg.go.dev/net/http/pprof)
- [`go tool trace`](https://pkg.go.dev/cmd/trace)
- [`go version`](https://pkg.go.dev/cmd/go#hdr-Print_Go_version)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Delve](https://github.com/go-delve/delve)
- [`goleak`](https://github.com/uber-go/goleak)
