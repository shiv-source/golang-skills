# Queries and scanning

## Read this when

Writing or reviewing pgx `Query`/`QueryRow`/`Exec` calls, row iteration, scanning helpers, named arguments, SQLSTATE
error mapping, or injection boundaries.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- Use context-aware `Query`/`QueryRow`/`Exec`; check `Scan` errors and `pgx.ErrNoRows`. Close rows, check `rows.Err()`,
  and never return `pgx.Rows` from the querying function.
- Pass values as parameters and allowlist identifiers. Never use `SimpleProtocol` for untrusted arguments or query
  rewriting as escaping. Map errors by SQLSTATE, keep SQL/arguments out of logs, and follow `golang` for general
  error/context/injection policy.

## Queries and rows

- `QueryRow` discards extra rows and defers errors to `Scan`; an empty result is `pgx.ErrNoRows`. `Query` rows hold a
  connection until `Close` or iteration ends, so `defer rows.Close()` and a final `rows.Err()` check are required on
  every path. `Exec` returns a command tag; check affected rows where the operation depends on them.
- Pass `pgx.QueryExecMode` as the first argument only when justified. Default `QueryExecModeCacheStatement` prepares and
  caches statements with binary parameters; keep it unless a measured workload or pooler issue requires another mode.
  `SimpleProtocol` re-encodes arguments into SQL and has a security history (v5.14.x); use only trusted fixed SQL.
- `pgx.Identifier{"schema", "table"}.Sanitize()` quotes an already selected trusted identifier; it does not authorize
  user-supplied names. Prefer static SQL; map allowlist keys to fixed fragments for dynamic sort/filter fields.

## Scanning and collection helpers

- Scan directly for small queries; use `pgx.CollectRows`, `CollectOneRow`, `CollectExactlyOneRow`, `ForEachRow`, and
  `RowTo*` helpers (`RowToStructByName`/`ByPos`, address variants, `Lax` only for extra columns) to remove loops. Prefer
  explicit `db` tags and strict name matching; close/check the rows a helper consumes.
- NULL is not Go's zero value: use `*T` only when nil and zero must differ, otherwise `pgtype` or `sql.Null[T]`. Select
  the intended PostgreSQL type and scan into an exact Go type rather than scanning text and converting later. Prefer
  typed scans over `Rows.Values()`. See `types-and-codecs.md` for mappings and codecs.
- Named arguments use `pgx.NamedArgs` (or `StrictNamedArgs` to reject unused keys) with `QueryRewriter`; named syntax is
  convenience, not injection protection. Keep values parameterized and do not build SQL fragments from values.

## Errors, retries, and safety boundaries

- `pgconn.PgError` exposes `Code` (SQLSTATE), `ConstraintName`, and other server fields: match codes such as `23505`
  (unique), `23503` (foreign key), `40001` (serialization), `40P01` (deadlock), and `57014`/`53300`/`57P01` (canceled,
  too many connections, admin shutdown). Use `errors.Is`/`errors.As`, not message strings; map domain errors and log
  identifiers/correlation, not SQL or sensitive parameters.
- Retry only proven-safe work: whole transactions for serialization/deadlock (see `transactions-and-retries.md`), and
  acquisition where pgx marks the failure safe (`pgconn.SafeToRetry`) with bounded backoff. Never retry non-idempotent
  writes or ambiguous network failures. Bound result size/time with context and `statement_timeout`; close rows so
  connections return to the pool, and use indexes/`EXPLAIN` for slow queries instead of a larger pool.

## Bad to good

```go
// Partial: pool is a configured *pgxpool.Pool; ctx is a request context.
// Bad: untrusted text in SQL, rows never closed/checked, message-string matching.
func findUsers(ctx context.Context, pool *pgxpool.Pool, name string) ([]User, error) {
	rows, err := pool.Query(ctx, "select id, name from users where name = '"+name+"'")
	if err != nil {
		return nil, err
	}
	var users []User
	for rows.Next() {
		var u User
		_ = rows.Scan(&u.ID, &u.Name)
		users = append(users, u)
	}
	return users, nil
}
```

```go
// Partial: pool is a configured *pgxpool.Pool; ctx is a request context.
// Good: parameterized query, deferred close, checked iteration, typed collection helper.
func findUsers(ctx context.Context, pool *pgxpool.Pool, name string) ([]User, error) {
	rows, err := pool.Query(ctx, `select id, name from users where name = $1`, name)
	if err != nil {
		return nil, fmt.Errorf("query users: %w", err)
	}
	defer rows.Close()
	users, err := pgx.CollectRows(rows, pgx.RowToStructByName[User])
	if err != nil {
		return nil, fmt.Errorf("scan users: %w", err)
	}
	return users, nil
}
```

## Checklist

- [ ] Context-aware calls; `Scan`/`ErrNoRows`/`Close`/`Err` handled on every path.
- [ ] Values parameterized; identifiers allowlisted; simple protocol absent for untrusted input.
- [ ] Types/nullability explicit; SQLSTATE mapping, retry classification, timeouts, and safe logs reviewed.

## Related references

- Read `types-and-codecs.md` for NULL, numeric, time, JSON, array/range, UUID, and custom codec rules.
- Read `transactions-and-retries.md` for whole-transaction retry and SQLSTATE locking behavior.

## Sources

- [pgx v5.14.1 query documentation](https://pkg.go.dev/github.com/jackc/pgx/v5@v5.14.1#Conn.Query)
- [pgx rows and collection helpers](https://pkg.go.dev/github.com/jackc/pgx/v5@v5.14.1#CollectRows)
- [pgx v5.14.1 CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [PostgreSQL error codes](https://www.postgresql.org/docs/current/errcodes-appendix.html)
