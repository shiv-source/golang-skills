# Time Zones and Calendars

## Read this when

Storing timestamps, parsing user-entered dates, converting time zones, doing
date arithmetic, or handling DST, leap days, and month boundaries.

**Version:** Go 1.27.x. `time.Location` uses the IANA database; check
`time.LoadLocation` errors and plan for tzdata in minimal images.

## Hard rules

- Store and transmit instants in UTC. Keep the user's timezone as a separate
  validated value when display or calendar rules need it.
- Never use `time.Local` implicitly. Load an explicit location and handle its
  error; an unknown zone name is invalid input, not a silent fallback to UTC.
- Use `AddDate` for calendar days/months/years and `Add` for elapsed durations;
  they differ around DST and month ends.
- Validate date-only values separately from instants. A birthday or billing
  date has no timezone; do not invent midnight in a server-local zone.
- Use RFC 3339 for wire instants and document precision (seconds vs
  nanoseconds) and offset expectations. Do not infer a zone from formatting.
- Test DST transitions, ambiguous local times, month ends, leap days, and
  users in a different timezone from the server.

## Locations and storage

```go
loc, err := time.LoadLocation("Europe/Berlin")
if err != nil {
	return fmt.Errorf("load timezone: %w", err)
}
```

- Import `time/tzdata` when the binary must work in a stripped image without
  OS zoneinfo files; embedding adds size, so document the choice.
- Validate location names at configuration or request boundaries and cache
  parsed locations rather than calling `LoadLocation` in a hot loop.
- Convert at the presentation boundary:

```go
local := instant.In(loc)
label := local.Format(time.RFC3339)
```

- Database columns should preserve the instant and its timezone semantics:
  use a timestamp-with-time-zone type when the database supports it, otherwise
  store UTC and keep the zone separately. Check driver mapping in
  `../database/database.md`.

## Calendar arithmetic

- `t.AddDate(0, 1, 0)` can land on a different day at month end; decide whether
  to clamp, roll, or reject, and test it.
- Add elapsed durations for deadlines and timeouts; add calendar units for
  business rules such as “next billing date.”
- A DST transition can skip or repeat a local wall time. Define policy:
  reject nonexistent times, choose an offset for ambiguous times, or store
  the UTC instant.
- Business-day and holiday rules need an explicit calendar; do not encode them
  as weekday arithmetic in hand-written loops.

## Parsing and formatting

- Accept only documented layouts; prefer RFC 3339 for instants and ISO
  `2006-01-02` for date-only values. Reject inputs with extra time or offset
  when the contract is date-only.
- Use `time.ParseInLocation` for a local value with a known zone; use
  `time.Parse` for values that carry their own offset.
- Preserve or normalize precision deliberately; truncation to seconds can
  change ordering and expiry.
- Never parse a timestamp and assume it is UTC without checking the input
  contract.

## Checklist

- [ ] Instants persist and cross services in UTC; zones are explicit at input
      and output boundaries.
- [ ] Every location is validated; `LoadLocation` errors are handled, and
      minimal deployments provide tzdata.
- [ ] Calendar arithmetic uses `AddDate` with defined month-end and DST policy.
- [ ] Date-only fields are distinct from instants.
- [ ] Tests cover DST gaps/overlaps, month ends, leap day, and non-server zones.

## Related references

- Read `durations-and-clocks.md` for monotonic elapsed time and clock injection.
- Read `../data-json-io/data-json-io.md` for JSON time and duration encoding.

## Sources

- [`time.LoadLocation`](https://pkg.go.dev/time#LoadLocation)
- [`time/tzdata`](https://pkg.go.dev/time/tzdata)
- [IANA Time Zone Database](https://www.iana.org/time-zones)
- [RFC 3339](https://www.rfc-editor.org/rfc/rfc3339)
