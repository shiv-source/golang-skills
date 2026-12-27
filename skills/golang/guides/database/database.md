# Database

## Read this when

Writing, reviewing, or debugging SQL, transactions, pools, migrations, a driver, or `sqlc` in Go 1.27. JSON is in
`../data-json-io/data-json-io.md`; files and paths are in `../os-and-files/os-and-files.md`; injection and secrets are
in `../security/security.md`.

**Version:** Go 1.27.x. `sql.Null[T]` is Go 1.22+; `sql.ConvertAssign` and `driver.RowsColumnScanner` are Go 1.27.

## Hard rules

- Open `*sql.DB` once at startup and inject it; it is a pool, not a connection.
- Use `QueryContext`, `QueryRowContext`, `ExecContext`, and `BeginTx` on request paths. The context-free variants use
  `context.Background` and cannot cancel.
- Injection and identifier rules: `../security/security.md`.
- `defer rows.Close()` after a successful query; check `rows.Err()` after the loop and never return `*sql.Rows` from the
  querying function.
- Map `sql.ErrNoRows` to a domain error at the store boundary; it is not a failure.
- Every transaction gets `defer tx.Rollback()` and a checked `Commit`; never hold one open across an HTTP call, a
  publish, or user interaction.
- Migrations are versioned, forward-only, immutable once applied, and run by one locked runner.

## Pool

- `sql.Open` may not connect; `PingContext` proves the DSN and network.
- `SetMaxOpenConns` caps this process. Multiply by replica count and compare with the database's real limit. `0` means
  unlimited; never ship it.
- Keep `SetMaxIdleConns` near `SetMaxOpenConns`. Set `SetConnMaxLifetime` below the proxy or database idle timeout and
  `SetConnMaxIdleTime` to reclaim idle capacity; both expire lazily, on reuse.
- `db.Stats()` reports `WaitCount` and `WaitDuration`; rising waits mean a small pool or slow queries. Close the pool at
  shutdown after in-flight requests.

## Queries and rows

```go
rows, err := s.db.QueryContext(ctx,
	`SELECT id, name FROM users WHERE account_id = $1`, accountID)
if err != nil {
	return nil, fmt.Errorf("query users: %w", err)
}
defer func() { _ = rows.Close() }()

for rows.Next() {
	var u User
	if err := rows.Scan(&u.ID, &u.Name); err != nil {
		return nil, fmt.Errorf("scan user: %w", err)
	}
	users = append(users, u)
}
if err := rows.Err(); err != nil {
	return nil, fmt.Errorf("iterate users: %w", err)
}
```

- `QueryRowContext` defers its error to `Scan`; check the `Scan` error.
- Scan into the column's Go type in select order; a silent conversion happens in the driver, out of your sight.
- Use `sql.Null[T]` for a nullable column, or a pointer when empty and zero must differ.
- `rows.Close` is idempotent and required before the connection returns to the pool; the `defer` covers an early return
  and a `Scan` failure.

## Transactions

```go
tx, err := s.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelSerializable})
if err != nil {
	return fmt.Errorf("begin transfer: %w", err)
}
defer tx.Rollback()
// tx.ExecContext and tx.QueryContext for each statement
if err := tx.Commit(); err != nil {
	return fmt.Errorf("commit transfer: %w", err)
}
```

- `BeginTx` binds the transaction to one connection and rolls it back when `ctx` is canceled; the following `Commit`
  then fails.
- Choose isolation from the anomaly you must prevent. `LevelDefault` differs by database, and an unsupported level is an
  error.
- A serialization failure or deadlock is retryable: retry the whole transaction with a bounded count and jittered
  backoff. Never retry a non-idempotent side effect.
- Set a statement timeout (`statement_timeout`, `max_execution_time`) or a context deadline as a backstop. `Rollback`
  after `Commit` returns `sql.ErrTxDone` and does not undo the commit; a deferred `tx.Rollback()` can ignore
  `sql.ErrTxDone`.

## `sql.Conn` and session state

- `db.Conn(ctx)` checks out one connection for session-scoped state: `SET search_path`, `SET timezone`, advisory locks,
  `LISTEN`/`NOTIFY`, or a temporary table. Keep the section short because it holds a pool slot.
- `database/sql` resets session state only when the driver implements `driver.SessionResetter`; verify your driver and
  do not rely on an implicit reset. `Close` can return a connection with `search_path`, timezone, and settings intact,
  so a later request can inherit another tenant's schema or clock. Before `Close`, run `RESET ALL` (or `DISCARD ALL`
  where supported) on every path, including errors, and roll back an open transaction. When state cannot be reset
  reliably, use a dedicated connection or pool per tenant.
