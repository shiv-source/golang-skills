# Lint and Static Analysis

## Read this when

Configuring golangci-lint, choosing linters, adding exclusions/`//nolint`,
migrating a v1 config, wiring lint into CI, or triaging findings.

**Version:** Go 1.27.x; golangci-lint v2.x with config `version: "2"`.
**Reviewed:** 2026-12-25 against golangci-lint v2.16.0 (latest release); verify
the current stable v2 release. golangci-lint v2 cannot read v1 configs.

## Hard rules

- Commit one `.golangci.yml` with `version: "2"`; run `config verify`. Never
  mix v1 keys; migrate with `golangci-lint migrate` and review it (comments are
  not migrated).
- Keep `linters.default: standard` (errcheck, govet, ineffassign, staticcheck,
  unused) plus explicit high-signal linters. Never `default: all`: upstream
  changes can fail CI without a code change.
- Pin a specific golangci-lint v2 binary in CI/local (official binary, Docker,
  or GitHub Action); never `@latest` in CI. Make lint fail CI; disable truncation
  (`max-issues-per-linter: 0`, `max-same-issues: 0`).
- Fix the cause first. Use a targeted exclusion or
  `//nolint:<linter> // reason`; no `//nolint:all` or file-wide suppression
  without review; remove stale directives.
- Never globally disable `errcheck`, `govet`, `staticcheck`, or `gosec`, or
  exclude all `_test.go`. Use narrow rules; exclude generated/vendor code
  (`generated: strict`), set `warn-unused: true`.
- Format with `fmt` or `run --fix`; review the diff. Do not mix competing
  formatters without repo agreement.
- Lint complements `go test -race`, `go vet`, `go build`, `govulncheck`, and
  `go fix`; `govulncheck` is not a linter.
- Leave `run.go` unset to follow `go.mod` (Go 1.27.x); never target older Go.
  Enable `modernize` for 1.27 idioms and review fixes with tests.
- Baseline legacy code (`--new-from-rev`/`--new-from-merge-base`) and ratchet
  linters; `--new` can skip with unstaged files.
- Treat `gosec`/secret findings as real; use `<redacted>` in tests.

## Starter config

```yaml
version: "2"

run:
  timeout: 5m
  tests: true
  modules-download-mode: readonly

linters:
  default: standard
  enable:
    - bodyclose
    - canonicalheader
    - containedctx
    - contextcheck
    - copyloopvar
    - errname
    - errorlint
    - exhaustive
    - forcetypeassert
    - gocritic
    - gosec
    - modernize
    - nilerr
    - nilnesserr
    - noctx
    - nolintlint
    - rowserrcheck
    - sloglint
    - sqlclosecheck
    - thelper
    - usestdlibvars
    - usetesting
  settings:
    nolintlint:
      require-explanation: true
      require-specific: true
  exclusions:
    generated: strict
    warn-unused: true

formatters:
  enable:
    - gofmt
    - goimports

issues:
  max-issues-per-linter: 0
  max-same-issues: 0
```

Adjust per repo; a smaller enforced set beats a large set forcing blanket
exclusions. Do not add a linter you will not fix.

## Choose linters by concern

| Concern | High-signal linters |
| --- | --- |
| Errors | `errcheck`, `errorlint`, `errname`, `nilerr`, `nilnesserr` (`wrapcheck` optional) |
| Context/HTTP | `noctx`, `contextcheck`, `containedctx`, `bodyclose`, `canonicalheader` |
| Concurrency | `govet` (`copylocks`, `loopclosure`), `fatcontext`; pair with `-race` |
| Database | `rowserrcheck`, `sqlclosecheck` |
| Security | `gosec`, `bidichk`, `asciicheck`; triage each |
| Safety | `forcetypeassert` |
| Testing | `thelper`, `usetesting` (`testifylint` only with testify) |
| Observability | `sloglint`, `loggercheck` |
| Modern Go | `modernize`; review, never auto-edit untouched code |
| Style | `revive`, `gocritic`, `goconst`, `predeclared` |

Do not enable globally by default: `funlen`, `gocyclo`, `gocognit`, `lll`,
`varnamelen`, `mnd`, `dupl`, `wsl`/`wsl_v5`, `nlreturn`, `exhaustruct`/
`exhaustruct_v5`, `nonamedreturns`, `testpackage`. Respect thresholds in repos
already using them; optional `govet` analyzers (`shadow`, `fieldalignment`) are
noisy—enable deliberately.

## Commands and workflow

```bash
golangci-lint version
golangci-lint config verify
golangci-lint config path
golangci-lint linters
golangci-lint run ./...
golangci-lint fmt --diff
golangci-lint run --fix
golangci-lint migrate
```

