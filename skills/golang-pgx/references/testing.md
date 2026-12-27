# Testing against PostgreSQL

## Read this when

Testing pgx: isolation, migrations, waits, rollback traps, SQLSTATE, types, mocks, CI.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- Test SQL, types, transactions, locks, COPY, LISTEN/NOTIFY on PostgreSQL 15–19 with isolated databases/schemas,
  migrations, deterministic waits, bounded cleanup; mocks cover control flow only. Never `time.Sleep`, share fixtures,
  or commit/log DSNs/credentials; follow the `golang` skill.

## Real PostgreSQL and isolation

- Opt in via env (`PGX_TEST_DATABASE_URL`) or `testing.Short()`; CI runs PostgreSQL 15–19 in containers or a matrix,
  waiting via `pg_isready`/timed ping—not sleep.
- Isolate per package/test with a unique database or schema; `CREATE DATABASE` needs CREATEDB/admin outside a
  transaction; pooled connections vary, so pin `search_path`/session settings in dedicated config. Prefer one migrated
  schema per package plus unique tenant IDs; apply migrations to fresh DBs, asserting schema/version. Parallel tests
  share no rows, pools, or connections.
- Cleanup: `t.Cleanup` is LIFO—register drop before pool close, or one cleanup joins goroutines, closes rows/tx,
  releases acquired conns, closes pool, drops via admin. `Pool.Close` blocks until conns return (leaked acquires block
  it); `t.Context()` cancels before cleanup—use bounded `context.WithTimeout(context.Background(), ...)` for
  close/rollback/drop; never close a `pgx.Conn`/pool during use.

## Deterministic waits and rollback traps

- Never `time.Sleep` for async effects: use bounded `waitFor(ctx, cond)`, channel signaling, or committed `LISTEN` +
  deadline `WaitForNotification` (`pgconn.Timeout(err)`). Bound tests with `context.WithTimeout(t.Context(), ...)`; real
  DB I/O stays outside `synctest`.
- Rollback traps: `LISTEN`/`UNLISTEN` take effect at commit; rollback leaves them unchanged; `NOTIFY` delivers at commit
  and drops on rollback; listeners inside transactions receive after commit/rollback. Commit `LISTEN` before
  notifying/catching up; never subscribe in rolled-back fixtures. `SET` persists on pooled connections,
  `SET LOCAL`/rollback undo it, temp tables and session advisory locks are connection-scoped, and failed statements
  abort the transaction (`25P02`). Pin one `pgx.Conn`/held `*pgxpool.Conn` for session-state tests.

## Errors, types, mocks, race, and CI

- Assert `pgx.ErrNoRows` via `errors.Is`; `pgErr, ok := errors.AsType[*pgconn.PgError](err)`; require `ok` and match
  `pgErr.Code` (`23505`, `40001`, `40P01`, `25P02`) and constraint fields, not message text. Real errors need
  PostgreSQL; injected `PgError` tests mappers only; `pgconn.SafeToRetry` classifies retries.
- Assert exact scan types/round-trips (numeric, timestamptz, JSON, arrays/ranges, UUID via
  `pgtype`/`sql.Null[T]`/pointers), test limit boundaries (max-1/max/max+1); NULL into non-nullable targets must error.
- `github.com/pashagolub/pgxmock/v5` (matching pgx v5) or fakes fit control-flow only: error mapping, retry/backoff,
  commit/rollback order, cancellation—not SQL, constraints, codecs, isolation, COPY, pools, LISTEN/NOTIFY. Call
  `ExpectationsWereMet`/`Close(ctx)`; regex matches prove nothing.
- Parallel tests need isolated DBs/schemas, connections, and pool reset. Run `go test -count=1 -race ./...` and
  `go test -shuffle=on ./...` (format/vet/lint per repo); integration job runs on PostgreSQL 15–19 with timeouts.
  DSNs/TLS roots come from env/CI secrets; never commit/log/print DSNs, passwords, or sensitive rows; redact artifacts;
  skip per policy or fail loudly without the DSN.

## Bad to good

```go
// Bad: shared DB, no cleanup, sleep wait, string match.
func TestAccountAudit(t *testing.T) {
	ctx := context.Background()
	pool, _ := pgxpool.New(ctx, os.Getenv("PGX_TEST_DATABASE_URL"))
	_, _ = pool.Exec(ctx, "insert into accounts (id) values (7)")
	time.Sleep(100 * time.Millisecond)
	var n int
	if err := pool.QueryRow(ctx, "select count(*) from audit_log").Scan(&n); err != nil || n != 1 {
		t.Fatalf("audit row: n=%d err=%v", n, err)
	}
}
```

```go
// Partial: testDB migrates a unique DB and closes its pool before drop; waitFor polls.
func TestAccountAudit(t *testing.T) {
	ctx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()
	pool := testDB(t, ctx)
	if _, err := pool.Exec(ctx, `insert into accounts (id) values ($1)`, 7); err != nil {
		t.Fatal(err)
	}
	if err := waitFor(ctx, func(ctx context.Context) (bool, error) {
		var n int
		err := pool.QueryRow(ctx, `select count(*) from audit_log where account_id = 7`).Scan(&n)
		return n == 1, err
	}); err != nil {
		t.Fatal(err)
	}
}
```

## Checklist

- [ ] Real PostgreSQL 15–19 opt-in tests: isolated DB/schema, migrations, deterministic waits, cleanup without
      leaks/close races.
- [ ] Rollback/session-state traps, SQLSTATE/type/retry checks, mocks only control flow, race tests, env-sourced
      secrets.

## Related references

- Read `connections-and-pool.md` for pools, TLS, shutdown.
- Read `transactions-and-retries.md` for rollback and session state.

## Sources

- [Go testing](https://pkg.go.dev/testing)
- [CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [LISTEN](https://www.postgresql.org/docs/current/sql-listen.html)
- [Error codes](https://www.postgresql.org/docs/current/errcodes-appendix.html)
- [pgxmock v5](https://pkg.go.dev/github.com/pashagolub/pgxmock/v5)
- [Go errors](https://pkg.go.dev/errors)
