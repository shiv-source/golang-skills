# Types and codecs

## Read this when

Mapping PostgreSQL values to Go, NULL/numeric/time/JSON/UUID/array/range data, or registering enums/composites/domains
and custom codecs in pgx v5.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- Choose column and Go destination together; scan NULL into `*T` only when nil and zero differ, else
  `pgtype`/`sql.Null[T]`. Keep exact values exact: no `float64` money, silent overflow, or zone-less `timestamp`;
  validate JSON/UUID/array shapes.
- Register custom types per connection (`AfterConnect`/`LoadType(s)`); never share or mutate `pgtype.Map` concurrently;
  follow `golang`.

## Standard mappings and NULLs

- Built-in codecs cover booleans, integers, floats, text/bytea, dates/timestamps, UUID, JSON, XML, network types,
  arrays/ranges; hstore, ltree, enums, domains, composites need registration for binary support. Prefer direct Go types
  (`bool`, sized integers, `string`, `[]byte`, `netip.Addr`, `netip.Prefix`, `time.Time`) if semantics match; use
  `pgtype`/`sql.Null[T]` for nullable/valid-flag values. Verify destinations with `Scan`, not type name.
- `pgx.Row.Scan` returns `pgx.ErrNoRows` (match `errors.Is`) only when no row returns; NULL into a non-nullable
  destination is a scan error. Check both; keep nullable wrappers explicit at DTO/domain boundaries.

## Exact numbers, time, and structured values

- Use integer minor units or `pgtype.Numeric` (or a reviewed decimal adapter) for money/exact decimal arithmetic;
  `float4`/`float8` are approximations. Check bounds before narrowing; v5.14 rejects `float4`/`float8` outside `int64`
  when scanning into Go integers and always rejects ragged arrays when encoding—treat errors as data errors, not a lossy
  type cue.
- `timestamptz` is an instant; scan into `time.Time` and choose the display zone. `timestamp` has no zone; never attach
  a server-local zone silently. Set timestamp/timestamptz `ScanLocation` deliberately; check `interval` fits
  `time.Duration` (~292 years; v5.14 errors).
- JSON/JSONB use `[]byte`/`string`/`json.RawMessage` or typed structs; validate before trusting fields and distinguish
  SQL NULL from JSON `null`. Validate UUID text (36-char hyphen positions; v5.14 rejects malformed dashes) or use
  `pgtype.UUID`/tested Go 1.27 `uuid` adapter. Prefer `netip.Addr`/`netip.Prefix` for inet/cidr; copy `[]byte` from
  `RawValues`/`pgtype.DriverBytes` before retaining.

## Arrays, ranges, and custom types

- Go slices map to arrays; preserve dimensionality and reject ragged input. Use `pgtype` range/multirange for bound
  inclusivity and NULL/empty distinctions (empty is not NULL). Test empty, NULL, one-element, multi-dimensional cases.
- Enums often scan as strings or named string types; validate against the allowlist and register for binary/`CopyFrom`.
  Composites/domains need `AfterConnect` `TypeMap` registration via `LoadType`/`LoadTypes` (v5.14: unquoted names fold
  lower case; uppercase/special characters or reserved words need double quotes; types outside `search_path` need schema
  qualification; unknown names now error). Neither loads hstore/ltree extension base types—look up their OIDs (e.g.
  `pg_type`) and `RegisterType` `pgtype.HstoreCodec`/`pgtype.LtreeCodec` (and `ArrayCodec` types if needed). Custom
  binary formats need a registered `Codec` first. `sql.Scanner`/`driver.Valuer` work in pgx; pgx stdlib implements Go
  1.27 `driver.RowsColumnScanner`—test scanner paths through it. Keep codecs source-backed and round-trip tested for
  NULL, zero, malformed, and maximum values.

## Bad to good

```go
// Partial: pool, ctx, id, Invoice are app-supplied (ID pgtype.UUID, TotalCents int64, PaidAt *time.Time).
// Bad: lossy float conversion and coalesced timestamp hide precision and NULL.
func loadInvoice(ctx context.Context, pool *pgxpool.Pool, id pgtype.UUID) (Invoice, error) {
	var inv Invoice
	var total float64
	var paidAt time.Time
	err := pool.QueryRow(ctx, `select id, status, total::float8, coalesce(paid_at, 'epoch') from invoices where id = $1`, id).
		Scan(&inv.ID, &inv.Status, &total, &paidAt)
	inv.TotalCents = int64(total)
	inv.PaidAt = &paidAt
	return inv, err
}
```

```go
// Partial: pool, ctx, id, Invoice are app-supplied (ID pgtype.UUID, TotalCents int64, PaidAt *time.Time).
// Good: exact integer minor units, UUID scan, and explicit nullable timestamp.
func loadInvoice(ctx context.Context, pool *pgxpool.Pool, id pgtype.UUID) (Invoice, error) {
	var inv Invoice
	err := pool.QueryRow(ctx, `select id, status, total_cents, paid_at from invoices where id = $1`, id).
		Scan(&inv.ID, &inv.Status, &inv.TotalCents, &inv.PaidAt)
	if err != nil {
		return Invoice{}, fmt.Errorf("load invoice: %w", err)
	}
	return inv, nil
}
```

## Checklist

- [ ] Column and Go destination agree; NULL/empty/zero distinctions tested.
- [ ] Money/decimal exact; overflow, timezone, JSON/UUID, array/range shapes covered.
- [ ] Registration per connection at setup; no shared map; malformed/max-value tests pass.

## Related references

- `queries-and-scanning.md` — typed scans, collection helpers, error mapping.
- `transactions-and-retries.md` — transaction boundaries around custom setup/writes.

## Sources

- [CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [pgtype](https://pkg.go.dev/github.com/jackc/pgx/v5/pgtype@v5.14.1)
- [pgx v5](https://pkg.go.dev/github.com/jackc/pgx/v5@v5.14.1)
- [PostgreSQL data types](https://www.postgresql.org/docs/current/datatype.html)
