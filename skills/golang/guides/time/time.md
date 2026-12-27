# Time and Scheduling

## Read this when

Working with `time.Time`, durations, deadlines, time zones, timers, tickers, retries, cron-like schedules, or
clock-dependent code.

**Version:** Go 1.27.x. `time/tzdata` is available to embed the IANA database; `testing/synctest` is stable since Go
1.25. Use `time.Duration` everywhere a span is described.

## Hard rules

- Store and transmit instants in UTC; convert to a named location only for display, parsing, or calendar rules. Never
  rely on the server's local zone.
- Use `time.Duration` for spans, not unitless integers; parse and validate durations at the configuration boundary and
  document units in APIs.
- Measure elapsed time with the monotonic clock (`time.Since`, `time.Until`), not by subtracting serialized wall-clock
  timestamps.
- Propagate deadlines through `context.Context`; do not create an independent timeout deep in a call chain or replace
  the caller's context with `context.Background()`.
- Stop tickers/timers when their lifecycle must end; unreferenced ones are GC-recoverable since Go 1.23. Do not sleep in
  polling loops when a context, channel, or timer can wake the goroutine.
- Schedule work with explicit timezone, overlap, cancellation, retry, and observability rules; a timer firing is not
  proof the work ran once.

## Route this topic

| Task or need                                                             | Read                                                 |
| ------------------------------------------------------------------------ | ---------------------------------------------------- |
| Durations, monotonic clocks, elapsed time, parsing, and clock injection  | [durations-and-clocks.md](durations-and-clocks.md)   |
| UTC storage, locations, DST, calendars, dates, formatting, and parsing   | [zones-and-calendars.md](zones-and-calendars.md)     |
| Timers, tickers, backoff, cron-like work, shutdown, and scheduling tests | [timers-and-scheduling.md](timers-and-scheduling.md) |

Load the hub plus the leaf for the task; load a second leaf only for a cross-layer review.

## Related references

- Read `../context/context.md` for deadlines, cancellation, and cause propagation.
- Read `../testing/time-and-concurrency.md` for `synctest` and deterministic clock tests.

## Sources

- [`time` package](https://pkg.go.dev/time)
- [`time/tzdata`](https://pkg.go.dev/time/tzdata)
- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [IANA Time Zone Database](https://www.iana.org/time-zones)
- [RFC 3339: Date and Time on the Internet](https://www.rfc-editor.org/rfc/rfc3339)
