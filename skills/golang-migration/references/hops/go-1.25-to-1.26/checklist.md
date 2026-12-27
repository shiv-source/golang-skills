# Checklist: Go 1.25 to 1.26

## Read this when

Executing or reviewing the Go 1.25 → 1.26 hop; use with `index.md`, `coverage.md`, and the shared `workflow.md`. This is
the executable order and exit gate for destination `go1.26.12`; it does not authorize combining hops.

**Version:** Hop `go-1.25-to-1.26`; source Go 1.25.x → destination Go **1.26.12** (released 2026-12-08; verified
2026-12-26). Re-verify the latest stable 1.26 patch before executing. Standalone.

## Hard rules

- Confirm the source `go` line is `1.25` and the destination is `go1.26.12` (or verified newer 1.26 patch); stop if the
  project is on 1.24 or earlier, or if the request combines 1.25 → 1.27.
- Follow the steps in order; record exact commands and observed output. A dependency requiring Go 1.27 blocks the hop.
- Every coverage row must be done or justified no-action with evidence before the exit gate; optional adoption is not a
  blocker.

## Step sequence

| Step | Action for this hop                                                                                                            | Required output / gate                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| 1    | Record source toolchain and baseline build/tests/goldens with `GOTOOLCHAIN=go1.25.x` (or delivered source toolchain).          | Baseline record with commands/results and known failures.                 |
| 2    | Inventory code, build tags, generated/vendored files, `go.mod`/`go.work`, toolchain pins, CI, containers, lint, deps.          | Inventory mapped to the six hop leaves.                                   |
| 3    | Read `coverage.md`; confirm every row has class, leaf, verification; add missing source evidence rather than skipping.         | Completed coverage decisions; six dimensions present; no-action evidence. |
| 4    | Check dependency/framework readiness for Go 1.26.12; stop if any requires Go 1.27.                                             | Readiness record; blocker reported if present; no hop skipping.           |
| 5    | Apply required then recommended changes; review `go fix`/modernizer diffs; keep optional separate; set `go mod edit -go=1.26`. | Reviewed diff; `go.mod` says `go 1.26`; CI/containers/docs aligned.       |
| 6    | Verify with `GOTOOLCHAIN=go1.26.12`: gofmt, vet, build, test, race/integration, cross-builds, behaviour goldens.               | Fresh commands/results; `After` examples compile and are gofmt-clean.     |
| 7    | Sweep removed tools/APIs/GODEBUGs, stale toolchain pins, shims; complete exit gate and checkpoint.                             | Exit checklist complete; checkpoint recorded; rollback point named.       |

## Checklist

- [ ] Source `go` line is `1.25`; destination verified as `go1.26.12` (or newer stable 1.26 patch); no pre-release and
      no combined 1.25 → 1.27 plan.
- [ ] Baseline and inventory recorded; dependency/framework readiness completed; a Go 1.27-only dependency stops the
      hop.
- [ ] Every `coverage.md` row is completed or justified: `required` landed, `recommended` landed or deferred with
      rationale, `optional` decisions recorded, `no-action` rows cite evidence; all six dimensions reviewed.
- [ ] Required/recommended edits applied in dependency order; `go fix`/modernizer output previewed and reviewed; no
      version shim, dual implementation, or `go`-line downgrade.
- [ ] `go.mod` says `go 1.26` (`go mod edit -go=1.26`; do not rely on `go mod init` output); toolchain pins, CI,
      containers, generated docs, and repository docs align with Go 1.26.12.
- [ ] `GOTOOLCHAIN=go1.26.12` verification passed with recorded output: `go version`, `gofmt -l .`, `go vet ./...`,
      `go build ./...`, `go test ./...`, race/integration where applicable, affected `GOOS`/`GOARCH` cross-builds.
- [ ] Deprecation/removal sweep completed: removed `cmd/doc`/`go tool doc`, `windows/arm`, `.gosymtab`, historical
      fixers, ignored WAsm `signext`/`satconv`, and GODEBUGs slated for 1.27 removal are absent or recorded; no stale
      toolchain pins or build-tag shims.
- [ ] Checkpoint records destination patch/toolchain, changed files, exact commands/results, coverage decisions,
      remaining risks, and rollback boundary; only then re-enter `SKILL.md` for a 1.26 → 1.27 version check.

## Related references

- Read `coverage.md` for the full action ledger and evidence labels.
- Read `index.md` for the hop boundary and leaf routing.

## Sources

- [Go 1.26 release notes](https://go.dev/doc/go1.26)
- [Go release history](https://go.dev/doc/devel/release)
- [GODEBUG history](https://go.dev/doc/godebug)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
