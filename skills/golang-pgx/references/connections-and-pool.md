# Connections and pool

## Read this when

Reviewing pgx connections, TLS, pool, query modes, `database/sql`, tracing, timeouts, shutdown.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5, verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- One process-wide `*pgxpool.Pool` (`*pgx.Conn` is not concurrency-safe); release acquires, close rows/pool after
  in-flight work; never per-request pools or N+1 loops.
- Verify TLS (`verify-full` + roots), never log credentials/DSNs, avoid untrusted `SimpleProtocol`; follow `golang`.

## Connection construction and TLS

- Legacy constructors parse once; v5.14 `Connect2`/`New2`/`OpenDB2` resolve fresh DNS/TLS/service/password/env per
  connection with strict client validation; `Connect2`/`New2` return independent `Config()` snapshots.
  `PgConn().ConnectionInfo()` is on `*pgx.Conn` (pool: `poolConn.Conn().PgConn().ConnectionInfo()`). Opt-in, not
  semver-guaranteed; snapshots panic in legacy `ConnectConfig`/`NewWithConfig`; pool/execution settings in conn
  strings/Go options, not service files.
- Read settings from env/service/secrets—never inline passwords. `Connect2` rejects unknown/unsupported keys and empty
  TLS/auth/host/protocol env vars (other optional vars may be empty); env/service inputs trusted, caller input not.
  `OpenDB2`/`OpenDB` for `database/sql`; `OpenDBFromPool` borrows the pool—close only what you own; avoid duplicates.
- With caller/tenant/RPC/admin-controlled conn-string input, set `ConnStringAllowedKeys` on
  `ParseConfigOptions`/new-path options: `nil` allows all supported keys, empty non-nil rejects all; it applies to the
  whole original string (aliases, repeats, execution/pool keys) and fails closed before filesystem/network access.
- TLS: `verify-full` with explicit roots; `sslrootcert=system` alone selects `verify-full` (new path rejects weaker
  modes). v5.14.0: legacy `verify-ca` without roots verifies hostnames; configure roots, don't weaken.
  `sslcertmode=require` checks server request + client cert, not server validation (`sslmode` controls server
  certificate verification). `channel_binding=require` (default `prefer`) needs SCRAM-SHA-256-PLUS;
  `require_auth=scram-sha-256` (default empty = all methods) restricts server methods; v5.12.0 fixed GHSA-95fj-3fxw-g62g
  bypass when not relying on `verify-full`.

## Pool lifecycle, sizing, and query modes

- New-path `pgxpool.Options` defaults: `MaxConns=max(4, runtime.NumCPU(), MinConns, MinIdleConns)`, 1h lifetime, 30m
  idle, 1m health check (`Options{HealthCheckPeriod: 0}` keeps configured/1m default; negative option values or explicit
  zero `pool_health_check_period` fail validation), 0 ping timeout, 2m outer connect timeout. Tune
  `MinConns`/`MinIdleConns`, jitter, positive `PingTimeout`; derive `MaxConns` from `max_connections` minus reserved
  capacity; lifetime under server/proxy idle limits; use `Pool.Stat()`, close after drain, `defer conn.Release()`.
- Default `QueryExecModeCacheStatement` caches prepared statements (extended protocol, binary-preferred results; one
  round trip cached; schema/`search_path` changes may fail once); statement/description cache capacities default 512;
  zero disables each (its mode errors). `QueryExecModeExec`/`SimpleProtocol` use text format (one round trip;
  user-defined type encoding can differ) and skip caching. `SimpleProtocol` interpolates arguments—fixed trusted SQL
  only. PgBouncer/transaction poolers: check prepared-statement/session-state support, use non-prepared mode if
  required, avoid shared-connection session settings.
- Avoid N+1 per-row queries; prefer joins, bulk/`SendBatch`, or bounded streaming; measure (`bulk-and-batches.md`).
- Use context deadlines and `statement_timeout`/`lock_timeout`/`idle_in_transaction_session_timeout`; never leave
  connections checked out after cancellation (`context.WithoutCancel` only for bounded cleanup). Trace via pgx
  tracers/`tracelog`; set `TraceLogConfig.MaxLogArgsLen` conservatively and `TraceLog.QuerySuccessLogLevel` deliberately
  (v5.14). Never log credentials/sensitive SQL; export pool metrics, not secrets.

## Bad to good

```go
// Partial: app-supplied helpers.
// Bad: inline secret, no verification, default-sized pool, no explicit ping timeout/close.
func openPool(ctx context.Context) (*pgxpool.Pool, error) {
	return pgxpool.New(ctx, "postgres://app:secret@db/prod?sslmode=disable")
}
```

```go
// Partial: as above.
// Good: verified-TLS env DSN, bounded pool, ping timeout, shutdown close.
func openPool(ctx context.Context) (*pgxpool.Pool, error) {
	minIdle, ping := int32(2), 2*time.Second
	pool, err := pgxpool.New2(ctx, os.Getenv("DATABASE_URL"), pgxpool.Options{
		MaxConns: 20, MinIdleConns: &minIdle, PingTimeout: &ping,
	})
	if err != nil {
		return nil, fmt.Errorf("open pool: %w", err)
	}
	return pool, nil // Close after in-flight work.
}
```

## Checklist

- [ ] Go 1.27.x/pgx v5.14.1+; allow-list, constructors, snapshots, TLS/auth, secrets.
- [ ] Pool limits/timeouts/metrics/shutdown/`database/sql`; no N+1 loops.
- [ ] Query mode/cache/pooler; no untrusted `SimpleProtocol`; logs redacted.

## Related references

- `queries-and-scanning.md` — modes, parameters, scanning, SQLSTATE errors.
- `transactions-and-retries.md` — pool ownership, isolation, retries.

## Sources

- [pgx CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [connection strategy](https://github.com/jackc/pgx/blob/v5.14.1/CONNECTION_STRATEGY.md)
- [pgxpool](https://pkg.go.dev/github.com/jackc/pgx/v5/pgxpool@v5.14.1)
