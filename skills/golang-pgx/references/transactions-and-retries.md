# Transactions and retries

## Read this when

Reviewing pgx transactions, isolation/access options, commit/rollback, savepoints, retries, locks, advisory locks, or
session state.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- Use `BeginTx` with explicit isolation/access when behavior depends on it; defer rollback with a bounded, non-cancelled
  context and check `Commit`.
- Retry only a whole transaction for retryable SQLSTATEs, with bounded attempts, jitter, and context-aware delay; never
  retry ambiguous commit/network errors or non-idempotent side effects. Use `SET LOCAL` or dedicated connections for
  session state; follow `golang` for locks, timeouts, and idempotency.

## Lifecycle and options

- `pool.BeginTx(ctx, pgx.TxOptions{...})` holds a connection until `Commit`/`Rollback`; context controls only `BEGIN`,
  and pgx does not auto-rollback on cancellation. Stop work, roll back with a short `context.WithoutCancel` deadline,
  and close rows to release the slot. `defer` rollback handles early returns; ignore `pgx.ErrTxClosed` after commit, but
  inspect `Commit` errors (e.g. `pgx.ErrTxCommitRollback`).
- Choose `IsoLevel` from the anomaly to prevent (default Read Committed; Repeatable Read/Serializable can raise
  `40001`). Use `AccessMode: pgx.ReadOnly` for reads and `DeferrableMode` only with serializable read-only transactions.
  Keep transactions short, avoid external calls, and set `statement_timeout`, `lock_timeout`, and
  `idle_in_transaction_session_timeout`.
- `tx.Begin(ctx)` creates a savepoint-backed nested transaction; rollback returns to that savepoint while the outer
  transaction still needs commit/rollback. Do not nest to retry a failed outer transaction. `Batch.BeginTx`/
  `BatchResults.Tx` (v5.12+) have ordering rules—see `bulk-and-batches.md`.

## Locking, retries, and state

- Lock rows in consistent order, use `SELECT ... FOR UPDATE` only in a transaction, and reserve `SKIP LOCKED` for safe
  queue skipping. Prefer optimistic concurrency/CAS or `INSERT ... ON CONFLICT` when conflicts are rare; never hold a
  lock across user input or a network call.
- Match retryable `pgconn.PgError` SQLSTATEs (`40001`, `40P01`) with `errors.AsType[*pgconn.PgError](err)`; use
  `errors.Is` for sentinels. Retry from `BEGIN` through `COMMIT` on a fresh transaction; side effects such as
  publishing/email belong after commit or in a transactional outbox with idempotency. Never retry an ambiguous commit
  transport error—the server may have committed.
- Advisory locks are connection-scoped: prefer transaction-level `pg_advisory_xact_lock`; session locks need a dedicated
  connection and guaranteed unlock. `SET LOCAL` reverts at transaction end; `SET` can survive pool release. Avoid
  session state; use dedicated connections for `LISTEN`, temp state, or `search_path` isolation.
- `pgconn.SafeToRetry` classifies safe pre-send retries, not business idempotency. Honor context cancellation, record
  attempts safely, and never log SQL parameters or secrets.

## Bad to good

```go
// Partial: tx is an existing pgx.Tx; from/to/cents are app-supplied.
// Bad: retries statements inside one transaction; ignores statement errors, returning nil after failures.
func transfer(ctx context.Context, tx pgx.Tx, from, to, cents int64) error {
	for range 3 {
		if _, err := tx.Exec(ctx, `update accounts set cents = cents - $1 where id = $2`, cents, from); err != nil {
			continue
		}
		if _, err := tx.Exec(ctx, `update accounts set cents = cents + $1 where id = $2`, cents, to); err != nil {
			continue
		}
		return tx.Commit(ctx)
	}
	return nil
}
```

```go
// Partial: pool is *pgxpool.Pool; retryable/backoff are app-supplied.
// Good: retries the whole transaction and checks commit with bounded, context-aware backoff.
func transfer(ctx context.Context, pool *pgxpool.Pool, from, to, cents int64) error {
	for attempt := 0; ; attempt++ {
		err := func() error {
			tx, err := pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
			if err != nil {
				return fmt.Errorf("begin transfer: %w", err)
			}
			defer func() {
				rollbackCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 2*time.Second)
				defer cancel()
				_ = tx.Rollback(rollbackCtx)
			}()
			if _, err := tx.Exec(ctx, `update accounts set cents = cents - $1 where id = $2`, cents, from); err != nil {
				return err
			}
			if _, err := tx.Exec(ctx, `update accounts set cents = cents + $1 where id = $2`, cents, to); err != nil {
				return err
			}
			if err := tx.Commit(ctx); err != nil {
				return fmt.Errorf("commit transfer: %w", err)
			}
			return nil
		}()
		if err == nil || !retryable(err) || attempt == 4 {
			return err
		}
		if err := backoff(ctx, attempt); err != nil {
			return err
		}
	}
}
```

## Checklist

- [ ] `BeginTx` options, rollback/commit, cancellation, `ErrTxClosed`, and whole-transaction retry boundaries checked.
- [ ] Lock order/timeouts, session/advisory isolation, pool release, and logs verified.

## Related references

- Read `queries-and-scanning.md` for SQLSTATE mapping, query timeouts, and parameterization.
- Read `bulk-and-batches.md` for `Batch.BeginTx` and transaction-scoped batch connections.

## Sources

- [pgx Tx documentation](https://pkg.go.dev/github.com/jackc/pgx/v5@v5.14.1#Tx)
- [pgx v5.14.1 CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [PostgreSQL transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
