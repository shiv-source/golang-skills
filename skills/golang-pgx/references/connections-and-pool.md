# Connections and pool

## Read this when

Choosing or reviewing pgx connections, TLS, pool limits, query modes, `database/sql`, tracing, timeouts, or shutdown.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- Use one shared `*pgxpool.Pool`; `*pgx.Conn` is not concurrency-safe. Release acquired connections, close rows, and
  close the pool after in-flight work.
- Verify with `sslmode=verify-full` and explicit roots (`sslrootcert`) or `sslrootcert=system`; never disable
  verification, log DSNs/credentials, or treat `verify-ca` as hostname verification. Size pools against database/
  replica capacity and never use `SimpleProtocol` for untrusted values. Follow `golang` for secrets, context, shutdown,
  and observability.

## Connection construction and TLS

- Legacy constructors parse once; v5.14 `Connect2`/`New2`/`OpenDB2` resolve fresh DNS, TLS, service, password, and
  environment inputs per physical connection, validate client keys strictly, and return independent `Config()`
  snapshots; `ConnectionInfo()` reports the selected endpoint. They are opt-in and not yet semantic-version guaranteed;
  never pass new-path snapshots to legacy `ConnectConfig`/`NewWithConfig` (it panics). Pool/execution settings belong in
  connection strings or Go options, not legacy service files.
- Read settings from environment, service files, or secret provider—never inline passwords. `Connect2` rejects
  unknown/unsupported keys and empty optional env vars; env/service inputs are trusted, caller input is not. Prefer
  native pgx; use `stdlib.OpenDB2`/`OpenDB` only for `database/sql`. `OpenDBFromPool` borrows a pool without taking
  ownership: close only what you own and avoid duplicate pools over one database budget.
- Use `verify-full` with PEM/provider roots or `sslrootcert=system` (the only TLS setting in the new path selects
  `verify-full`). In v5.14.0 legacy `verify-ca` without roots now verifies the hostname; fix roots rather than weaken
  verification. `sslcertmode=require` only requires a client certificate to be requested and sent, not server
  validation; enforce channel binding/required auth where policy demands it.

## Pool lifecycle, sizing, and query modes

- New-path `pgxpool.Options` defaults: CPU-based `MaxConns` (at least 4), 1h lifetime, 30m idle time, 1m positive health
  check, 0 ping timeout, and 2m outer connect timeout. Also set `MinConns`/`MinIdleConns`, lifetime jitter, and a
  positive `PingTimeout` so a stalled check cannot consume the caller's whole deadline. Derive `MaxConns` from
  `max_connections` minus reserved capacity; keep lifetime below server/proxy idle limits. Observe `Pool.Stat()`, close
  after shutdown, and `defer conn.Release()`.
- Query mode defaults to `QueryExecModeCacheStatement` (prepared-statement cache plus binary parameters); other modes
  trade round trips, prepared statements, and safety. `SimpleProtocol` interpolates arguments into SQL, so use it only
  for fixed SQL with trusted inputs. For PgBouncer/transaction poolers, verify prepared-statement/session-state support,
  use a compatible non-prepared mode where required, and keep session settings off shared connections.
- Use context deadlines plus PostgreSQL `statement_timeout`, `lock_timeout`, and `idle_in_transaction_session_timeout`.
  Do not leave connections checked out after cancellation; `context.WithoutCancel` is for bounded cleanup only. Trace
  with pgx tracer hooks or `tracelog`; set `TraceLogConfig.MaxLogArgsLen` conservatively and `QuerySuccessLogLevel`
  deliberately (v5.14). Never log passwords, tokens, or sensitive SQL; export pool saturation/latency without secrets.

## Bad to good

```go
// Partial: includes and app config helpers are supplied by the application.
// Bad: inline credentials, no verification, unbounded pool, no timeouts or close.
func openPool(ctx context.Context) (*pgxpool.Pool, error) {
	return pgxpool.New(ctx, "postgres://app:secret@db/prod?sslmode=disable")
}
```

```go
// Partial: includes and app config helpers are supplied by the application.
// Good: environment DSN, verified TLS, bounded pool, health check, explicit close.
func openPool(ctx context.Context) (*pgxpool.Pool, error) {
	minIdle := int32(2)
	ping := 2 * time.Second
	pool, err := pgxpool.New2(ctx, os.Getenv("DATABASE_URL"), pgxpool.Options{
		MaxConns: 20, MinIdleConns: &minIdle, PingTimeout: &ping, HealthCheckPeriod: time.Minute,
	})
	if err != nil {
		return nil, fmt.Errorf("open postgres pool: %w", err)
	}
	return pool, nil // Close after in-flight work drains during shutdown.
}
```

## Checklist

- [ ] Go 1.27.x and pgx v5.14.1+ confirmed; constructor path, snapshots, TLS roots, cert mode, auth, and secrets
      reviewed.
- [ ] Pool limits, health check, timeouts, metrics, shutdown, and `database/sql` ownership defined.
- [ ] Query mode/pooler compatibility checked; no untrusted `SimpleProtocol`; tracing redacts secrets.
- [ ] No leaked acquires, duplicate pools, or credentials in config/logs.

## Related references

- Read `queries-and-scanning.md` for query modes in use, parameterization, scanning, and SQLSTATE errors.
- Read `transactions-and-retries.md` for pool-slot ownership, isolation, and retry boundaries.

## Sources

- [pgx v5.14.1 CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [pgx connection strategy and migration](https://github.com/jackc/pgx/blob/v5.14.1/CONNECTION_STRATEGY.md)
- [pgxpool v5.14.1](https://pkg.go.dev/github.com/jackc/pgx/v5/pgxpool@v5.14.1)