- `run` reports linter/formatter findings without rewriting; use `fmt` to format
  and `run --fix` for fixes plus formatting. Review every auto-fix.
- `fmt --diff` exits non-zero on diffs, so it can gate CI.
- Use `--fast-only` for local/pre-commit loops (first run caches types); CI runs
  the full set.
- Use `run --enable-only errcheck ./...` to isolate a finding; do not commit it
  as the project default.
- Install a pinned binary; official docs warn `go install` and `go tool` builds
  can drift with local Go and dependency changes.
- `config verify` validates the schema; `config path` shows the loaded config
  (`-v` for detail). Run from the module root; use `run.build-tags` for tagged
  files; keep tests enabled.
- Keep `gofmt`, `go vet`, `go test`, `go test -race`, and `govulncheck` as
  separate gates (`modules-and-tooling.md`, `security.md`).

## Exclusions and nolint

Prefer a fix. For systemic false positives, use a narrow exclusion:

```yaml
linters:
  exclusions:
    generated: strict
    rules:
      - path: internal/hmac/
        linters:
          - gosec
        text: "weak cryptographic primitive"
```

- `nolint` is a directive: no spaces after `//` or around the colon; put the
  reason on the same line: `//nolint:gosec // fixture value, not a credential`.
- Name specific linters; `//nolint:all` is a last resort. `typecheck` is not a
  linter and cannot be disabled—fix compile errors.
- `nolintlint` (`require-explanation`, `require-specific`) enforces this;
  default `allow-unused: false` reports stale directives.
- Do not suppress `errcheck` for `Close` on writable files; check or explicitly
  discard the error.
- Presets are risky: `std-error-handling` weakens error checks; `comments`
  suppresses docs this skill requires.

## Legacy adoption and CI

- Legacy code: enable linters incrementally and require new/changed code to
  pass: `golangci-lint run --new-from-rev=origin/main` (fetch the base first) or
  `--new-from-merge-base=origin/main` for PRs. `--whole-files` reports issues in
  touched files outside the diff; use only when accepted.
- CI: pin the version, run `config verify`, then `golangci-lint run` with a
  timeout and fail on non-zero; `fmt --diff` is an optional explicit format gate.
  Cache Go build and `GOLANGCI_LINT_CACHE`; do not rely on `--fix`.
- A PR adding a linter or exclusion states why and includes fixes or baseline.
- Use clean PR checkouts; local `--new` semantics depend on unstaged files.

## Bad to good

```go
// Bad: ignored error, no context, unchecked body, non-canonical header.
func fetch(url string) ([]byte, error) {
	resp, _ := http.Get(url)
	header := http.Header{}
	header["content-type"] = []string{"application/json"}
	return io.ReadAll(resp.Body), nil
}
```

```go
// Good: context-aware request, checked error, canonical header, closed body.
func fetch(ctx context.Context, client *http.Client, url string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, fmt.Errorf("new request: %w", err)
	}
	req.Header.Set("Accept", "application/json")
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("do request: %w", err)
	}
	defer resp.Body.Close()

	const maxBody = 1 << 20
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBody+1))
	if err != nil {
		return nil, fmt.Errorf("read response: %w", err)
	}
	if len(body) > maxBody {
		return nil, fmt.Errorf("response exceeds %d bytes", maxBody)
	}
	return body, nil
}
```

## Checklist

- [ ] `.golangci.yml` has `version: "2"` and passes `config verify`.
- [ ] `default: standard` plus explicit high-signal linters; no global
      `default: all` or blanket disable of core linters.
- [ ] golangci-lint version pinned; issue truncation disabled.
- [ ] Exclusions and `//nolint` are specific, justified, minimal; generated
      code excluded; tests linted.
- [ ] `fmt`/`run --fix` diffs reviewed; `go vet`, `go test`, `-race`, and
      `govulncheck` pass.
- [ ] Legacy code baselined; no older Go target or Go 1.26 path.

## Related references

- Read `testing.md` for test structure, race runs, and verification commands.
- Read `modules-and-tooling.md` for toolchain pins, `go vet`, and `go fix`.

## Sources

- [golangci-lint configuration reference](https://golangci-lint.run/docs/configuration/file/)
- [golangci-lint command-line reference](https://golangci-lint.run/docs/configuration/cli/)
- [golangci-lint linters](https://golangci-lint.run/docs/linters/)
- [golangci-lint false positives and nolint](https://golangci-lint.run/docs/linters/false-positives/)
- [golangci-lint migration](https://golangci-lint.run/docs/product/migration-guide/)
- [golangci-lint CI installation](https://golangci-lint.run/docs/welcome/install/ci/)
- [Go `vet`](https://pkg.go.dev/cmd/vet)
