# Bulk copy and batches

## Read this when

Reviewing pgx `CopyFrom`, `SendBatch`, pipelines, batched transactions, and pool ownership.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- `CopyFrom` identifiers static/allowlisted; bound loads with deadlines and row/byte/field caps. Consume `SendBatch`
  results FIFO, `Close` before reuse, check callback/close errors (queries cannot be retracted); follow `golang`.

## Copy protocol and streaming sources

- `Conn.CopyFrom` uses binary `COPY`; columns need registered binary codecs; `Pool.CopyFrom` acquires/releases,
  `Tx.CopyFrom` uses the tx.
- Identifiers are not parameters: `pgx.Identifier`/columns are quoted; use static/allowlisted schema/table/column names;
  each row's value count must match the column list.
- `CopyFromRows` wraps buffered rows; `CopyFromSlice(length int, next func(int) ([]any, error))` calls `next(i)` for `i`
  in `0..length-1`; `CopyFromFunc` pulls until `(nil, nil)` EOF, and errors abort. Avoid huge slices; prefer
  `CopyFromFunc`/bounded chunks. Callbacks must be ctx-aware/non-blocking; cancellation stops network I/O, not blocked
  reads.
- v5.14.0+ rejects encoded fields over `1,073,741,822` bytes (`0x3fffffff - 1`), preventing length-truncation row
  injection; rows encode in memory, so cap sizes and set timeouts.
- One `CopyFrom` is one `COPY`: returns row count or zero on error, leaving invisible dead tuples until `VACUUM`. Chunks
  outside a transaction persist after later failures: wrap in `BeginTx`, defer rollback, check `Commit`; retry only
  whole transactions for retryable SQLSTATEs, never ambiguous copy/commit.

## Batches, pipelines, and query modes

- `Batch.Queue` returns `*QueuedQuery` with `Query`/`QueryRow`/`Exec` callbacks; only `QueryRewriter` options are
  supported, using the connection's default mode. Batches run in an implicit transaction unless explicit transaction
  control or `Batch.BeginTx`.
- Results are FIFO; consume in order and close rows. `Close` drains unread results, runs remaining callbacks, and is
  mandatory before reuse (idempotent; connection closes if resync fails). Callback/batch errors stop later callbacks and
  surface from `Close`. Queries are already sent: validate first; callback errors need explicit transaction/rollback.
- Pipeline modes (`CacheStatement`/`CacheDescribe`/`DescribeExec`) prepare before executing, so create-then-use can
  fail; `Exec` mode skips pipeline. Simple protocol concatenates sanitized SQL with `\n;`, must not carry untrusted
  arguments; a multi-statement query's callback covers only the first result, and later results misalign callbacks.

## Batched transactions and connection ownership

- v5.12 `Batch.BeginTx` must precede queuing (else panics), queues BEGIN first, saving a round trip. Consume results and
  `Close` before using `BatchResults.Tx` beyond deferred `Rollback`; failed BEGIN leaves `Tx` closed after `Close`
  (`ErrTxClosed`), keeping deferred rollback safe.
- `Pool.SendBatch` releases on `Close`, or on `Commit`/`Rollback` with `Batch.BeginTx`; close the batch before
  transaction use and always finish it. `Pool.BeginTx` releases its pooled connection on `Commit`/`Rollback`, while a
  caller-acquired `*pgxpool.Conn` transaction still leaves `Conn.Release()` to the caller. Cancellation stops network
  work, not auto-rollback: still `Close`/finish, never hold a slot needlessly.

## Bad to good

```go
// Partial: Event, pool, and next iterator are app-supplied; ok=false at EOF.
// Bad: buffers the whole feed before copying.
func loadEvents(ctx context.Context, pool *pgxpool.Pool, next func() (Event, bool, error)) (int64, error) {
	var rows [][]any
	for {
		e, ok, err := next()
		if err != nil {
			return 0, err
		}
		if !ok {
			break
		}
		rows = append(rows, []any{e.ID, e.Body})
	}
	return pool.CopyFrom(ctx, pgx.Identifier{"events"}, []string{"id", "body"}, pgx.CopyFromRows(rows))
}
```

```go
// Partial: Event, pool, and next iterator are app-supplied; ok=false at EOF.
// Good: streams via CopyFromFunc; ctx/source errors abort; pool releases.
func loadEvents(ctx context.Context, pool *pgxpool.Pool, next func() (Event, bool, error)) (int64, error) {
	return pool.CopyFrom(ctx, pgx.Identifier{"events"}, []string{"id", "body"},
		pgx.CopyFromFunc(func() ([]any, error) {
			if err := ctx.Err(); err != nil {
				return nil, err
			}
			e, ok, err := next()
			if err != nil || !ok {
				return nil, err
			}
			return []any{e.ID, e.Body}, nil
		}))
}
```

## Checklist

- [ ] `CopyFrom` identifiers static/allowlisted; binary codecs, widths, bounds, deadlines, chunk tx/retry.
- [ ] Batch results FIFO, callbacks/`Close` checked, `Close` before reuse; `Batch.BeginTx` first, first result consumed,
      batch closed before tx use; ownership/cancellation/query-mode handled.

## Related references

- See `transactions-and-retries.md` for rollback, isolation, and whole-transaction retry boundaries.
- See `connections-and-pool.md` for pool ownership, query modes, and timeouts.

## Sources

- [pgx v5.14.1 CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [pgx CopyFrom documentation](https://pkg.go.dev/github.com/jackc/pgx/v5@v5.14.1#Conn.CopyFrom)
- [pgx Batch documentation](https://pkg.go.dev/github.com/jackc/pgx/v5@v5.14.1#Batch)
- [pgxpool SendBatch documentation](https://pkg.go.dev/github.com/jackc/pgx/v5/pgxpool@v5.14.1#Pool.SendBatch)
- [PostgreSQL COPY](https://www.postgresql.org/docs/current/sql-copy.html)
