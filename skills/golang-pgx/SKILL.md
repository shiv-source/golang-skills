---
name: golang-pgx
description: Use when building, reviewing, or debugging PostgreSQL access in Go 1.27.x with github.com/jackc/pgx/v5, including pgxpool, QueryExecMode, scanning, pgtype, transactions, CopyFrom, batches, LISTEN/NOTIFY, TLS, and integration tests.
---

# pgx v5 on Go 1.27

## Version policy

**Go 1.27.x only (go1.27.5 or newer 1.27.x). The module's `go` line is law.** Read `go.mod` first.

- Below Go 1.27, recommend an upgrade; never downgrade `go` or add shims.
- **pgx v5.14.1 or newer v5.14.x only**: latest v5.14.1 (verified 2026-12-27). The 5.14.1 security floor fixes
  simple-protocol `E''` SQL injection; 5.14.0 fixes `verify-ca` hostname checking, simple-protocol identifier parsing,
  and oversized-`CopyFrom` row injection, and drops PostgreSQL 14. Recheck the latest patch before upgrade.
- **PostgreSQL 15–19** only. pgx v4 projects upgrade via upstream's v5 guide; no v4-to-v5 migration workflow. Do not
  adopt v6 or prereleases.
- v5.14 added opt-in `pgx.Connect2`, `pgxpool.New2`, and `stdlib.OpenDB2` while retaining legacy constructors. Use the
  new path for new code unless repository convention says otherwise; respect its migration/API-stability notes.
- Requires companion `golang` skill for Go-level SQL, context, error, security, concurrency, and operations rules. Never
  copy a Go baseline or recommend pgx v4 patterns.

## Project check

1. Read `go.mod`: confirm Go `1.27.x` and pgx `v5.14.1+`; on older v5 or v4 recommend an upgrade before applying this
   skill.
2. Inventory connection construction, pool/TLS settings, query modes, scanning, type registration, transactions and
   retries, `CopyFrom`, batches, notifications, and test commands; follow existing project choices.
3. Flag `SimpleProtocol`, session-scoped settings, `LISTEN`, `CopyFrom`, TLS overrides, and `database/sql` adapters;
   these are the highest-risk boundaries.

## Route the task

| Request                                                         | Read                          |
| --------------------------------------------------------------- | ----------------------------- |
| Connections, TLS, pool, query modes, `database/sql`, tracing    | `connections-and-pool.md`     |
| Queries, rows, scanning, NULLs, named args, SQLSTATE errors     | `queries-and-scanning.md`     |
| JSON, numeric, time, UUID, arrays/ranges, custom codecs         | `types-and-codecs.md`         |
| `BeginTx`, isolation, savepoints, retries, locks, session state | `transactions-and-retries.md` |
| `CopyFrom`, `SendBatch`, pipelines, bulk limits                 | `bulk-and-batches.md`         |
| LISTEN/NOTIFY, waits, reconnects, delivery semantics            | `listen-and-notify.md`        |
| Real PostgreSQL tests, isolation, waits, mocks, race            | `testing.md`                  |
| Go errors, context, security, layout, migrations, operations    | `golang` skill references     |

Load one primary reference; add a second only for a named boundary. The `golang` companion owns core policy.

## Hard rules

- **Own connections.** Use one process-wide `*pgxpool.Pool`; `*pgx.Conn` is not concurrency-safe. Release acquired
  connections, close rows/check `rows.Err()`, never hold a pool slot across unrelated work; close the pool after
  in-flight work drains.
- **Verify and construct deliberately.** Use `verify-full` with roots (`sslrootcert` or `sslrootcert=system`); never
  disable verification, log credentials/DSNs, or rely on `verify-ca` for hostnames—v5.14.0 checks legacy no-root
  `verify-ca`; file/custom roots check CA only, legacy `sslrootcert=system` forces `verify-full`, and new path rejects
  `verify-ca` with system roots. `Connect2`/`New2`/`OpenDB2` re-resolve DNS/TLS/credentials/env per physical connection;
  never pass new-path snapshots to legacy constructors; inspect `PgConn().ConnectionInfo()` on `*pgx.Conn`.
- **Size pools and timeouts.** Derive `MaxConns` from database/replica capacity; set `MinConns`/`MinIdleConns`,
  lifetime/jitter/idle limits, positive `HealthCheckPeriod`, and explicit ping/connect timeouts. Observe `Pool.Stat()`,
  close on shutdown, and never create a pool per request.
- **Restrict execution modes.** Keep default `QueryExecModeCacheStatement` unless a measured need or pooler constraint
  requires otherwise. `SimpleProtocol` re-encodes arguments into SQL; use it only for fixed SQL with trusted inputs.
  Verify PgBouncer/transaction-pooler support before changing modes or statement caching.
