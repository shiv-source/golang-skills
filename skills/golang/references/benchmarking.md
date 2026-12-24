# Benchmarking

## Read this when

Writing a benchmark, comparing two versions, profiling CPU, heap, block, or
mutex behavior, capturing an execution trace, enabling PGO, tuning GC, or
making a performance claim.

**Version:** Go 1.27.x. `b.Loop` is Go 1.24+ (inlining fixed in 1.26); PGO is
generally available since Go 1.21; `runtime/trace.FlightRecorder` is Go 1.25+.

## Hard rules

- No performance claim without a before and after measurement on the same
  machine, with the command and its output recorded.
- Benchmark the operation, not its setup. Put setup before `b.Loop()` and
  cleanup after it.
- Use `b.Loop()` only. Do not also write a `for i := 0; i < b.N; i++` loop.
- Call `b.ReportAllocs()` on any benchmark that allocates, and report `B/op`
  and `allocs/op` with `ns/op`.
- Compare runs with `benchstat`, not by eye, and use `-count=10` or more.
- Profile before optimizing. Pick CPU, heap, block, mutex, or trace from the
  question being asked.
- Record the environment with any number: Go version, `GOARCH`, `GOMAXPROCS`,
  and CPU model.
- Do not call `runtime.GC()` in a request path or tune `GOGC`/`GOMEMLIMIT`
  without measurement.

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
- `b.RunParallel` measures aggregate throughput. Its body loops on `pb.Next()`;
  do not call `b.StartTimer`, `b.StopTimer`, or `b.ResetTimer` there. Pair it
  with `-cpu 1,2,4` to see scaling.
- `b.SetParallelism` raises the goroutine count above `GOMAXPROCS` for
  I/O-bound work.
- `b.Run` for input sizes or sub-benchmarks; report allocations per case.
- A benchmark with no observable work is optimized away. `b.Loop` keeps values
  syntactically inside the loop alive; assign to a package-level sink only when
  the work sits outside that syntax.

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
- Do not compare across machines, Go versions, or power states. Pin
  `GOMAXPROCS` and close background work.
- `-cpu 1,2,4` reveals whether a change helps at more than one parallelism.
- Install the tool with
  `go install golang.org/x/perf/cmd/benchstat@latest`.

## Profiles

```bash
go test -run='^$' -bench=. -cpuprofile=cpu.out -memprofile=heap.out
go tool pprof -http=:0 cpu.out
go tool pprof -http=:0 heap.out
go tool pprof -diff_base=old.out new.out
```

- CPU (`-cpuprofile`): where time is spent. Start here for "it is slow".
- Heap (`-memprofile`): the allocation profile. Use
  `-sample_index=alloc_space` for total allocation and `inuse_space` for the
  live heap.
- Block (`-blockprofile`): where goroutines wait on synchronization.
  `-blockprofilerate=1` records every event and is expensive; use it for a
  short run.
- Mutex (`-mutexprofile`): lock contention, which a CPU profile can hide.
- Goroutine: `go tool pprof http://127.0.0.1:6060/debug/pprof/goroutine` shows
  what exists now.
- Execution trace: `go test -trace=trace.out` then `go tool trace trace.out`
  shows scheduling, GC, and latency over time. `runtime/trace.FlightRecorder`
  (1.25) keeps the most recent window and writes it on a trigger, which is the
  tool for a rare slow event. The trace adds overhead, so do not report timings
  from that run.
- `pprof -diff_base=old.out new.out` compares two profiles; a positive delta is
  a regression.
- Expose pprof only on an internal listener bound to `127.0.0.1`, with
  `ReadHeaderTimeout` and the other server timeouts set, never on the public
  mux. A short-lived local listener is enough; do not add an exception to the
  public server for it.

## Allocations

- Preallocate with `make([]T, 0, n)` when the final size is known.
- Use `strings.Builder` for repeated concatenation and `strings.Join` for a
  known set.
- Avoid `[]byte`/`string` conversion in a hot loop; operate on one type.
- Check escape analysis with `go build -gcflags=-m ./...`.
- Use `sync.Pool` only after a heap profile shows allocation pressure; it is
  not a cache and can add latency.
- Return a copy rather than a subslice of a large buffer when retention matters.
- Reduce the live heap before the allocation rate: a large retained heap costs
  more GC work than a short-lived allocation burst.

## PGO

- Put a representative CPU profile at `default.pgo` in the main package
  directory; the go command applies it automatically for that binary.
- Build it from a production-like workload, not a microbenchmark.
- Keep it current. A stale profile can hurt, and it is not free to build.
- Re-measure after enabling. The Go 1.21 notes cite 2–7% and the PGO guide up
  to 14%; do not promise a number for your program.
- PGO does not fix an algorithmic problem. Choose the better algorithm first.

## Runtime tuning

- `GOGC` trades CPU for memory and `GOMEMLIMIT` sets a soft memory limit.
- Read the GC guide before changing either, and derive the value from a
  measurement.
- Use `runtime/metrics` for production GC and latency visibility; do not call
  `runtime.ReadMemStats` in a hot path.
- A latency claim needs percentiles (p50, p95, p99) under realistic load, not
  one benchmark's `ns/op`.
- Load-test the deployed configuration; a microbenchmark cannot show queueing,
  connection pools, or GC pauses under concurrency.

## Bad to good

| Bad | Good |
| --- | --- |
| `for i := 0; i < b.N; i++ { work() }` | `for b.Loop() { work() }` |
| Setup or logging inside the loop | Setup before `b.Loop()`; it resets the timer |
| Comparing one run from each version by eye | `-count=10` plus `benchstat old.txt new.txt` |
| "It got faster" with no command or output | Same machine and flags, before and after, output recorded |
| `runtime.GC()` before each measurement | Let the benchmark run; use `b.ResetTimer` only at a real phase boundary |
| A CPU profile for an allocation question | A heap profile with `-sample_index=alloc_space` |

## Checklist

- [ ] The benchmark uses `b.Loop`, with setup outside the loop.
- [ ] `b.ReportAllocs` and `b.SetBytes` cover allocation and throughput.
- [ ] Before and after runs share the machine, Go version, and flags.
- [ ] `-count=10` and `benchstat` back the comparison.
- [ ] The profile answers the question: CPU, heap, block, mutex, or trace.
- [ ] `default.pgo`, `GOGC`, and `GOMEMLIMIT` changes are re-measured.
- [ ] The claim names the environment and quotes the observed output.

## Sources

- [`testing` package benchmarks](https://pkg.go.dev/testing#B)
- [Go 1.24 release notes: `B.Loop`](https://go.dev/doc/go1.24)
- [Go 1.26 release notes: `B.Loop` inlining](https://go.dev/doc/go1.26)
- [Profile-guided optimization](https://go.dev/doc/pgo)
- [A Guide to the Go Garbage Collector](https://go.dev/doc/gc-guide)
- [`runtime/trace`](https://pkg.go.dev/runtime/trace)
- [`benchstat`](https://pkg.go.dev/golang.org/x/perf/cmd/benchstat)
- [Go 1.25 release notes: `FlightRecorder`](https://go.dev/doc/go1.25)
