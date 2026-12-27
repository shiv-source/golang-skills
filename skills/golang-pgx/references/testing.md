# Testing against PostgreSQL

## Read this when

Testing pgx: isolation, migrations, waits, rollback, SQLSTATE, types, mocks, CI.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- Test SQL, types, transactions, LISTEN/NOTIFY on PostgreSQL 15–19 with isolated DBs/schemas, migrations, deterministic
  waits, bounded cleanup; mocks cover control flow only. Never `time.Sleep`, share fixtures, or commit/log DSNs; follow
  `golang`.

## Real PostgreSQL and isolation

- Opt in via env (`PGX_TEST_DATABASE_URL`) or build tag; skip when `testing.Short()` or env missing so `go test ./...`
  needs no PostgreSQL. CI runs PostgreSQL 15–19 containers/matrix, waiting with `pg_isready`/timed ping—not sleep.
- Isolate per package/test with a unique database or schema; `CREATE DATABASE` needs CREATEDB/admin outside
  transactions. Prefer one migrated schema per package plus unique tenant IDs; test migrations on fresh DBs. Parallel
  tests share no rows, pools, or conns.
- Cleanup: `t.Cleanup` is LIFO—register drop before pool close, or one cleanup joins goroutines, closes rows/tx,
  releases conns, closes pool, drops via admin. `Pool.Close` blocks until conns return (leaked acquires block it);
  `t.Context()` cancels before cleanup—use bounded `context.Background()` timeout for close/rollback/drop; never close a
  `pgx.Conn`/pool during use.

## Deterministic waits and rollback traps

- Never `time.Sleep` to synchronize: use bounded `waitFor(ctx, cond)`, channels, or committed `LISTEN` + deadline
  `WaitForNotification` (`pgconn.Timeout(err)`). Bound tests with `context.WithTimeout(t.Context(), ...)`; real DB I/O
  stays outside `synctest`.
- Rollback traps: `LISTEN`/`UNLISTEN` apply at commit, not rollback; `NOTIFY` delivers at commit and drops on rollback;
  transactional listeners receive after commit/rollback. Commit `LISTEN` before notifying/catching up, never in
  rolled-back fixtures. `SET` persists on pooled connections after commit; rollback undoes transactional `SET`;
  `SET LOCAL` reverts at commit or rollback; temp tables/session advisory locks are connection-scoped; failed statements
  abort tx (`25P02`). Pin one `pgx.Conn`/held pool conn for session tests.

## Errors, types, mocks, race, and CI

- Assert `pgx.ErrNoRows` via `errors.Is`; `pgErr, ok := errors.AsType[*pgconn.PgError](err)`; require `ok`, match
  `pgErr.Code` (`23505`, `40001`, `40P01`, `25P02`), not message text. Injected `PgError` tests mappers; real errors
  need PostgreSQL. `pgconn.SafeToRetry` covers pre-send errors—not SQLSTATE retryability or business idempotency; map
  `40001`/`40P01` for whole-tx retries.
- Assert exact scan types/round-trips (numeric, timestamptz, JSON, arrays/ranges, UUID;
  `pgtype`/`sql.Null[T]`/pointers), max-1/max/max+1 boundaries; NULL into non-nullables must error.
- `github.com/pashagolub/pgxmock/v6` (wraps pgx v5) or fakes fit control flow only: error mapping, retry/backoff,
  commit/rollback order, cancellation—not SQL, constraints, isolation, COPY, pools, LISTEN/NOTIFY. `ExpectationsWereMet`
  and `Close` must pass (`Close(ctx)` on `PgxConnIface`, `Close()` on `PgxPoolIface`); regex matches prove nothing.
- Parallel tests isolate DBs/schemas/conns/pools; never share pools across tests or call `Pool.Reset()` while another
  test depends on its connections. Run `go test -count=1 -race ./...` and `-shuffle=on` (format/vet/lint per repo);
  integration job runs PostgreSQL 15–19 with timeouts. DSNs/TLS roots from env/CI secrets; never commit/log/print DSNs,
  passwords, or sensitive rows; redact artifacts; skip or fail per policy without DSN.

## Bad to good

```go
// Bad: shared DB, no isolation, sleep wait.
func TestAccountAudit(t *testing.T) {
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, os.Getenv("PGX_TEST_DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if _, err := pool.Exec(ctx, "insert into accounts (id) values (7)"); err != nil {
		t.Fatal(err)
	}
	time.Sleep(100 * time.Millisecond)
	var n int
	if err := pool.QueryRow(ctx, "select count(*) from audit_log").Scan(&n); err != nil || n != 1 {
		t.Fatalf("audit: n=%d err=%v", n, err)
	}
}
```

```go
// Partial: testDB migrates a unique DB, closes its pool before drop; mustExec/waitFor helpers.
func TestAccountAudit(t *testing.T) {
	ctx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()
	pool := testDB(t, ctx)
	mustExec(t, ctx, pool, `insert into accounts (id) values ($1)`, 7)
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
- [ ] Rollback/session traps, SQLSTATE/type/retry checks, mocks control flow only, race tests, env secrets.

## Related references

- Read `connections-and-pool.md` for pools, TLS, shutdown.
- Read `transactions-and-retries.md` for rollback/session state.

## Sources

- [Go testing](https://pkg.go.dev/testing)
- [CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [LISTEN](https://www.postgresql.org/docs/current/sql-listen.html)
- [Error codes](https://www.postgresql.org/docs/current/errcodes-appendix.html)
- [pgxmock v6](https://pkg.go.dev/github.com/pashagolub/pgxmock/v6)
- [Go errors](https://pkg.go.dev/errors)
