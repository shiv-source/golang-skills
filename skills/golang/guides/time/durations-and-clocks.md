# Durations and Clocks

## Read this when

Representing or parsing durations, measuring elapsed time, choosing timeouts,
injecting a clock, or testing time-dependent code.

**Version:** Go 1.27.x. `time.Duration` is an `int64` nanosecond count;
`time.Since` and `time.Until` use the monotonic reading when available.

## Hard rules

- Use `time.Duration` for spans; never pass raw seconds/milliseconds through
  APIs without documenting the unit. Convert at the boundary with explicit
  multiplication, not an implicit cast.
- Use `time.Since(start)` / `time.Until(deadline)` for elapsed time. Do not
  subtract two serialized wall-clock timestamps to measure a local latency.
- Parse durations with `time.ParseDuration`, then validate the range and
  positive/strict bounds; reject overflow and negative values where invalid.
- Use `context.WithTimeout`/`WithDeadline` for operations with a budget; pass
  the context through every I/O call instead of sleeping or polling.
- Do not call `time.Now()` throughout domain logic when tests need control;
  inject a small clock or time function at the boundary.
- Report durations in structured fields as a duration or a documented unit;
  do not mix seconds and milliseconds in one payload.

## Parsing and arithmetic

```go
func parseTimeout(raw string) (time.Duration, error) {
	d, err := time.ParseDuration(raw)
	if err != nil {
		return 0, fmt.Errorf("parse timeout: %w", err)
	}
	if d <= 0 || d > 30*time.Second {
		return 0, fmt.Errorf("timeout must be within (0s, 30s]")
	}
	return d, nil
}
```

- Validate range separately from syntax; `0s` parses successfully.
- Multiplication can overflow; check the operand before converting a count to
  `time.Duration`, especially for values derived from input.
- Use integer nanoseconds only when a wire format requires it; document that
  JSON/YAML numbers are not `Duration` values by default.

## Clocks and tests

Keep the clock at the edge of the system:

```go
type Clock interface {
	Now() time.Time
}

type Service struct {
	clock Clock
}

func (s *Service) age(created time.Time) time.Duration {
	return s.clock.Now().Sub(created)
}
```

- A clock interface is useful only where time is a dependency; do not pass a
  clock into every function by default.
- For slow path tests, use `testing/synctest` or a fake clock with explicit
  advancement; never add `time.Sleep` to wait for a result.
- Measure performance separately from correctness; a monotonic duration is
  not a benchmark result without repeated measurement and evidence
  (`../benchmarking/benchmarking.md`).

## Checklist

- [ ] Spans use `time.Duration`; units are explicit at every API boundary.
- [ ] Parsed durations have syntax and range validation.
- [ ] Elapsed time uses the monotonic clock; serialized timestamps are not
      subtracted for latency.
- [ ] Deadlines travel through context; no polling sleeps in production code.
- [ ] Time-dependent behavior is tested with `synctest` or an injected clock.

## Related references

- Read `zones-and-calendars.md` for UTC storage, locations, and calendar edges.
- Read `../context/context.md` for deadline propagation and cancellation causes.

## Sources

- [`time` package](https://pkg.go.dev/time)
- [`time.ParseDuration`](https://pkg.go.dev/time#ParseDuration)
- [`context.WithTimeout`](https://pkg.go.dev/context#WithTimeout)
- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
