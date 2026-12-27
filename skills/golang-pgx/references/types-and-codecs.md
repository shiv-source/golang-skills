# Types and codecs

## Read this when

Mapping PostgreSQL values to Go, handling NULL/numeric/time/JSON/UUID/array/range data, or registering enums,
composites, domains, and custom codecs in pgx v5.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- Choose the PostgreSQL column type and Go destination together; scan NULL into `*T` only when nil and zero must differ,
  otherwise `pgtype` or `sql.Null[T]`. Keep exact values exact: no `float64` for decimal/money, no silent overflow, no
  zone-less `timestamp` assumptions; use `timestamptz` for instants and validate JSON/UUID/array shapes.
- Register custom types on the connection that uses them (`AfterConnect`/`LoadType(s)`); never mutate a shared
  `pgtype.Map` concurrently after use. Follow `golang` for general conversion and validation rules.

## Standard mappings and NULLs

- pgx maps booleans, integers, floats, text/bytea, dates/timestamps, UUID, arrays, ranges, JSON, XML, hstore, ltree,
  network types, and common composites through default codecs. Prefer direct Go types (`bool`, sized integers, `string`,
  `[]byte`, `netip.Addr`, `netip.Prefix`, `time.Time`) when they preserve semantics; use `pgtype` or `sql.Null[T]` for
  nullable/valid-flag values. Verify the actual destination with `Scan`, not the type name alone.
- `Scan` returns `pgx.ErrNoRows` only for no row; a NULL column into a non-nullable destination is a scan error. Check
  both, and keep nullable wrappers explicit at DTO/domain boundaries.

## Exact numbers, time, and structured values

- Use integer minor units or `pgtype.Numeric` (or a reviewed decimal adapter) for money/exact decimal arithmetic;
  `float4`/`float8` are approximations. Check bounds before narrowing to `int32`/`int64`; v5.14 tightened overflow and
  ragged-array handling—treat scan errors as data errors, not permission to try a lossy type.
- `timestamptz` is an instant; scan into `time.Time` and choose the display zone. `timestamp` has no zone; do not attach
  a server-local zone silently. Set scan locations deliberately for legacy timestamp codecs, and check `interval` fits
  `time.Duration` (roughly 292 years; v5.14 errors on overflow).
- JSON/JSONB use `[]byte`/`string`/`json.RawMessage` or typed structs; validate before trusting fields and distinguish
  SQL NULL from JSON `null`. Validate UUID text (standard 36-character hyphen positions; v5.14 rejects malformed dash
  placement) or use `pgtype.UUID`/a reviewed adapter. Prefer `netip.Addr`/`netip.Prefix` for inet/cidr, and copy
  `[]byte` values when retaining driver buffers.

## Arrays, ranges, and custom types

- Go slices map to PostgreSQL arrays; preserve dimensionality and reject ragged input before sending. Use `pgtype`
  range/multirange support for bound inclusivity and NULL/empty distinctions (empty is not NULL). Test empty, NULL,
  one-element, and multi-dimensional cases.
- Enums often scan as strings or named string types; validate membership against the application allowlist.
  Composites/domains and custom binary formats need `AfterConnect` registration via a per-connection `TypeMap`
  (`LoadType`/`LoadTypes`, with v5.14 SQL-name rules) or a custom `Codec` registered before first use.
  `sql.Scanner`/`driver.Valuer` are honored; verify Go 1.27 `database/sql` scanner paths through the actual stdlib
  driver. Keep custom codecs source-backed and round-trip tested for NULL, zero, malformed, and maximum values.

## Bad to good

```go
// Partial: pool is *pgxpool.Pool; ctx, id, and Invoice are app-supplied (Total float64, PaidAt time.Time).
// Bad: lossy numeric conversion and a non-nullable timestamp for a nullable column.
func loadInvoice(ctx context.Context, pool *pgxpool.Pool, id string) (Invoice, error) {
	var inv Invoice
	err := pool.QueryRow(ctx, `select id, status, total::float8, paid_at from invoices where id = $1`, id).
		Scan(&inv.ID, &inv.Status, &inv.Total, &inv.PaidAt)
	return inv, err
}
```

```go
// Partial: pool is *pgxpool.Pool; ctx, id, and Invoice are app-supplied (ID pgtype.UUID, TotalCents int64, PaidAt *time.Time).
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
- [ ] Custom registration happens per connection during setup; no shared map mutation; malformed/max-value tests pass.

## Related references

- Read `queries-and-scanning.md` for typed scans, collection helpers, and error mapping.
- Read `transactions-and-retries.md` for transaction boundaries around custom setup and writes.

## Sources

- [pgx v5.14.1 CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [pgtype v5.14.1 documentation](https://pkg.go.dev/github.com/jackc/pgx/v5/pgtype@v5.14.1)
- [pgx v5 package documentation](https://pkg.go.dev/github.com/jackc/pgx/v5@v5.14.1)
- [PostgreSQL data types](https://www.postgresql.org/docs/current/datatype.html)
