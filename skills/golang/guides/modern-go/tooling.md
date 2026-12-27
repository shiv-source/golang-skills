# Modernization Tooling

## Read this when

Running `go fix`, choosing between `go fix`, `golangci-lint modernize`, and manual edits, fixing `stdversion` failures,
or updating Go tools, docs, and dependencies. Configuration rules are in `../modules-and-tooling/lint.md`;
module/toolchain rules are in `../modules-and-tooling/modules-and-tooling.md`.

**Version:** Go 1.27.x; `golangci-lint` v2.13+ for Go 1.27 support, including the Go 1.27 `modernize` analyzers
(`modernize` since v2.6.0; v2.13.0 pinned `x/tools` v0.49.0; reviewed 2026-12-26 against v2.16.0 docs). Verify installed
tool versions before relying on a fixer.

## Hard rules

- Run `go fix` and autofixing linters on a clean branch; review every diff and keep changes only when tests pass. Never
  auto-rewrite untouched code during an unrelated task.
- `go fix` skips fixes that would edit generated files; fix the generator instead. Semantic conflicts can need manual
  cleanup: rerun until the tree reaches a fixed point.
- `golangci-lint modernize` and `go fix` overlap but do not have identical coverage; check the installed versions and
  use whichever covers the change, not both blindly. See `../modules-and-tooling/lint.md` for the pinned v2 config.
- A `stdversion` failure is fixed by correcting the API or the module's `go` line with explicit approval; never lower
  `go` for compatibility and never add a pre-1.27 fallback.
- Pin CI/local tools. Official golangci-lint docs recommend a pinned binary, not `go install`/tool directives; ordinary
  Go tools may use `go.mod` `tool` directives (`../modules-and-tooling/modules-and-tooling.md`).
- Before updating a dependency, run the tests and review release notes for breaking changes; do not upgrade unrelated
  modules during a feature task.

## `go fix` workflow

```bash
go tool fix help             # analyzers for the installed toolchain
go fix -diff ./...           # preview
go fix -any ./...            # one targeted modernizer
go fix ./...                 # apply safe transformations
GOOS=linux GOARCH=amd64 go fix ./...
```

- Go 1.27 adds `atomictypes`, `embedlit`, `slicesbackward`, and `unsafefuncs`; `waitgroup` is renamed `waitgroupgo`;
  `fmtappendf` is removed. `go fix` coverage evolves with the toolchain: always start with `go tool fix help`.
- Go 1.26 added source-level inlining: mark a wrapper/replacement with `//go:fix inline`, run `go fix` (or the `inline`
  analyzer), and review caller diffs as an API migration; `go tool fix help` lists `inline`.
- Modernizers cover loop/range style, pointer helpers, maps/slices helpers, string builder/cut/seq patterns, JSON tags,
  atomic types, reflection helpers, test context, inlining, and more (`any`, `errorsastype`, `forvar`, `inline`,
  `mapsloop`, `minmax`, `newexpr`, `omitzero`, `rangeint`, `reflecttypefor`, `slicescontains`, `slicessort`,
  `stditerators`, `stringsbuilder`, `stringscut`, `stringscutprefix`, `stringsseq`, `testingcontext`).
- Fixes that would edit generated files are skipped; keep generated code generated. If a fixer produces a semantic
  conflict, resolve manually, rerun `go fix` to a fixed point, then run the full test suite.

## `golangci-lint modernize`

The `modernize` linter (linter suite from `x/tools/go/analysis/passes/modernize`) has been in golangci-lint since
v2.6.0, but Go 1.27 support, including the Go 1.27 `modernize` analyzers (v2.13.0 pinned `x/tools` v0.49.0), requires
v2.13.0+; use the current v2.16.0+ release. It can report and autofix overlapping modernizations and is configured by
`../modules-and-tooling/lint.md`.

```bash
golangci-lint run --enable-only modernize ./...
golangci-lint run ./...       # full configured set
```

- Use `--enable-only modernize` to isolate suggestions; do not make `--enable-only modernize` the committed default
  command. Keep `modernize` enabled in the normal `.golangci.yml` set as in `../modules-and-tooling/lint.md`.
- Review autofixes with `--fix` on a clean branch; rerun tests and `go vet`.
- `go fix` and `golangci-lint modernize` may disagree because of tool version coverage; do not chase contradictory edits
  blindly.

## Standard-library and module commands

- `go test` runs the `stdversion` vet check in Go 1.27 and reports symbols too new for the module's `go` line;
  `go build` catches language features too new. Fix the finding, or upgrade the `go` line only after an explicit
  decision.
- `go mod tidy` for `go 1.27+` modules merges duplicate `require` blocks into the standard direct/indirect layout,
  preserving comments; run it after a `go` bump or manual merge (`../modules-and-tooling/modules-and-tooling.md`).
- Use `go doc`, not `go tool doc`; `go doc package@version` inspects another version without changing `go.mod`, and
  `go doc -ex` shows executable examples.
- `go test -json` adds an optional `OutputType` field (`error`, `error-continue`, `frame`) for tooling that
  distinguishes output kinds.
- `go tool trace -http` binds to localhost; pass `-http=0.0.0.0:6060` explicitly only when intentionally exposing the
  viewer.
- Tool directives: `go get -tool`, `go tool <name>`, and `go install tool` pin ordinary tools in `go.mod` (Go 1.24+). Do
  not add golangci-lint that way; its official docs recommend the pinned binary (`../modules-and-tooling/lint.md`).

## Dependency and toolchain updates

1. Read release notes/changelog and check Go 1.27 compatibility.
2. Run `go mod tidy`; review `go.mod`/`go.sum` diffs.
3. Run `go vet ./...`, `go test ./...`, `go test -race ./...`, and `govulncheck ./...`; fuzz changed parsers.
4. Upgrade the `go` line only deliberately; never downgrade to silence a lint or `stdversion` failure.

## Verify

```bash
go version
go tool fix help
gofmt -l .
go vet ./...
go test ./...
go test -race ./...
go fix -diff ./...
go mod tidy
git diff --exit-code go.mod go.sum  # when no dependency change is intended
```

## Related references

- Read `../modules-and-tooling/modules-and-tooling.md` for toolchain pins, `go fix`, and modules.
- Read `../modules-and-tooling/lint.md` for golangci-lint v2 config and `modernize` setup.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
- [`go fix` help in Go 1.27.x](https://pkg.go.dev/cmd/fix)
- [Go 1.26 release notes](https://go.dev/doc/go1.26)
- [`go doc`](https://pkg.go.dev/cmd/doc)
- [golangci-lint linters and `modernize`](https://golangci-lint.run/docs/linters/)
- [golangci-lint local installation](https://golangci-lint.run/docs/welcome/install/local/)
