# Testing

## Read this when

Writing, fixing, or reviewing tests: table tests, subtests, fuzzing, race or
coverage runs, time-dependent tests, HTTP tests, test doubles.

**Version:** Go 1.27.x. `testing/synctest` is stable since Go 1.25 (experimental
in 1.24); `b.Loop`, `t.Context`, and `t.Chdir` are Go 1.24+; `t.ArtifactDir` and
`testing/cryptotest` are Go 1.26+; `httptest.NewTestServer` and `synctest.Sleep`
are Go 1.27+.

## Hard rules

- Every table case is named and runs as a subtest; one failure must not hide the
  rest. Test behavior through the public API, not unexported internals.
- `t.Helper()` in helpers and `t.Cleanup` for owned resources; use deterministic
  fixtures and never depend on live network or wall clock.
- Never `time.Sleep` to synchronize; use a channel, `synctest.Wait`, or
  `synctest.Sleep`. `t.Fatal`/`t.FailNow` only from the test goroutine.
- Every parser, decoder, or untrusted-input path has a fuzz target with a small
  corpus and a documented invariant.
- Run `go test -race ./...` for concurrent code and `-shuffle=on` for order
  dependence. Test output is pristine; a warning, leaked goroutine, or skipped
  assertion is a finding.

## Route this topic

| Task or need                                                                            | Read                                               |
| --------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Table tests, subtests, helpers/fixtures, Bad/Good                                       | [table-and-helpers.md](table-and-helpers.md)       |
| Fuzz targets, corpus design, invariants, reproducers                                    | [fuzzing.md](fuzzing.md)                           |
| Time-dependent/concurrent tests, `synctest`, deterministic crypto                       | [time-and-concurrency.md](time-and-concurrency.md) |
| `httptest` mechanics, in-memory servers/TLS, request construction, synctest integration | [http-tests.md](http-tests.md)                     |
| Golden files, test doubles/fakes, running/coverage/shuffle                              | [golden-and-running.md](golden-and-running.md)     |
| Real database/queue/container integration and end-to-end boundaries                     | [integration-and-e2e.md](integration-and-e2e.md)   |
| JSON test output, artifacts, coverage merging, CI reporting, flakes                     | [ci-and-reporting.md](ci-and-reporting.md)         |

Load the hub plus one leaf; add a second leaf only for a cross-layer review.

## Related references

- Read `../concurrency/concurrency.md` for goroutine ownership, leaks, and race
  detection.
- Read `../http-services/http-services.md` for server handlers and request
  behavior under test.

## Sources

- [`testing` package](https://pkg.go.dev/testing)
- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [`testing/cryptotest`](https://pkg.go.dev/testing/cryptotest)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
