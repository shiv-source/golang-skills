# LISTEN and NOTIFY

## Read this when

Reviewing pgx `LISTEN`/`NOTIFY` listeners, waits, validation, reconnects, delivery, shutdown.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- Use dedicated `*pgx.Conn` or held `*pgxpool.Conn` for `LISTEN`/`UNLISTEN`/`WaitForNotification`; never `pool.Exec` or
  concurrent queries/waits/`Close` on one connection. Allowlist/quote channels, parameterize publishes, bound/validate
  payloads; follow the `golang` skill. Non-durable wakeups, not a job queue: reconnect, resubscribe, catch up from
  durable state, accept duplicates/misses.

## Dedicated connection and subscription

- Keep one listener per session/role: subscriptions are per-session, notifications per-database; never share listener
  state or return it to the pool. `pgxpool.Conn` lacks `WaitForNotification`: call
  `conn.Conn().WaitForNotification(ctx)` while held, `UNLISTEN *` before `Release`; `Hijack()` transfers ownership.
- `LISTEN`/`UNLISTEN` cannot bind parameters: allowlist the channel, then static SQL or
  `pgx.Identifier{channel}.Sanitize()`. Commit `LISTEN` before reading current state so commits are not missed; expect
  duplicates.
- Publish via `SELECT pg_notify($1, $2)` in the state-changing transaction; send IDs/keys, not rows. Payloads are under
  8,000 bytes by default: cap, parse strictly, never log secrets or authorize by payload/`PID`.

## Waiting, context, and delivery semantics

- `WaitForNotification(ctx)` returns `*pgconn.Notification` (`PID`, `Channel`, `Payload`) or error; pgx decodes fresh
  structs with immutable strings (safe to retain), but the per-connection buffer is unbounded—drain promptly; don't set
  `OnNotification` (disables buffering). Only one goroutine may wait, query, or close it.
- Deadlines/cancels return `context.DeadlineExceeded`/`Canceled` (`pgconn.Timeout(err)` detects timeout errors);
  connection stays usable. Check `ctx.Err()`; reconnect on I/O/closure/non-timeout errors. Shutdown cancels, joins the
  listener, then `UNLISTEN *`/closes; never `Close`/`Release` while waiting.
- Delivery is same-database, at commit, only to current listeners; rolled-back `NOTIFY` is dropped and listeners inside
  transactions receive after commit/rollback. Identical channel+payload in one transaction collapse; distinct
  payloads/transactions do not. Disconnected listeners miss permanently; long listening transactions block queue cleanup
  and can fail `NOTIFY` commits. No ack, retry, persistence, or replay.
- Reconnect with bounded close, `pgx.Connect2`, `LISTEN` re-issue, catch-up, `ctx`-aware backoff. Fan-out copies to each
  listener: use durable claims (`FOR UPDATE SKIP LOCKED`), idempotency keys, or dedupe tables; ignore self-notifies
  (`n.PID == conn.PgConn().PID()`); treat `NOTIFY` as a poll hint.

## Bad to good

```go
// Partial: pool, channel, handle app-owned; bad: pooled LISTEN, interpolated channel, no payload/reconnect.
func listen(ctx context.Context, pool *pgxpool.Pool, channel string) error {
	if _, err := pool.Exec(ctx, "LISTEN "+channel); err != nil {
		return err
	}
	conn, err := pool.Acquire(ctx)
	if err != nil {
		return err
	}
	for {
		n, err := conn.Conn().WaitForNotification(context.Background())
		if err != nil {
			return err
		}
		handle(ctx, pool, n)
	}
}
```

```go
// Partial: pool, dsn, allowed, backoff(ctx,err), catchUp, handle app-owned; good: dedicated listener.
func runListener(ctx context.Context, pool *pgxpool.Pool, dsn string, allowed map[string]bool) error {
	const channel = "orders"
	if !allowed[channel] {
		return fmt.Errorf("channel %q not allowed", channel)
	}
	for ctx.Err() == nil {
		conn, err := pgx.Connect2(ctx, dsn, pgx.ConnectOptions2{})
		if err == nil {
			err = runSession(ctx, conn, pool, channel)
			closeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 2*time.Second)
			_ = conn.Close(closeCtx)
			cancel()
		}
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if berr := backoff(ctx, err); berr != nil {
			return berr
		}
	}
	return ctx.Err()
}

func runSession(ctx context.Context, conn *pgx.Conn, pool *pgxpool.Pool, channel string) error {
	if _, err := conn.Exec(ctx, "LISTEN "+pgx.Identifier{channel}.Sanitize()); err != nil {
		return err
	}
	if err := catchUp(ctx, pool, channel); err != nil {
		return err
	}
	for {
		n, err := conn.WaitForNotification(ctx)
		if err != nil {
			return err
		}
		if n.Channel == channel && len(n.Payload) < 8000 {
			if err := handle(ctx, pool, n); err != nil {
				return err
			}
		}
	}
}
```

## Checklist

- [ ] Dedicated `pgx.Conn`/held `pgxpool.Conn` owns `LISTEN`; no pooled `LISTEN`, leaked state, concurrent calls, or
      wait/`Close` race; `UNLISTEN` before release.
- [ ] Allowlisted channel, session isolation, transactional parameterized publish, payload bounds, context waits,
      reconnect/catch-up, duplicate/missed/durable work, shutdown/close.

## Related references

- Read `connections-and-pool.md` for ownership, shutdown.
- Read `testing.md` for notification tests.

## Sources

- [WaitForNotification](https://pkg.go.dev/github.com/jackc/pgx/v5@v5.14.1#Conn.WaitForNotification)
- [Notification](https://pkg.go.dev/github.com/jackc/pgx/v5/pgconn@v5.14.1#Notification)
- [CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [PostgreSQL NOTIFY](https://www.postgresql.org/docs/current/sql-notify.html)
- [PostgreSQL LISTEN](https://www.postgresql.org/docs/current/sql-listen.html)
