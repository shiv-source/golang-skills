# Connections and pool

## Read this when

Reviewing pgx connections, TLS, pool, query modes, `database/sql`, tracing, timeouts, or shutdown.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- Use one shared `*pgxpool.Pool`; `*pgx.Conn` is not concurrency-safe. Release acquired connections, close rows, close
  the pool after in-flight work.
- Verify with `sslmode=verify-full` and roots (`sslrootcert`) or `sslrootcert=system`; never disable verification, log
  DSNs/credentials, or rely on `verify-ca` for hostnames. Size pools for database/replica capacity; never use
  `SimpleProtocol` for untrusted values. Follow `golang` for secrets, context, shutdown, observability.

## Connection construction and TLS

- Legacy constructors parse once; v5.14 `Connect2`/`New2`/`OpenDB2` resolve fresh DNS/TLS/service/password/env per
  connection, validating client parameters strictly. `Connect2`/`New2` return independent `Config()` snapshots;
  `PgConn().ConnectionInfo()` is on `*pgx.Conn` (pool: `poolConn.Conn().PgConn().ConnectionInfo()`). Opt-in, not
  semantic-version guaranteed; never pass new-path snapshots to legacy `ConnectConfig`/`NewWithConfig` (panics).
  Pool/execution settings go in connection strings/Go options, not service files.
- Read settings from env, service files, or secrets—never inline passwords. `Connect2` rejects unknown/unsupported keys
  and empty TLS/auth/host/protocol env vars (other optional vars may be empty); env/service inputs trusted, caller input
  not. Prefer native pgx; `stdlib.OpenDB2`/`OpenDB` only for `database/sql`. `OpenDBFromPool` borrows (does not own) the
  pool: close only what you own; avoid duplicate pools.
- Use `verify-full` with PEM/provider roots; `sslrootcert=system` alone selects `verify-full` (new path rejects weaker
  modes). v5.14.0 makes legacy `verify-ca` without roots verify hostnames; configure roots, don't weaken.
  `sslcertmode=require` checks only that the server requested and the client sent a certificate, not that the server
  validated it (server certificate verification is controlled by `sslmode`); enforce channel binding/required auth per
  policy.

## Pool lifecycle, sizing, and query modes

- New-path `pgxpool.Options` defaults: `MaxConns` = `max(4, runtime.NumCPU(), MinConns, MinIdleConns)`; 1h lifetime, 30m
  idle, 1m health check (`Options{HealthCheckPeriod: 0}` uses configured/1m default; negative option values or explicit
  zero `pool_health_check_period` fail validation), 0 ping timeout, 2m outer connect timeout. Set
  `MinConns`/`MinIdleConns`, jitter, and positive `PingTimeout` so a stalled ping cannot consume the caller's deadline.
  Derive `MaxConns` from `max_connections` minus reserved capacity; keep lifetime below server/proxy idle limits. Use
  `Pool.Stat()`, close after drain, `defer conn.Release()`.
- Query mode defaults to `QueryExecModeCacheStatement` (statement cache); others trade round trips, caching, safety.
  `SimpleProtocol` interpolates arguments into SQL; use it only for fixed SQL with trusted inputs. For
  PgBouncer/transaction poolers, verify prepared-statement/session-state support, use a compatible non-prepared mode,
  and avoid shared-connection session settings.
- Use context deadlines plus `statement_timeout`, `lock_timeout`, and `idle_in_transaction_session_timeout`. Do not
  leave connections checked out after cancellation; `context.WithoutCancel` is for bounded cleanup only. Trace via pgx
  tracers/`tracelog`; set `TraceLogConfig.MaxLogArgsLen` conservatively and `TraceLog.QuerySuccessLogLevel` deliberately
  (v5.14). Never log passwords, tokens, or sensitive SQL; export pool saturation/latency, not secrets.

## Bad to good

```go
// Partial: includes and app config helpers are supplied by the application.
// Bad: inline credentials, no verification, default-sized pool, no explicit ping timeout or close.
func openPool(ctx context.Context) (*pgxpool.Pool, error) {
	return pgxpool.New(ctx, "postgres://app:secret@db/prod?sslmode=disable")
}
```

```go
// Partial: includes and app config helpers are supplied by the application.
// Good: verified-TLS env DSN, bounded pool, health check, close on shutdown.
func openPool(ctx context.Context) (*pgxpool.Pool, error) {
	minIdle := int32(2)
	ping := 2 * time.Second
	pool, err := pgxpool.New2(ctx, os.Getenv("DATABASE_URL"), pgxpool.Options{
		MaxConns: 20, MinIdleConns: &minIdle, PingTimeout: &ping, HealthCheckPeriod: time.Minute,
	})
	if err != nil {
		return nil, fmt.Errorf("open postgres pool: %w", err)
	}
	return pool, nil // Close after in-flight work drains.
}
```

## Checklist

- [ ] Go 1.27.x/pgx v5.14.1+ confirmed; constructor, snapshots, TLS roots, cert mode, auth, secrets reviewed.
- [ ] Pool limits, health check, timeouts, metrics, shutdown, `database/sql` ownership defined.
- [ ] Query mode/pooler compatibility checked; no untrusted `SimpleProtocol`; tracing redacts secrets.
- [ ] No leaked acquires, duplicate pools, or credentials in config/logs.

## Related references

- See `queries-and-scanning.md` for query modes, parameterization, scanning, and SQLSTATE errors.
- See `transactions-and-retries.md` for pool-slot ownership, isolation, and retry boundaries.

## Sources

- [pgx v5.14.1 CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [pgx connection strategy and migration](https://github.com/jackc/pgx/blob/v5.14.1/CONNECTION_STRATEGY.md)
- [pgxpool v5.14.1](https://pkg.go.dev/github.com/jackc/pgx/v5/pgxpool@v5.14.1)
