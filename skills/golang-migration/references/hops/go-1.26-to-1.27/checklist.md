# Checklist: Go 1.26 to 1.27

## Read this when

Executing or reviewing the Go 1.26 → 1.27 hop; use with `index.md`, `coverage.md`, and the shared `workflow.md`. This is
the executable order and exit gate for destination `go1.27.5`; it does not authorize combining hops.

**Version:** Hop `go-1.26-to-1.27`; source Go 1.26.x → destination Go **1.27.5** (released 2026-12-08; verified
2026-12-26). Re-verify the latest stable 1.27 patch before executing. Standalone.

## Hard rules

- Confirm the source `go` line is `1.26` and the destination is `go1.27.5` (or verified newer 1.27 patch); stop if the
  project is on 1.25 or earlier, or if the request combines 1.25 → 1.27.
- Follow the steps in order; record exact commands and observed output. A dependency requiring Go 1.28 blocks the hop.
- Every coverage row must be done or justified no-action with evidence before the exit gate; optional adoption is not a
  blocker.

## Step sequence

| Step | Action for this hop                                                                                                            | Required output / gate                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| 1    | Record source toolchain and baseline build/tests/goldens with `GOTOOLCHAIN=go1.26.12` (or delivered 1.26 toolchain).           | Baseline record with commands/results and known failures.                 |
| 2    | Inventory code, build tags, generated/vendored files, `go.mod`/`go.work`, toolchain pins, CI, containers, lint, deps.          | Inventory mapped to the six hop leaves.                                   |
| 3    | Read `coverage.md`; confirm every row has class, leaf, verification; add missing source evidence rather than skipping.         | Completed coverage decisions; six dimensions present; no-action evidence. |
| 4    | Check dependency/framework readiness for Go 1.27.5; stop if any requires Go 1.28.                                              | Readiness record; blocker reported if present; no hop skipping.           |
| 5    | Apply required then recommended changes; review `go fix`/modernizer diffs; keep optional separate; set `go mod edit -go=1.27`. | Reviewed diff; `go.mod` says `go 1.27`; CI/containers/docs aligned.       |
| 6    | Verify with `GOTOOLCHAIN=go1.27.5`: gofmt, vet, build, test, race/integration, cross-builds, behaviour goldens.                | Fresh commands/results; `After` examples compile and are gofmt-clean.     |
| 7    | Sweep removed GODEBUGs/APIs/tools, stale toolchain pins, shims; complete exit gate and checkpoint.                             | Exit checklist complete; checkpoint recorded; rollback point named.       |

## Checklist

- [ ] Source `go` line is `1.26`; destination verified as `go1.27.5` (or newer stable 1.27 patch); no pre-release and no
      combined 1.25 → 1.27 plan.
- [ ] Baseline and inventory recorded; dependency/framework readiness completed; a Go 1.28-only dependency stops the
      hop.
- [ ] Every `coverage.md` row is completed or justified: `required` landed, `recommended` landed or deferred with
      rationale, `optional` decisions recorded, `no-action` rows cite evidence; all six dimensions reviewed.
- [ ] Required/recommended edits applied in dependency order; `go fix`/modernizer output previewed and reviewed; no
      version shim, dual implementation, or `go`-line downgrade.
- [ ] `go.mod` says `go 1.27` (`go mod edit -go=1.27`; do not rely on `go mod init` output); toolchain pins, CI,
      containers, generated docs, and repository docs align with Go 1.27.5.
- [ ] `GOTOOLCHAIN=go1.27.5` verification passed with recorded output: `go version`, `gofmt -l .`, `go vet ./...`,
      `go build ./...`, `go test ./...`, race/integration where applicable, affected `GOOS`/`GOARCH` cross-builds.
- [ ] Deprecation/removal/GODEBUG sweep completed: removed settings (`asynctimerchan`, `gotypesalias`, `tlsunsafeekm`,
      `tlsrsakex`, `tls10server`, `tls3des`, `x509keypairleaf`) absent from env/`go.mod`/`//go:debug`; `Config.Rand`,
      bzr, removed fixers/experiments handled; no stale toolchain pins or build-tag shims.
- [ ] PQC/FIPS patch evidence (Go 1.27.5 checksum/Ed25519+ML-DSA-44, `GOFIPS140`, TLS shares/GODEBUGs) recorded when
      applicable; no earlier-patch claims.
- [ ] Checkpoint records destination patch/toolchain, changed files, exact commands/results, coverage decisions,
      remaining risks, and rollback boundary; only then re-enter `SKILL.md` for any future hop.

## Related references

- Read `coverage.md` for the full action ledger and evidence labels.
- Read `index.md` for the hop boundary and leaf routing.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go release history](https://go.dev/doc/devel/release)
- [GODEBUG history](https://go.dev/doc/godebug)
- [Go 1.27 release blog](https://go.dev/blog/go1.27)
- [Go 256-bit ECC/PQC blog](https://go.dev/blog/go-256ecc-pqc) and [FIPS 140-3](https://go.dev/doc/security/fips140)
