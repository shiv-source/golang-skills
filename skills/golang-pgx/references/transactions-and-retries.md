# Transactions and retries

## Read this when

Reviewing pgx transactions, isolation/access, commit/rollback, savepoints, retries, locks, advisory locks, session
state.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- Use `BeginTx` with explicit isolation/access when behavior depends on it; defer rollback with bounded, non-cancelled
  context and check `Commit`.
- Retry only a whole transaction for retryable SQLSTATEs with bounded attempts/jitter/context-aware delay; never retry
  ambiguous commit/network errors or non-idempotent side effects. Use `SET LOCAL`/dedicated connections for session
  state; follow `golang` for locks/timeouts/idempotency.

## Lifecycle and options

- `pool.BeginTx(ctx, pgx.TxOptions{...})` holds a connection until `Commit`/`Rollback`; context controls only `BEGIN`;
  pgx does not auto-rollback on cancellation. Stop work, close rows, roll back with a short `context.WithoutCancel`
  deadline; only `Commit`/`Rollback` releases the pooled slot. `defer` rollback handles early returns; ignore
  `pgx.ErrTxClosed` after commit; inspect `Commit` errors (e.g. `pgx.ErrTxCommitRollback`).
- Choose `IsoLevel` from the anomaly to prevent (default Read Committed; Repeatable Read/Serializable raise `40001`).
  Use `AccessMode: pgx.ReadOnly` for reads, `DeferrableMode` only with serializable read-only transactions. Keep
  transactions short, avoid external calls, set
  `statement_timeout`/`lock_timeout`/`idle_in_transaction_session_timeout`.
- `tx.Begin(ctx)` creates a savepoint-backed nested transaction; rollback returns to savepoint; outer transaction still
  needs commit/rollback. Do not nest to retry a failed outer transaction. `Batch.BeginTx`/`BatchResults.Tx` (v5.12+)
  have ordering rules—see `bulk-and-batches.md`.

## Locking, retries, and state

- Lock rows in consistent order, use `SELECT ... FOR UPDATE` only in a transaction, reserve `SKIP LOCKED` for safe queue
  skipping. Prefer optimistic concurrency/CAS or `INSERT ... ON CONFLICT` when conflicts are rare; never hold a lock
  across user input/network call.
- Match retryable `pgconn.PgError` SQLSTATEs (`40001`, `40P01`) with `errors.AsType[*pgconn.PgError](err)`; use
  `errors.Is` for sentinels. Retry from `BEGIN` through `COMMIT` on a fresh transaction; side effects (publish/email)
  belong after commit or in a transactional outbox with idempotency. Never retry an ambiguous commit transport error—the
  server may have committed.
- Advisory locks are connection-scoped: prefer transaction-level `pg_advisory_xact_lock`; session locks need a dedicated
  connection and guaranteed unlock. `SET LOCAL` reverts at transaction end; `SET` can survive pool release. Avoid
  session state; use dedicated connections for `LISTEN`, temp state, or `search_path` isolation.
- `pgconn.SafeToRetry` classifies safe pre-send retries, not business idempotency. Honor context cancellation, record
  attempts safely, never log SQL parameters/secrets.

## Bad to good

```go
// Partial: pool, from, to, cents are app-supplied.
// Bad: retries statements inside one transaction; ignores errors, returning nil after failures.
func transfer(ctx context.Context, pool *pgxpool.Pool, from, to, cents int64) error {
	tx, err := pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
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
// Partial: pool, retryable, backoff are app-supplied.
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

- `queries-and-scanning.md` — SQLSTATE mapping, query timeouts, parameterization.
- `bulk-and-batches.md` — `Batch.BeginTx`, transaction-scoped batch connections.

## Sources

- [pgx Tx](https://pkg.go.dev/github.com/jackc/pgx/v5@v5.14.1#Tx)
- [CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
