# Types and codecs

## Read this when

Mapping PostgreSQL values to Go, handling NULL/numeric/time/JSON/UUID/array/range data, or registering enums,
composites, domains, and custom codecs in pgx v5.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- Choose the PostgreSQL column type and Go destination together; scan NULL into `*T` only when nil and zero must differ,
  otherwise `pgtype` or `sql.Null[T]`. Keep exact values exact: no `float64` money, silent overflow, or zone-less
  `timestamp`; validate JSON/UUID/array shapes.
- Register custom types per connection (`AfterConnect`/`LoadType(s)`); never share or mutate a `pgtype.Map`
  concurrently. Follow `golang` for conversion and validation.

## Standard mappings and NULLs

- Built-in codecs cover booleans, integers, floats, text/bytea, dates/timestamps, UUID, JSON, XML, network types,
  arrays/ranges; hstore, ltree, enums, domains, composites need registration for binary support. Prefer direct Go types
  (`bool`, sized integers, `string`, `[]byte`, `netip.Addr`, `netip.Prefix`, `time.Time`) if semantics match; use
  `pgtype` or `sql.Null[T]` for nullable/valid-flag values. Verify the destination with `Scan`, not its type name.
- `pgx.Row.Scan` returns `pgx.ErrNoRows` (match with `errors.Is`) only when no row is returned; a NULL column into a
  non-nullable destination is a scan error. Check both; keep nullable wrappers explicit at DTO/domain boundaries.

## Exact numbers, time, and structured values

- Use integer minor units or `pgtype.Numeric` (or a reviewed decimal adapter) for money/exact decimal arithmetic;
  `float4`/`float8` are approximations. Check bounds before narrowing; v5.14 rejects `float4`/`float8` outside `int64`
  when scanning into Go integers and always rejects ragged arrays when encoding—treat errors as data errors, not a cue
  for a lossy type.
- `timestamptz` is an instant; scan into `time.Time` and choose the display zone. `timestamp` has no zone; do not attach
  a server-local zone silently. Set timestamp/timestamptz `ScanLocation` deliberately, and check an `interval` fits
  `time.Duration` (roughly 292 years; v5.14 errors if not).
- JSON/JSONB use `[]byte`/`string`/`json.RawMessage` or typed structs; validate before trusting fields and distinguish
  SQL NULL from JSON `null`. Validate UUID text (36-character hyphen positions; v5.14 rejects malformed dashes) or use
  `pgtype.UUID`/a tested Go 1.27 `uuid` adapter. Prefer `netip.Addr`/`netip.Prefix` for inet/cidr; copy `[]byte` from
  `RawValues`/`pgtype.DriverBytes` before retaining.

## Arrays, ranges, and custom types

- Go slices map to PostgreSQL arrays; preserve dimensionality and reject ragged input. Use `pgtype` range/multirange
  support for bound inclusivity and NULL/empty distinctions (empty is not NULL). Test empty, NULL, one-element, and
  multi-dimensional cases.
- Enums often scan as strings or named string types; validate against the allowlist and register for binary/`CopyFrom`.
  Composites/domains need `AfterConnect` `TypeMap` registration (`LoadType`/`LoadTypes`, v5.14 SQL-name rules); neither
  loads hstore/ltree extension base types—look up their OIDs (e.g. `pg_type`) and `RegisterType`
  `pgtype.HstoreCodec`/`pgtype.LtreeCodec` (and `ArrayCodec` types if needed). Custom binary formats need a registered
  `Codec` first. `sql.Scanner`/`driver.Valuer` work in pgx; pgx stdlib implements Go 1.27
  `driver.RowsColumnScanner`—test scanner paths through it. Keep codecs source-backed and round-trip tested for NULL,
  zero, malformed, and maximum values.

## Bad to good

```go
// Partial: pool, ctx, id, and Invoice are app-supplied (Total float64, PaidAt time.Time).
// Bad: lossy numeric conversion and a non-nullable timestamp for a nullable column.
func loadInvoice(ctx context.Context, pool *pgxpool.Pool, id string) (Invoice, error) {
	var inv Invoice
	err := pool.QueryRow(ctx, `select id, status, total::float8, paid_at from invoices where id = $1`, id).
		Scan(&inv.ID, &inv.Status, &inv.Total, &inv.PaidAt)
	return inv, err
}
```

```go
// Partial: pool, ctx, id, and Invoice are app-supplied (ID pgtype.UUID, TotalCents int64, PaidAt *time.Time).
// Good: exact integer minor units, UUID validation, and an explicit nullable timestamp.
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

- [ ] SQL column and Go destination agree; NULL/empty/zero distinctions tested.
- [ ] Money/decimal exact; overflow, time zone, JSON/UUID, and array/range shapes covered.
- [ ] Custom registration is per connection during setup; no shared map use; malformed/max-value tests pass.

## Related references

- Read `queries-and-scanning.md` for typed scans, collection helpers, and error mapping.
- Read `transactions-and-retries.md` for transaction boundaries around custom setup and writes.

## Sources

- [pgx v5.14.1 CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [pgtype v5.14.1 documentation](https://pkg.go.dev/github.com/jackc/pgx/v5/pgtype@v5.14.1)
- [pgx v5 package documentation](https://pkg.go.dev/github.com/jackc/pgx/v5@v5.14.1)
- [PostgreSQL data types](https://www.postgresql.org/docs/current/datatype.html)
