# Hop: Go 1.25 to 1.26

## Read this when

You are on a Go 1.25.x module and the single next adjacent step is Go 1.26.x (destination `go1.26.12`). Do not start
this hop from Go 1.24 or earlier, and do not combine it with the Go 1.26 → 1.27 hop. Load this index with the shared
`workflow.md`.

**Version:** Hop `go-1.25-to-1.26`; source Go 1.25.x → destination Go **1.26.12** (released 2026-12-08; retrieved
2026-12-26). Re-verify the latest stable 1.26 patch before executing; exclude pre-releases. Standalone.

## Hard rules

- Source `go` line must be `1.25`; destination is `go1.26.12` or the latest stable 1.26 patch verified at execution.
- Follow the shared seven-step sequence: baseline → inventory → coverage ledger → dependency/framework readiness → apply
  and update toolchain/CI/containers/docs → verify/deprecation sweep → exit gate and checkpoint. Never skip a hop or
  combine it with `go-1.26-to-1.27`.
- A dependency or framework requiring Go 1.27 blocks this hop; record it and stop rather than skipping or combining.
- Route every source item through `coverage.md`; keep `optional` adoption non-blocking and cite evidence for every
  `no-action` row. Package-specific migration steps (Echo/Cobra/JOSE/etc.) belong to the owning package skill and are
  not copied here.

## Route this hop

Start with the coverage ledger and checklist, then load only the leaves needed for the repository inventory.

| Need / precondition                                                                                      | Read                            |
| -------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Source-item ledger, action classes, owning leaves, and verification methods for Go 1.26                  | `coverage.md`                   |
| Executable order, exit gate, and checkpoint template for this hop                                        | `checklist.md`                  |
| Language/compiler changes: `new` expression, generic self-reference, slice backing stores, linker layout | `language-and-compiler.md`      |
| Runtime/platform changes: Green Tea GC, cgo/heap randomization, goroutineleak profile, ports             | `runtime-and-platform.md`       |
| Standard-library APIs and behaviour: crypto, errors, slog, net/http, net/url, ReverseProxy               | `standard-library.md`           |
| Toolchain/modules/build: `go fix`, `cmd/doc` removal, `go mod init` and `go` line, CI/toolchain pins     | `toolchain-and-modules.md`      |
| Security/compatibility/GODEBUG: patch releases, GODEBUG changes, FIPS/PQC 1.26.12 details                | `security-and-compatibility.md` |
| Deprecations/removals: removed tools/platforms/symbols and GODEBUGs removed in 1.27                      | `deprecations-and-removals.md`  |

## Related references

- Read `coverage.md` for the authoritative action ledger and no-action evidence for this hop.
- Read `checklist.md` for the executable order, exit gate, and checkpoint record.

## Sources

- [Go 1.26 release notes](https://go.dev/doc/go1.26)
- [Go release history](https://go.dev/doc/devel/release)
- [GODEBUG history](https://go.dev/doc/godebug)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
- [Go 256-bit ECC/PQC blog](https://go.dev/blog/go-256ecc-pqc) and [FIPS 140-3](https://go.dev/doc/security/fips140)
