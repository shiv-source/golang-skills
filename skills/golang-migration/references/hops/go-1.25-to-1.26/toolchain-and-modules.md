# Toolchain, modules, and build: Go 1.25 to 1.26

## Read this when

Applying or reviewing toolchain, `go.mod`, `go fix`, documentation tooling, and build/CI changes for the Go 1.25 → 1.26
hop. Read with `coverage.md` and the shared workflow.

**Version:** Hop `go-1.25-to-1.26`; source Go 1.25.x → destination Go **1.26.12** (verified 2026-12-26). Standalone.

## Hard rules

- Use destination `GOTOOLCHAIN=go1.26.12` for build/verification; keep `go.mod` on the patch-free `go 1.26` line. Do not
  trust `go mod init` to write that line: behavior changed within Go 1.26.
- Review every automated `go fix`/modernizer diff and keep only test-passing changes; preview with `-diff` and run on a
  clean tree. Historical fixers are removed and must not be referenced by scripts.
- Update `go` line, toolchain pins, CI, containers, and docs together; never add build-tag shims or downgrade.

## go fix and documentation tooling

- Go 1.26 rewrote `go fix` on the analysis framework with modernizers and `//go:fix inline`; historical fixers were
  removed, fixes that would edit generated files are skipped, and `go tool fix help` lists flags/analyzers. Run
  `go tool fix help`, preview `go fix -diff` on selected packages, review each change, and rerun tests to a fixed point.
- `cmd/doc` and `go tool doc` were deleted; use `go doc`. Search scripts, Makefiles, CI, editor tasks, and developer
  docs for these commands and replace them; verify the replacement output.
- pprof `-http` now defaults to a flame graph; update profiling instructions or scripts that assumed the old default.

## Module bootstrap and the go line

- The Go build bootstrap requires **Go 1.24.6+**. Confirm build images, release builders, and CI images meet this floor
  before upgrading.
- **Exact `go mod init` behavior:** Go 1.26.0 wrote `go 1.25.0` (`DefaultModInitGoVersion` + `gover.Prev`), while Go
  1.26.12 passes `gover.Local()`; a local `GOTOOLCHAIN=go1.26.12 go mod init` probe on 2026-12-26 wrote `go 1.26.12`. Do
  not promise `go mod init` output without checking the installed patch. Write the patch-free line explicitly with
  `go mod edit -go=1.26` (or `go get go@1.26` where the repository uses that convention) and verify `go.mod` says
  `go 1.26`.
- After editing, run `go mod tidy -diff`, build, and tests under `go1.26.12`; review `go.mod`/`go.sum` and CI toolchain
  pins as one change set.

## Checklist

- [ ] Bootstrap/CI/build images meet Go 1.24.6+; destination toolchain is `go1.26.12` or latest stable 1.26 patch.
- [ ] `go mod edit -go=1.26` applied and verified; `go mod init` output was not assumed; tidy diff is clean.
- [ ] `go tool fix help` reviewed; `go fix -diff` changes reviewed/tested; no removed historical fixers referenced.
- [ ] `cmd/doc`/`go tool doc` references replaced with `go doc`; pprof `-http` docs updated.
- [ ] Toolchain pins, CI, containers, and docs align with `go 1.26`; no shims or downgrades.

## Related references

- Read `language-and-compiler.md` for linker/layout changes that may affect build/scanning tools.
- Read `coverage.md` for the authoritative source rows, classes, and verification methods.

## Sources

- [Go 1.26 release notes](https://go.dev/doc/go1.26)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
- [cmd/fix documentation](https://pkg.go.dev/cmd/fix)
- [Go source at go1.26.12](https://github.com/golang/go/tree/go1.26.12)
