# Troubleshooting

## Read this when

A process is slow, stuck, hung, leaking, or crashing and you need runtime evidence. Measurement and profiling are in
`../performance/benchmarking.md`; optimization and PGO are in `../performance/optimization.md`; leak prevention is in
`../concurrency/concurrency.md`.

**Version:** Go 1.27.x. `goroutineleak` is GA in 1.27; for modules whose `go` directive is 1.27+, tracebacks include
pprof labels by default (`GODEBUG=tracebacklabels=0` hides them; added in Go 1.26; older `go` lines default off);
`go tool trace -http=:6060` binds loopback only.

## Hard rules

- Reproduce first: same binary, input, load, and environment.
- Reproduce → isolate → measure → fix → verify; a fix without before/after measurement is a guess.
- One variable and one profiler at a time; profilers perturb the workload.
- Cheapest tool first: counters and dumps, then a profile, then a trace.
- Profile a copy or test, never permanently. Do not raise `GOGC`, `GOMEMLIMIT`, or `GOMAXPROCS` to hide a leak.
- Keep raw profiles/traces and commands as evidence; a fix is verified with the same metric and command that reproduced
  the problem.

## Route this topic

| Task or need                                                                            | Read                                                         |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Diagnosis order, triage, pprof profiles/labels, execution trace, FlightRecorder         | [profiles-and-traces.md](profiles-and-traces.md)             |
| Hangs/deadlocks, goroutine dumps, leak shapes, `goroutineleak`/`goleak`, heap snapshots | [hangs-leaks-and-deadlocks.md](hangs-leaks-and-deadlocks.md) |
| GODEBUG settings, `go version -m`/build info, Delve debug/attach/headless               | [runtime-and-debug.md](runtime-and-debug.md)                 |

Load the hub plus one leaf; add a second leaf only for a cross-layer review.

## Related references

- Read `../concurrency/concurrency.md` for goroutine ownership, leaks, and race detection.
- Read `../performance/performance.md` for measurement, profiles, PGO, and trace overhead.

## Sources

- [Diagnostics](https://go.dev/doc/diagnostics)
- [`runtime/pprof`](https://pkg.go.dev/runtime/pprof)
- [Goroutine Leak Profiles](https://go.dev/blog/goroutine-leak-profiles)
- [Flight Recorder in Go 1.25](https://go.dev/blog/flight-recorder)
- [GODEBUG history](https://go.dev/doc/godebug)
- [`runtime` environment variables](https://pkg.go.dev/runtime#hdr-Environment_Variables)
- [`net/http/pprof`](https://pkg.go.dev/net/http/pprof)
- [`go tool trace`](https://pkg.go.dev/cmd/trace)
- [`go version`](https://pkg.go.dev/cmd/go#hdr-Print_Go_version)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Delve](https://github.com/go-delve/delve)
- [`goleak`](https://github.com/uber-go/goleak)
