# Hop: Go 1.26 to 1.27

## Read this when

You are on a Go 1.26.x module and the single next adjacent step is Go 1.27.x (destination `go1.27.5`). Do not start this
hop from Go 1.25 or earlier, and do not combine it with the Go 1.25 → 1.26 hop. Load this index with the shared
`workflow.md`.

**Version:** Hop `go-1.26-to-1.27`; source Go 1.26.x → destination Go **1.27.5** (released 2026-12-08; retrieved
2026-12-26). Re-verify the latest stable 1.27 patch before executing; exclude pre-releases. Standalone.

## Hard rules

- Source `go` line must be `1.26`; destination is `go1.27.5` or the latest stable 1.27 patch verified at execution.
- Follow the shared seven-step sequence: baseline → inventory → coverage ledger → dependency/framework readiness → apply
  and update toolchain/CI/containers/docs → verify/deprecation sweep → exit gate and checkpoint. Never skip a hop or
  combine it with `go-1.25-to-1.26`.
- A dependency or framework requiring Go 1.28 blocks this hop; record it and stop rather than skipping or combining.
- Route every source item through `coverage.md`; keep `optional` adoption non-blocking and cite evidence for every
  `no-action` row. Package-specific migration steps (Echo/Cobra/JOSE/etc.) belong to the owning package skill and are
  not copied here.

## Route this hop

Start with the coverage ledger and checklist, then load only the leaves needed for the repository inventory.

| Need / precondition                                                                                                   | Read                            |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Source-item ledger, action classes, owning leaves, and verification methods for Go 1.27                               | `coverage.md`                   |
| Executable order, exit gate, and checkpoint template for this hop                                                     | `checklist.md`                  |
| Language/compiler changes: generic methods, promoted struct-literal keys, inference, compiler/linker changes          | `language-and-compiler.md`      |
| Runtime/platform changes: size-specialized allocation, goroutineleak profile, async timer channels, Darwin/ppc64      | `runtime-and-platform.md`       |
| Standard-library APIs/behaviour: JSON v2, ML-DSA, TLS/x509, HTTP 50 ms/256 KiB, httptest, flate, testing changes      | `standard-library.md`           |
| Toolchain/modules/build: `go fix` analyzers, `go doc`, `go mod tidy`, gofmt, removed bzr/GODEBUGs, response files     | `toolchain-and-modules.md`      |
| Security/compatibility/GODEBUG: patch fixes, 1.27.5 PQC/FIPS, removed/defaulted GODEBUGs                              | `security-and-compatibility.md` |
| Deprecations/removals: bzr, GODEBUG removals, `Config.Rand`, go fix/GOEXPERIMENT/v2 option/net.UnixConn/types aliases | `deprecations-and-removals.md`  |

## Related references

- Read `coverage.md` for the authoritative action ledger and no-action evidence for this hop.
- Read `checklist.md` for the executable order, exit gate, and checkpoint record.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go release history](https://go.dev/doc/devel/release)
- [GODEBUG history](https://go.dev/doc/godebug)
- [Go 1.27 release blog](https://go.dev/blog/go1.27)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
- [Go 256-bit ECC/PQC blog](https://go.dev/blog/go-256ecc-pqc) and [FIPS 140-3](https://go.dev/doc/security/fips140)
