# Testing: Golden Files and Running Tests

## Read this when

Managing golden files, designing test doubles/fakes, or choosing commands for race/shuffle/coverage/fuzz runs in local
development or CI.

**Version:** Go 1.27.x. `go test` runs `stdversion` vet by default; `b.Loop` and `t.Context` are Go 1.24+;
`t.ArtifactDir` is Go 1.26+.

## Hard rules

- Keep golden files in `testdata/`; add an `-update` flag to rewrite them deliberately. Review the golden diff; never
  update it only to make the test pass.
- Define interfaces at the consumer, small and justified by a real need (`../language-and-idioms/interfaces.md`). Prefer
  a small fake over a generated mock.
- Do not mock a type you own; assert call counts/order only when the interaction is the behavior under test. Shared
  fakes live in `_test.go` or `internal/testutil`; never ship test-only code in a public API.
- Run `-race` before merge for concurrent code; keep the suite green, not merely present. Reproduce shuffle failures
  with the printed seed.
- Coverage maps untested paths; never set a percentage target or write tests only to raise the number. Record actual
  command output.

## Golden files and test doubles

- Golden files capture large stable output; provide an explicit update path, require review, and avoid embedding
  timestamps/randomness.
- `t.ArtifactDir()` (1.26) returns a temporary directory removed after the test; use `go test -artifacts -outputdir=out`
  when artifacts must persist under `out`.
- Fakes implement consumer-owned interfaces and return behavior, not call logs, unless interaction ordering is the
  contract under test.
- Keep fakes deterministic and thread-safe if parallel tests use them; isolate mutable fake state per test.
- Prefer real values/standard library over mocks when the behavior is cheap and observable.
- Exercise I/O error and short-read paths with `testing/iotest` (`ErrReader`, `OneByteReader`, `HalfReader`,
  `DataErrReader`, `TimeoutReader`, `TruncateWriter`) instead of hand-rolled fakes; `iotest.TestReader` validates a
  custom `io.Reader`.

## Running

```bash
go test ./...
go test -race ./...
go test -shuffle=on ./...
go test -coverprofile=cover.out ./... && go tool cover -func=cover.out
go test -fuzz=FuzzParse -fuzztime=30s .
```

- `-race` is required before merge for concurrent code; ensure the suite passes under `-race`, not only without it.
- `-shuffle=on` prints the seed; reproduce a failure with `-shuffle=<seed>`.
- `-count=1` disables the test cache when verifying a change.
- `go test` runs `stdversion` vet by default in Go 1.27; `go vet ./...` and `go test -race` should be clean.
- A warning, leaked goroutine, skipped assertion, or unexpected log output is a finding, not acceptable test noise.

## Checklist

- [ ] Golden updates are explicit and reviewed; no timestamps/randomness.
- [ ] Consumer interfaces are small; fakes are deterministic and scoped.
- [ ] No test-only code in public APIs; shared test helpers are isolated.
- [ ] `-race`, `-shuffle=on` (seed recorded), and `-count=1` runs pass.
- [ ] Coverage gaps reviewed without gaming percentages; output pristine.

## Verify

```bash
go test ./...
go test -race ./...
go test -shuffle=on ./...
go vet ./...
```

## Related references

- Read `testing.md` for the hub to table tests, fuzzing, synctest, and HTTP.
- Read `../language-and-idioms/interfaces.md` for consumer-owned interface and seam design.

## Sources

- [`testing` package](https://pkg.go.dev/testing)
- [`testing/iotest` package](https://pkg.go.dev/testing/iotest)
- [`testing` flags](https://pkg.go.dev/cmd/go#hdr-Testing_flags)
- [Go 1.26 release notes: `ArtifactDir`](https://go.dev/doc/go1.26)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
