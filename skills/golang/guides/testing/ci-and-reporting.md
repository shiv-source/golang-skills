# Test CI and Reporting

## Read this when

Producing machine-readable test results, collecting artifacts, merging coverage, diagnosing flaky CI tests, or choosing
test commands for a pipeline.

**Version:** Go 1.27.x. `go test -json` includes `OutputType`; `go tool covdata` merges coverage data from separate
runs.

## Hard rules

- Use `go test -json` or `test2json` for CI output; parse events, do not scrape human-readable test names from
  interleaved logs.
- Keep test output structured and bounded: one event stream per package, captured stderr, and no secrets in test logs or
  artifacts.
- Upload failure artifacts (profiles, traces, testdata reproducers, container logs) with a retention policy; redact
  credentials and personal data.
- Use `-run`, `-skip`, and `-list` for targeted reruns only; do not skip failing tests permanently to make CI green.
- Treat flaky tests as defects. Reproduce with `-count` and `-shuffle`, then quarantine with an owner and expiry if
  necessary; do not add blind retries.
- Merge binary coverage directories from `GOCOVERDIR` with `go tool covdata merge` when tests run in separate jobs;
  plain `-coverprofile` files need a text-profile merge tool. Publish the merged profile/percentage with the command
  used.

## CI commands

```bash
test -z "$(gofmt -l .)"
go mod tidy -diff
go vet ./...
go test -json -count=1 -timeout=10m ./... > test.json
go test -race -count=1 ./... >/dev/null
```

- `gofmt -l` exits 0 even when files are listed; wrap it as shown.
- `-count=1` disables test-result caching for signals; use `-coverprofile` or `go test -covermode=atomic` only on the
  jobs that need it.
- A `-timeout` bounds a hung test; also set the CI job timeout. A timed-out test should produce a goroutine dump, not a
  silent cancellation.
- For package-specific parallel jobs, either build with `-cover`/`GOCOVERDIR` and merge directories with
  `go tool covdata merge` then `textfmt`, or merge text profiles with your coverage tool; `covdata` does not read
  `-coverprofile` files. Use `go test -coverpkg` with a documented scope when needed.

## Reporting and artifacts

- `t.ArtifactDir()` (Go 1.26) stores per-test artifacts when the runner enables `-artifacts`/`-outputdir`; otherwise
  write under `t.TempDir` and upload on failure.
- Use `-v` only for local/debug runs or small targeted jobs; `-json` carries test events and output without relying on
  line prefixes.
- Include package, test name, failure, duration, and a stable request/trace ID where available. Never emit raw request
  bodies, tokens, or cookies.
- On failure, print the failing command and environment (`GOOS`, `GOARCH`, `GOTOOLCHAIN`, service versions) once, not
  per test case.
- Capture a goroutine dump on timeout with `GOTRACEBACK=all` or the test runner's timeout output; attach it to the
  failed job.

## Coverage and flake triage

- Measure coverage per meaningful boundary; a high total can hide untested error paths. Fail coverage gates only on the
  agreed scope.
- Run `go test -shuffle=on -count=20 ./pkg` to expose order dependence; use `-run`/`-skip` to isolate a failing case.
- Check for leaked goroutines, open files, and temporary directories in the same job
  (`../troubleshooting/hangs-leaks-and-deadlocks.md`).
- A retry can hide a race or shared-state bug; record flake rate and fix the cause before adding retry policy.

## Checklist

- [ ] CI uses `go test -json`, explicit timeouts, and non-cached runs.
- [ ] `gofmt` gate actually fails on output; module drift uses `go mod tidy -diff`.
- [ ] Failure artifacts are uploaded with secret redaction.
- [ ] Flaky tests are reproduced, owned, and not silently retried.
- [ ] Coverage is merged/scoped and reported with commands.

## Related references

- Read `golden-and-running.md` for local test commands, fakes, and coverage.
- Read `../modules-and-tooling/modules-and-tooling.md` for module/build CI.

## Sources

- [`go test` flags](https://pkg.go.dev/cmd/go#hdr-Testing_flags)
- [`test2json`](https://pkg.go.dev/cmd/test2json)
- [`t.ArtifactDir`](https://pkg.go.dev/testing#T.ArtifactDir)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