- **Bind values; allowlist identifiers.** Dynamic table, column, or sort identifiers come from a fixed allowlist; query
  rewriting is not escaping. Map `pgconn.PgError` by SQLSTATE, handle `pgx.ErrNoRows`, and keep SQL/arguments out of
  logs and errors.
- **Respect types and nulls.** Scan NULLs into pointer/`pgtype`/`sql.Null[T]` targets deliberately; use exact numeric
  types, explicit time zones, validated UUID/JSON, and correct array/range shapes. Register custom types through
  `AfterConnect`/`LoadType`/`LoadTypes`; never share or mutate a `pgtype.Map` concurrently.
- **Treat transactions as whole units.** Use `BeginTx` with the needed isolation/access, defer rollback, check commit,
  keep transactions short, and retry only retryable whole transactions with bounded jitter. Never retry ambiguous or
  non-idempotent side effects; use `SET LOCAL` for transaction-local state and dedicated connections for session state.
- **Bound bulk and async work.** Validate identifiers, stream `CopyFrom` in bounded chunks, and respect field/memory
  limits. Consume and close `SendBatch` results in order. `LISTEN`/`NOTIFY` needs a dedicated connection,
  context-cancelled waits, reconnect/resubscribe handling, and untrusted-payload limits; it is not a durable queue.
- **Test against PostgreSQL.** SQL, locking, types, COPY, and notifications need real PostgreSQL 15–19 tests with
  isolated databases/schemas, migrations, deterministic waits, and cleanup. Mocks only for control-flow seams; follow
  `golang` for tests/errors/context/concurrency/tooling.

## Top pgx mistakes to avoid

| Do not write                                                                                    | Write                                                                                        |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Hard-coded DSN/password or `sslmode=disable`; new-path config passed to legacy constructors     | Secret-provider/env config, `verify-full` with roots, correct constructor path               |
| Unbounded pool, missing ping/health timeouts, closed before requests finish, leaked acquire     | Budgeted `pgxpool`, explicit timeouts/health check, deferred release and graceful close      |
| `SimpleProtocol` with user values, formatted SQL, string-matched database errors                | Parameterized queries, identifier allowlists, SQLSTATE `PgError` mapping                     |
| NULL/inexact data scanned into plain types; shared map use; unvalidated custom types            | Deliberate NULL targets, exact types, `AfterConnect` registration, validated codecs          |
| Retrying inside a transaction or non-idempotent write; unchecked commit; leaked session setting | Whole-transaction retry, idempotency boundary, checked commit, `SET LOCAL`/dedicated conn    |
| Unbounded `CopyFrom`, ignored batch `Close`, `LISTEN` on a pool query, sleeping in tests        | Bounded streaming load, ordered batch results/close, dedicated listener, deterministic waits |

## Workflow

1. Read `go.mod`; confirm Go 1.27.x and pgx v5.14.1+, then check constructors, pool, TLS, query modes, scans,
   transactions, bulk paths, notifications, and test commands.
2. Load one primary reference and only a named boundary reference; follow `golang` for cross-cutting policy.
3. Make the smallest correct change with parameterized SQL, explicit types, bounded pools/loads, and context-aware
   calls; verify against the pinned tag, test against PostgreSQL, inspect for leaked secrets, and report exact results.

## Verify

```bash
test -z "$(gofmt -l .)"
go vet ./...
go build ./...
go test ./...
go test -count=1 -race ./...   # when touching concurrency, pools, retries, or notifications
go mod tidy -diff
golangci-lint run ./...
```

Run integration tests against PostgreSQL 15–19 when the change affects SQL, types, transactions, COPY, batches, or
notifications. Never claim a command passed without output; report missing databases/fixtures as not run.

## Red flags

- "Pool defaults are fine" / "One connection per request" / "Ping timeout is not needed."
- "Simple protocol is easier" / "Rewriting is escaping" / "Verify-ca with roots checks the hostname."
- "Scan NULL into a string" / "Use float for money" / "Retry inside a transaction" / "Mock PostgreSQL is enough."

## Sources

- [pgx v5.14.1 CHANGELOG](https://github.com/jackc/pgx/blob/v5.14.1/CHANGELOG.md)
- [pgx connection strategy](https://github.com/jackc/pgx/blob/v5.14.1/CONNECTION_STRATEGY.md)
- [pgx v5 package documentation](https://pkg.go.dev/github.com/jackc/pgx/v5@v5.14.1)
- [pgxpool documentation](https://pkg.go.dev/github.com/jackc/pgx/v5/pgxpool@v5.14.1)
