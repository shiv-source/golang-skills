# Performance

## Read this when

Benchmarking, profiling, or reducing allocations and latency; tuning GC or PGO; or checking a performance claim.
Measurement mechanics are in `benchmarking.md`; implementation changes are in `optimization.md`.

**Version:** Go 1.27.x only. Go 1.27 adds size-specialized allocation for small objects; `b.Loop` (Go 1.24+) and
`runtime/trace.FlightRecorder` (Go 1.25+) are available in Go 1.27.

## Hard rules

- Measure before optimizing and after every change; use the benchmark workflow in `benchmarking.md` (`b.Loop`,
  `benchstat`, profiles) and keep correctness tests green.
- Optimize the measured bottleneck, not a guessed one. A CPU profile, heap profile, or trace must name the cost.
- Prefer clear, allocation-aware Go over unsafe tricks. Use `unsafe` only under `../safety/safety.md` rules with
  isolation, documentation, and tests.
- Do not trade correctness, cancellation, bounds checks, or readability for an unmeasured micro-optimization.
- Run `go test -race` after concurrency changes; an optimization that introduces a race or leak is a regression.
- Read `../troubleshooting/profiles-and-traces.md` before production profiling, and read the GC guide before changing
  `GOGC`, `GOMEMLIMIT`, or `GOMAXPROCS`.

## Route this topic

| Task or need                                                                                                    | Read                               |
| --------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Write a benchmark, compare versions, profile CPU/heap/block/mutex, capture a trace, or back a performance claim | [benchmarking.md](benchmarking.md) |
| Reduce allocations, choose data layout, improve throughput/latency, tune GC, or use PGO                         | [optimization.md](optimization.md) |

Load the hub plus one leaf; add a second only for a cross-layer review.

## Related references

- Read `../testing/testing.md` for test structure, race runs, and synctest.
- Read `../troubleshooting/troubleshooting.md` for production diagnosis and runtime evidence.

## Sources

- [A Guide to the Go Garbage Collector](https://go.dev/doc/gc-guide)
- [Profile-guided optimization](https://go.dev/doc/pgo)
- [`testing` package benchmarks](https://pkg.go.dev/testing#B)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
