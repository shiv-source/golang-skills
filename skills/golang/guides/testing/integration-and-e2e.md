# Integration and End-to-End Tests

## Read this when

Testing against a real database, queue, HTTP dependency, container, or the full
service boundary; deciding what belongs in CI versus local runs.

**Version:** Go 1.27.x. Package-specific container/test helpers belong in a
future `skills/golang-<package>/` skill; this leaf owns the strategy.

## Hard rules

- Test behavior at the smallest boundary that proves the contract. Do not turn
  every unit test into an end-to-end test; keep fast tests fast.
- Use real dependencies where semantics matter (SQL, transactions, encoding,
  migrations) and fakes where the boundary is intentionally external. Never mock
  the thing you are trying to verify.
- Every integration test has an explicit opt-in (`-short` skip, build tag, or
  environment guard) and a clear command in CI; a default `go test ./...` must
  not depend on a developer's local services.
- Provision dependencies through a reproducible harness (containers, test
  database, or a documented service), wait for readiness, and clean up in
  `t.Cleanup`/`TestMain` with bounded timeouts.
- Isolate state per test or per package: unique schema/database, unique tenant
  IDs, or rollback after each case. Parallel tests must not share mutable
  fixtures.
- Fail with enough context and artifacts; quarantine or fix flaky tests rather
  than retrying them indefinitely in CI.

## Test shape

```go
func TestPostgresStore(t *testing.T) {
	if testing.Short() {
		t.Skip("requires Postgres")
	}
	db := startPostgres(t) // registers cleanup and waits for readiness
	store := NewStore(db)
	ctx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()

	// Exercise one contract with a unique tenant and explicit assertions.
}
```

- `startPostgres` must be app-local test infrastructure; it should not hide a
  service that can remain running after the test.
- Prefer a single migrated schema for the package plus per-test data/tenant
  isolation over recreating the whole database for every case unless migrations
  themselves are under test.
- Use `t.Cleanup` for containers, connections, and temporary directories;
  cleanup order is LIFO, so register the resource before its dependency.
- A timeout on the test context prevents a broken external service from hanging
  the suite; do not use sleeps to wait for readiness.

## End-to-end boundaries

- E2E tests cover a small, high-value set of user journeys through the real
  transport/auth/config wiring. Assert outcomes and user-visible errors, not
  internal queries.
- Seed through the same APIs/migrations users use when possible; direct SQL
  fixtures couple tests to implementation details.
- Capture request IDs, service logs, and diagnostic artifacts on failure, but
  redact tokens, cookies, and PII.
- Run integration/e2e tests in a separate CI job/step with explicit service
  health checks and a bounded timeout; report failures with the command and
  environment used.

## What to cover

- Database migrations, transaction/session state, constraint errors, and
  concurrency-sensitive queries against the real engine.
- HTTP/auth middleware integration, JSON/binary contract, timeouts, and error
  mapping (`../http-services/server-testing.md`).
- Queue/webhook delivery and idempotency; retries under a real failure.
- External service outages/timeouts at the boundary, not just happy paths.

## Checklist

- [ ] Integration tests opt in explicitly; unit tests remain fast and isolated.
- [ ] Dependencies are real where semantics matter and cleaned up boundedly.
- [ ] State and tenants are isolated; parallel tests do not share fixtures.
- [ ] Failures include context/artifacts with secrets redacted.
- [ ] CI has a separate, documented integration job with timeouts.

## Related references

- Read `testing.md` for the testing hub, synctest, and fakes.
- Read `../database/database.md` for migrations, pools, and transaction
  semantics.

## Sources

- [`testing` package](https://pkg.go.dev/testing)
- [Go testing flags](https://pkg.go.dev/cmd/go#hdr-Testing_flags)
- [Testcontainers for Go](https://golang.testcontainers.org/)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
