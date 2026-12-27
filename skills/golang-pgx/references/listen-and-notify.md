# LISTEN and NOTIFY

## Read this when

Reviewing pgx `LISTEN`/`NOTIFY` waits, validation, reconnects, delivery, shutdown.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- Use dedicated `*pgx.Conn` or held `*pgxpool.Conn` for `LISTEN`/`UNLISTEN`/`WaitForNotification`; never `pool.Exec` or
  concurrent queries/waits/`Close`. Allowlist/quote channels, parameterize publishes, bound/validate payloads; follow
  `golang`. Not a durable queue: reconnect/resubscribe, catch up from durable state, accept duplicates/misses.

## Dedicated connection and subscription

- Keep one listener per session/role: subscriptions per-session, notifications per-database; never share listener state
  or return a still-subscribed session to the pool. `pgxpool.Conn` lacks `WaitForNotification`: call
  `conn.Conn().WaitForNotification(ctx)` while held and `UNLISTEN *` before `Release`.
- `LISTEN`/`UNLISTEN` cannot bind parameters: allowlist channels, then static SQL or
  `pgx.Identifier{channel}.Sanitize()`. Commit `LISTEN` before reading state; expect duplicates.
- Publish via `SELECT pg_notify($1, $2)` in the writing transaction; send IDs/keys, not rows. Payloads default under
  8,000 bytes: cap, parse strictly, never log secrets or authorize by payload/`PID`.

## Waiting, context, and delivery semantics

- `WaitForNotification(ctx)` returns `*pgconn.Notification` (`PID`, `Channel`, `Payload`) or error; fresh structs with
  immutable strings are safe to retain; per-conn buffer is unbounded—drain promptly. Use one path: `OnNotification`
  disables pgx buffering; mixing with `WaitForNotification` can return `(nil, nil)`. Only one goroutine may wait, query,
  close it.
- Deadlines/cancels: `context.DeadlineExceeded`/`Canceled` (`pgconn.Timeout(err)` detects timeouts); connection stays
  usable. Check `ctx.Err()`; reconnect on I/O/closure/non-timeout errors. Shutdown cancels, joins listener, then
  `UNLISTEN *`/closes; never `Close`/`Release` while waiting.
- Delivery is same-database, at commit, to current listeners only; rolled-back `NOTIFY` drops and listeners in
  transactional listeners receive after commit/rollback. Identical channel+payload in one transaction collapse; distinct
  payloads/transactions do not. Disconnected listeners miss permanently; long listening transactions can fail `NOTIFY`
  commits. No ack, retry, persistence, or replay.
- Reconnect only transport failures with bounded close, `pgx.Connect2`, `LISTEN` re-issue, catch-up, `ctx`-aware
  backoff; return permanent validation/handler/SQLSTATE errors. Fan-out to each listener: use durable claims
  (`FOR UPDATE SKIP LOCKED`), idempotency keys, or dedupe tables; ignore self-notifies (`n.PID == conn.PgConn().PID()`);
  treat `NOTIFY` as a poll hint.

## Bad to good

```go
// Partial: pool, dsn, allowed, handle app-owned.
// Bad: pooled LISTEN, interpolation, no allowlist/reconnect, background wait/leak.
func runListener(ctx context.Context, pool *pgxpool.Pool, dsn string, allowed map[string]bool) error {
	const channel = "orders"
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
// Partial: pool, dsn, allowed, backoff, catchUp, handle, reportDrop, isPermanent app-owned.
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
		if err != nil && isPermanent(err) {
			return err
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
		if n.Channel != channel || len(n.Payload) >= 8000 {
			reportDrop(n.Channel, len(n.Payload))
			continue
		}
		if err := handle(ctx, pool, n); err != nil {
			return err
		}
	}
}
```

## Checklist

- [ ] Dedicated `pgx.Conn`/held `pgxpool.Conn` owns `LISTEN`; no pooled `LISTEN`, leaked state, concurrent calls, or
      wait/`Close` race; `UNLISTEN` before release.
- [ ] Allowlisted channel, session isolation, transactional parameterized publish, payload bounds, waits,
      reconnect/catch-up, duplicate/missed/durable work, shutdown.

## Related references

- `connections-and-pool.md` — ownership, shutdown.

## Sources

- [WaitForNotification](https://pkg.go.dev/github.com/jackc/pgx/v5@v5.14.1#Conn.WaitForNotification)
- [Notification](https://pkg.go.dev/github.com/jackc/pgx/v5/pgconn@v5.14.1#Notification)
- [CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [NOTIFY](https://www.postgresql.org/docs/current/sql-notify.html)
- [LISTEN](https://www.postgresql.org/docs/current/sql-listen.html)
