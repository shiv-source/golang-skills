# Performance

## Read this when

Reducing allocations, improving throughput or latency, choosing data structures,
tuning GC or PGO, or reviewing an optimization claim. Measurement rules and
benchmark mechanics are in `benchmarking.md`.

**Version:** Go 1.27.x only. Go 1.27 adds size-specialized allocation for small
objects; Go 1.25/1.26 improved compiler stack allocation for slices and
`append`.

## Hard rules

- Measure before optimizing and after every change; use `benchmarking.md`
  (`B.Loop`, `benchstat`, profiles) and keep correctness tests green.
- Optimize the measured bottleneck, not a guessed one. A CPU profile, heap
  profile, or trace must name the cost.
- Prefer clear, allocation-aware Go over unsafe tricks. `unsafe` only under
  `safety.md` rules with isolation, documentation, and tests.
- Do not trade correctness, cancellation, bounds checks, or readability for an
  unmeasured micro-optimization.
- Run `go test -race` after concurrency changes; an optimization that introduces
  a race or leak is a regression.
- Read the GC guide before changing `GOGC`, `GOMEMLIMIT`, or `GOMAXPROCS`.

## Allocations and escape analysis

- Preallocate when the final size is known: `make([]T, 0, n)` and
  `maps` with capacity hints. Do not preallocate blindly; measure both
  allocation count and live heap.
- Check escape analysis with `go build -gcflags=-m ./...`. Passing pointers,
  storing values in interfaces, closures that outlive calls, and returning
  slices of local arrays can move data to the heap.
- Prefer values for small immutable data; use pointers when sharing/mutation
  requires it. Avoid unnecessary `*string`, `*int`, or pointer-to-interface
  parameters.
- Avoid `[]byte`/`string` conversions in hot loops; keep one representation and
  convert at the I/O boundary. Use `strings.Builder`/`bytes.Buffer` for repeated
  concatenation and `strings.Join` for known sets.
- Use `sync.Pool` only after a heap profile shows allocation pressure; pools are
  not caches, can retain memory, and add complexity.

- A subslice or substring can retain a large backing array/string. Clone a
  small result with `slices.Clone`, `bytes.Clone`, or `strings.Clone` before
  retaining it.
- Go 1.27 size-specialized allocation can reduce small-allocation cost without
  code changes; `GOEXPERIMENT=nosizespecializedmalloc` is only a diagnostic
  opt-out.

## Data layout and hot paths

- Prefer contiguous slices of values over slices of pointers or linked nodes
  when iteration is hot; measure cache effects rather than assuming.
- Batch I/O and database calls; avoid one allocation or round trip per item.
- Reuse buffers with `bytes.Buffer`/`bufio` and read into preallocated slices
  where safe; always bound untrusted input (`data-json-io.md`).
- Avoid reflection, `fmt` formatting, and JSON encoding in per-request hot paths
  when a typed encoder or precomputed representation is measured faster.
- Use `log/slog` attributes/`LogAttrs` and guard expensive debug values with
  `Enabled` or `LogValuer` (`observability.md`).

## Concurrency and throughput

- Bound concurrency with `errgroup.SetLimit`, semaphores, or worker pools; an
  unbounded goroutine per item increases memory and scheduler cost.
- Use channels for ownership/handoff; use mutexes for short state protection.
  Measure contention with block/mutex profiles before switching primitives.
- Batch results when per-item synchronization dominates; preserve cancellation
  and backpressure (`concurrency.md`).
- `GOMAXPROCS` is container-aware by default in modern Go; do not override it
  without evidence from the deployment environment.
- Avoid false sharing on hot counters; use typed atomics or sharded counters
  only after profiling shows contention.

## GC, PGO, and runtime tuning

- Read the GC guide before tuning `GOGC` or `GOMEMLIMIT`. `GOMEMLIMIT` is a soft
  limit; it does not replace bounding caches, queues, or live heap.
- Use `runtime/metrics` for production GC/latency visibility; do not call
  `runtime.ReadMemStats` in a hot path or `runtime.GC()` in a request path.
- Measure latency percentiles (p50/p95/p99) under realistic load; a microbenchmark
  does not show queueing, pools, or GC pauses under concurrency.
- PGO: place a representative production-like CPU profile at `default.pgo` in
  the main package directory, rebuild, and re-measure. Keep it current; a stale
  profile can hurt. PGO does not fix an algorithmic problem.

## Bad to good

```go
// Bad: quadratic string concatenation and no capacity planning.
func joinIDs(ids []string) string {
	out := ""
	for _, id := range ids {
		out += id + ","
	}
	return out
}
```

```go
// Good: measured allocation reduction with strings.Builder.
func joinIDs(ids []string) string {
	var b strings.Builder
	b.Grow(len(ids) * 8)
	for i, id := range ids {
		if i > 0 {
			b.WriteByte(',')
		}
		b.WriteString(id)
	}
	return b.String()
}
```

## Checklist

- [ ] The bottleneck is backed by a profile or benchmark with the command and
      output recorded.
- [ ] Before/after runs use the same machine, Go 1.27.x, and flags; `benchstat`
      confirms significance.
- [ ] Allocations, escape analysis, retention, and input limits are considered.
- [ ] Concurrency remains bounded, canceled, and race-free.
- [ ] GC/PGO changes are documented and re-measured; no algorithmic problem is
      hidden by tuning.

## Related references

- Read `benchmarking.md` for `B.Loop`, `benchstat`, profiles, and trace rules.
- Read `troubleshooting.md` for production diagnosis and profile collection.

## Sources

- [A Guide to the Go Garbage Collector](https://go.dev/doc/gc-guide)
- [Profile-guided optimization](https://go.dev/doc/pgo)
- [Size-Specialized Memory Allocation](https://go.dev/blog/size-specialized-allocations)
- [Allocating on the Stack](https://go.dev/blog/allocation-optimizations)
- [`testing` package benchmarks](https://pkg.go.dev/testing#B)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