- `Conn.Raw` exposes the driver connection for one callback only. A `Conn` after `Close` returns `sql.ErrConnDone`; a
  `Tx` after commit or rollback returns `sql.ErrTxDone`.

## Locking and concurrent writes

- Use `SELECT ... FOR UPDATE` only inside a transaction and lock rows in a consistent order; `SKIP LOCKED` is for
  queue-style workers where skipping is safe, not for correctness-critical reads.
- Prefer optimistic concurrency (`version` column or compare-and-swap `UPDATE`) when conflicts are rare; return a
  conflict to the caller instead of overwriting another writer.
- Use `INSERT ... ON CONFLICT`/upserts for idempotent writes; make the conflict target explicit and return the row when
  the caller needs it.
- Keep transactions short, avoid network calls between acquire and commit, and set lock/statement timeouts so a stuck
  transaction cannot pin a worker.

## Prepared statements

- Use `db.PrepareContext` for statements executed repeatedly; it returns a `*sql.Stmt` that is safe for concurrent use
  and must be closed with `Stmt.Close`. The prepare context does not govern execution.
- A `*sql.Stmt` prepared on a `*sql.DB` survives pool churn and re-prepares on new connections; one prepared on a
  `*sql.Tx` or `*sql.Conn` is bound to that connection and unusable after it closes.
- Call `Stmt.QueryContext`/`ExecContext` so execution honors the request context; for one-off statements,
  `db.QueryContext`/`ExecContext` is simpler.
- Placeholders bind values only; never interpolate user input as identifiers, even with prepared statements
  (`../security/security.md`).

## Drivers, `sqlc`, and 1.27 APIs

- Postgres: `github.com/jackc/pgx/v5`, via `stdlib` adapter for `database/sql` or native API for `CopyFrom` and
  `LISTEN`; `github.com/lib/pq` is a `database/sql` driver without pgx features.
- MySQL: `github.com/go-sql-driver/mysql`. SQLite: `modernc.org/sqlite` for pure Go, `github.com/mattn/go-sqlite3` when
  cgo is acceptable.
- Placeholders and types differ by driver (`$1` on Postgres, `?` on MySQL and SQLite); recheck a query copied between
  databases.
- `sqlc` generates typed functions from SQL at build time. Regenerate in CI, do not hand-edit generated code, and follow
  the repository on checking it in.
- `sql.ConvertAssign` (Go 1.27) copies a `driver.Value` into a destination for driver authors; application code calls
  `Scan`.
- `driver.RowsColumnScanner` (Go 1.27) adds `NextRow` and `ScanColumn` so a driver scans into the caller's destination;
  relevant only to driver work.

## Migrations

- Use one tool and one directory: `goose`, `golang-migrate`, or the repository's runner. Do not add a second; options
  are in `../popular-libraries/data-and-messaging.md`.
- Expand/contract for a rolling deploy: add the new shape, dual-write and backfill, switch reads, then remove the old
  shape. Never drop a column in the release that stops writing it.
- An applied migration is immutable; fix a mistake with a new migration. Keep migrations ordered and idempotent where
  the tool allows.
- Test against a copy of the production schema. Run migrations as a separate deploy step or under an advisory lock,
  never from every replica at startup.
- Migration tests cover fresh install, upgrade from the current production schema, backfill idempotence, and
  rollback/forward-recovery expectations. Run them against a container/real database in CI, including two migrators
  racing, and assert the application still works during expand/contract.

## Checklist

- [ ] `*sql.DB` is opened once, injected, and closed at shutdown.
- [ ] Every request-path query uses a `...Context` method with caller context.
- [ ] `rows.Close` is deferred and `rows.Err()` is checked after the loop.
- [ ] `sql.ErrNoRows` maps to a domain error at the store boundary.
- [ ] Every transaction has a deferred rollback, checked commit, and no network call inside.
- [ ] Migrations are ordered, immutable, reviewed, and run once under a lock.
- [ ] `go vet ./...`, `go test ./...`, and a query test against a real database pass.

## Related references

- Read `../errors/errors.md` for wrapping and mapping `sql.ErrNoRows` at boundaries.
- Read `../context/context.md` for cancellation, deadlines, and `QueryContext` propagation.

## Sources

- [`database/sql`](https://pkg.go.dev/database/sql)
- [`database/sql/driver`](https://pkg.go.dev/database/sql/driver)
- [Accessing relational databases](https://go.dev/doc/database/)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [`pgx`](https://github.com/jackc/pgx)
- [`sqlc`](https://docs.sqlc.dev)
- [`goose`](https://github.com/pressly/goose)
