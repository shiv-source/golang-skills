# Benchmarking

## Read this when

Writing a benchmark, comparing two versions, profiling CPU, heap, block, or
mutex behavior, capturing an execution trace, or making a performance claim.
Optimization techniques, PGO, and GC tuning are in
`../performance/performance.md`.

**Version:** Go 1.27.x. `b.Loop` is Go 1.24+ (inlining fixed in 1.26);
`runtime/trace.FlightRecorder` is Go 1.25+. Measure effects on Go 1.27.x; do not
assume allocation or runtime improvements without evidence.

## Hard rules

- No performance claim without before-and-after measurement on the same machine,
  with command and output recorded.
- Benchmark the operation, not its setup. Put setup before `b.Loop()` and
  cleanup after it.
- Use `b.Loop()` only. Do not also write a `for i := 0; i < b.N; i++` loop.
- Call `b.ReportAllocs()` on any benchmark that allocates, and report `B/op` and
  `allocs/op` with `ns/op`.
- Compare runs with `benchstat`, not by eye, and use `-count=10` or more.
- Profile before optimizing. Pick CPU, heap, block, mutex, goroutine, or trace
  from the question being asked.
- Record the environment with any number: Go version, `GOARCH`, `GOMAXPROCS`,
  and CPU model.
- Optimization changes — allocations, pooling, PGO, `GOGC`, `GOMEMLIMIT` — must
  come back through the same before/after benchmark
  (`../performance/performance.md`).

## Writing a benchmark

```go
func BenchmarkParse(b *testing.B) {
	input := strings.Repeat("a,", 1000)
	b.SetBytes(int64(len(input)))
	b.ReportAllocs()

	for b.Loop() {
		_, _ = Parse(input)
	}
}
```

- `b.Loop` resets the timer on its first call and stops it after its last, so
  setup and cleanup are not measured. It keeps arguments and results alive, so
  the compiler cannot delete the body.
- Do not put setup, logging, or an assertion inside the loop.
- `b.SetBytes(n)` reports `MB/s` for a fixed-size input; use it for throughput.
- `b.ResetTimer`, `b.StartTimer`, and `b.StopTimer` are for a manual phase
  boundary inside one benchmark. `b.Loop` already handles the common case.
- `b.RunParallel` measures aggregate throughput; its body loops on `pb.Next()`.
  Do not call `b.StartTimer`, `b.StopTimer`, or `b.ResetTimer` there. Pair it
  with `-cpu 1,2,4` to see scaling. `b.SetParallelism` raises the goroutine
  count above `GOMAXPROCS` for I/O-bound work.
- `b.Run` for input sizes or sub-benchmarks; report allocations per case.
- There must be exactly one benchmark loop per benchmark.

## Running and comparing

```bash
go test -run='^$' -bench=. -benchmem -count=10 ./pkg > old.txt
# change the code
go test -run='^$' -bench=. -benchmem -count=10 ./pkg > new.txt
benchstat old.txt new.txt
```

- `-run='^$'` skips tests when only benchmarks matter.
- `-benchtime` defaults to `1s`; a longer time reduces noise, and `100x` fixes
  the iteration count.
- `-count=10` gives `benchstat` a distribution. It reports the median, a
  confidence interval, and marks a change as significant or not. One run is not
  evidence.
- Do not compare across machines, Go versions, or power states. Pin `GOMAXPROCS`
  and close background work.
- `-cpu 1,2,4` reveals whether a change helps at more than one parallelism.
- Install the tool with `go install golang.org/x/perf/cmd/benchstat@latest`.

## Profiles

```bash
go test -run='^$' -bench=. -cpuprofile=cpu.out -memprofile=heap.out
go tool pprof -http=:0 cpu.out
go tool pprof -http=:0 heap.out
go tool pprof -diff_base=old.out new.out
```

- CPU (`-cpuprofile`): where time is spent. Start here for "it is slow".
- Heap (`-memprofile`): allocation profile. Use `-sample_index=alloc_space` for
  total allocation and `inuse_space` for live heap.
- Block (`-blockprofile`): where goroutines wait on synchronization.
  `-blockprofilerate=1` records every event and is expensive; use it briefly.
- Mutex (`-mutexprofile`): lock contention, which a CPU profile can hide.
- Goroutine: `go tool pprof http://127.0.0.1:6060/debug/pprof/goroutine` shows
  current stacks; `goroutineleak` shows permanently blocked leaks
  (`../troubleshooting/troubleshooting.md`).
- Execution trace: `go test -trace=trace.out` then `go tool trace trace.out`
  shows scheduling, GC, and latency over time. `runtime/trace.FlightRecorder`
  (1.25) keeps the most recent window and writes it on a trigger; use it for a
  rare slow event. The trace adds overhead, so do not report timings from that
  run.
- `pprof -diff_base=old.out new.out` compares two profiles; a positive delta is
  a regression.
- Expose pprof only on an internal listener bound to `127.0.0.1`, with server
  timeouts set, never on the public mux.

## From profile to optimization

- Report the profile finding and evidence first; then optimize with
  `../performance/performance.md` (allocations, escape analysis, retention,
  pooling, data layout, GC tuning, PGO).
- Re-run the same benchmark and `benchstat` after the change; a profile-guided
  change without a measured improvement is not done.
- Keep correctness tests and `-race` green; performance work must not trade away
  bounds checks, cancellation, or limits.

## Load and soak tests

- Microbenchmarks do not prove service capacity. Use a load test with a defined
  arrival model, concurrency, dataset, runtime, and environment; record
  p50/p95/p99 latency, throughput, error rate, saturation, and queue age.
- Run a soak test long enough to expose leaks, GC creep, connection churn, and
  disk/log growth; monitor memory, goroutines, file descriptors, and pool
  waiters.
- Test the real deployment topology (proxy, TLS, database, downstream) with
  production-like limits; validate backpressure, timeouts, retries, and graceful
  shutdown under load.
- Keep load-test tooling and scenarios reproducible, outside unit CI, and report
  the command, workload, and observed output. Do not use load-test results to
  claim a microbenchmark improvement.

## Checklist

- [ ] The benchmark uses `b.Loop`, with setup outside the loop.
- [ ] `b.ReportAllocs` and `b.SetBytes` cover allocation and throughput.
- [ ] Before and after runs share the machine, Go version, and flags.
- [ ] `-count=10` and `benchstat` back the comparison.
- [ ] The profile answers the question: CPU, heap, block, mutex, goroutine, or
      trace.
- [ ] Optimization, PGO, `GOGC`, and `GOMEMLIMIT` changes are re-measured
      through `../performance/performance.md`.
- [ ] The claim names the environment and quotes the observed output.

## Related references

- Read `../testing/testing.md` for test structure, race runs, and synctest.
- Read `../performance/performance.md` for optimization, PGO, and GC tuning
  after measurement.

## Sources

- [`testing` package benchmarks](https://pkg.go.dev/testing#B)
- [More predictable benchmarking with testing.B.Loop](https://go.dev/blog/testing-b-loop)
- [Go 1.24 release notes: `B.Loop`](https://go.dev/doc/go1.24)
- [`runtime/trace`](https://pkg.go.dev/runtime/trace)
- [`benchstat`](https://pkg.go.dev/golang.org/x/perf/cmd/benchstat)
- [Go 1.25 release notes: `FlightRecorder`](https://go.dev/doc/go1.25)
