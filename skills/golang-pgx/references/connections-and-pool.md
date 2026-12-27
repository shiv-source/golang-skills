# Connections and pool

## Read this when

Reviewing conns, TLS, pool, modes, `database/sql`, tracing, timeouts, shutdown.

**Version:** Go 1.27.x; pgx v5.14.1 (latest v5 verified 2026-12-27); PostgreSQL 15–19. Requires `golang` skill.

## Hard rules

- One process-wide `*pgxpool.Pool` (`*pgx.Conn` isn't concurrency-safe); release conns, close rows/pool after in-flight
  work; no per-request pools/N+1.
- Use `verify-full` with roots; never disable verification/log credentials/DSNs; keep `SimpleProtocol` to trusted SQL;
  follow `golang`.

## Connection construction and TLS

- Legacy constructors parse once; v5.14 `Connect2`/`New2`/`OpenDB2` resolve fresh DNS/TLS/service/password/env per
  connection. `Connect2`/`New2` `Config()` snapshots copy pointers/slices; callbacks/tracers shared;
  `ConnectionInfo().TLS` slices/certs share `crypto/tls` read-only. `PgConn().ConnectionInfo()` on `*pgx.Conn` (pool:
  `poolConn.Conn().PgConn().ConnectionInfo()`). Not semver-guaranteed; snapshots panic in legacy
  `ConnectConfig`/`NewWithConfig`; pool/execution settings live in conn strings/Go options, not service files.
- Use env/service/secrets—never inline passwords. `Connect2` rejects unknown/unsupported keys and empty
  TLS/auth/host/protocol env vars (others may be empty); trust env/service, not caller input. `OpenDB2`/`OpenDB` serve
  `database/sql`; `OpenDBFromPool` borrows the pool—close what you own; avoid duplicates.
- With caller/tenant/RPC input, set `ConnStringAllowedKeys` (`ParseConfigOptions`/new-path): `nil` allows keys, empty
  non-nil rejects all; covers string (aliases, repeats, execution/pool keys), fails closed before I/O.
- TLS: use `verify-full` with roots (`sslrootcert` or `sslrootcert=system`); new path requires roots for verify-ca/full
  and rejects system roots with weaker modes. v5.14.0: legacy no-root `verify-ca` checks hostnames; file/custom roots
  check CA only, but legacy `sslrootcert=system` forces `verify-full`. `sslcertmode=require` checks request/client cert,
  not server validation (`sslmode` verifies it). `channel_binding=require` (default `prefer`) needs SCRAM-SHA-256-PLUS;
  `require_auth=scram-sha-256` (default empty) restricts auth; v5.12.0 fixed GHSA-95fj-3fxw-g62g bypass without
  `verify-full`.

## Pool lifecycle, sizing, and query modes

- New-path `pgxpool.Options` defaults: `MaxConns=max(4, runtime.NumCPU(), MinConns, MinIdleConns)`, 1h lifetime, 30m
  idle, 1m health check (`HealthCheckPeriod: 0` keeps configured default; negative options or explicit zero
  `pool_health_check_period` fail), 0 ping timeout, 2m outer connect timeout. Set `MinConns`/`MinIdleConns`, jitter,
  positive `PingTimeout`; budget `MaxConns` below `max_connections` minus reserved; lifetime under server/proxy idle
  limits; `Pool.Stat()`, close after drain, `defer conn.Release()`.
- Default `QueryExecModeCacheStatement` caches prepared statements (extended protocol; one round trip cached;
  schema/`search_path` changes may fail once); cache capacities default 512; zero disables it (its mode errors).
  `QueryExecModeExec`/`SimpleProtocol` use text (one round trip; types may differ) and skip caching. `SimpleProtocol`
  interpolates arguments—fixed trusted SQL only. Poolers: verify prepared-statement/session-state support; use
  non-prepared mode when needed; avoid shared state.
- Avoid N+1 per-row queries; prefer joins, bulk/`SendBatch`, bounded streaming; measure (`bulk-and-batches.md`).
- Set deadlines + `statement_timeout`/`lock_timeout`/`idle_in_transaction_session_timeout`; never leave conns checked
  out after cancellation (`context.WithoutCancel` only for bounded cleanup). Trace with pgx tracers/`tracelog`; set
  `TraceLogConfig.MaxLogArgsLen` conservatively and `TraceLog.QuerySuccessLogLevel` deliberately (v5.14). Never log
  credentials/sensitive SQL; export non-secret metrics.

## Bad to good

```go
// Partial: app helpers.
// Bad: inline secret, no verification, default pool, no ping timeout/close.
func openPool(ctx context.Context) (*pgxpool.Pool, error) {
	return pgxpool.New(ctx, "postgres://app:<redacted>@db/prod?sslmode=disable")
}
```

```go
// Partial: as above.
// Good: verify-full DSN, bounded pool, ping timeout, close.
func openPool(ctx context.Context) (*pgxpool.Pool, error) {
	dsn := os.Getenv("DATABASE_URL")
	cfg, err := pgx.ParseConfig(dsn)
	if err != nil || cfg.TLSConfig == nil || cfg.TLSConfig.InsecureSkipVerify {
		return nil, errors.New("DATABASE_URL must use sslmode=verify-full")
	}
	minIdle, ping := int32(2), 2*time.Second
	pool, err := pgxpool.New2(ctx, dsn, pgxpool.Options{MaxConns: 20, MinIdleConns: &minIdle, PingTimeout: &ping})
	if err != nil {
		return nil, fmt.Errorf("pool: %w", err)
	}
	ctx, cancel := context.WithTimeout(ctx, ping)
	defer cancel()
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping: %w", err)
	}
	return pool, nil // Close after drain.
}
```

## Checklist

- [ ] Go 1.27.x/pgx v5.14.1+; allow-list, constructors, snapshots, TLS/auth, secrets.
- [ ] Pool limits/timeouts/metrics/shutdown/`database/sql`; no N+1.
- [ ] Query mode/cache/pooler; no untrusted `SimpleProtocol`; logs redacted.

## Related references

- `queries-and-scanning.md` — modes, parameters, scanning, SQLSTATEs.
- `transactions-and-retries.md` — pool ownership, isolation, retries.

## Sources

- [CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [strategy](https://github.com/jackc/pgx/blob/v5.14.1/CONNECTION_STRATEGY.md)
- [pgxpool](https://pkg.go.dev/github.com/jackc/pgx/v5/pgxpool@v5.14.1)
