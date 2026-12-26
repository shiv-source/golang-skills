# Security and compatibility: Go 1.26 to 1.27

## Read this when

Reviewing patch-level security fixes, PQC/FIPS behavior, and GODEBUG removals/defaults for the Go 1.26 → 1.27 hop. Read
with `coverage.md` and the shared workflow.

**Version:** Hop `go-1.26-to-1.27`; source Go 1.26.x → destination Go **1.27.5** (released 2026-12-08; verified
2026-12-26). Re-verify the latest stable 1.27 patch before executing. Standalone.

## Hard rules

- Target the latest stable 1.27 patch (`go1.27.5` at retrieval); patch releases include security fixes. Do not claim
  1.27.5 PQC/FIPS/checksum behavior for earlier 1.27 patches.
- Removed GODEBUGs fail when set to old values (environment or `go.mod`/`//go:debug`); remove them rather than hiding
  failures. Remaining/defaulted settings must be audited and tested.
- PQC/FIPS work applies when the project claims or relies on it; record exact module, checksum, TLS share, and GODEBUG
  evidence.

## Patch-level security fixes

Go 1.27.1–1.27.5 include security fixes in `crypto/tls`, `crypto/x509`, `html/template`, `net/http`, `net/textproto`,
`os`, `encoding/json`, `encoding/json/v2`, `mime`, `mime/multipart`, the `go` command, cgo, the compiler, and the
linker. Review the release history for exposed packages, upgrade to the latest stable 1.27 patch, run the repository's
vulnerability scan if it has one (`govulncheck`), and record the results; do not claim earlier 1.27 patches include
later fixes.

## PQC and FIPS at Go 1.27.5

From Go 1.27.5: the checksum DB verifies Ed25519 + ML-DSA-44; TLS 1.3 clients send `X25519MLKEM768` + P-384 shares and
prefer P-384/P-521; `GODEBUG=tlskex=pq`/`no256ecc`, `tlsauth=pq`/`no256ecc`, `tlsdemote256ecc=0` are available; the FIPS
module is v1.26.0 (`GOFIPS140=v1.26.0`), while `GOFIPS140=certified` is still v1.0.0 until Go 1.28. Earlier 1.27 patches
lack these. If applicable, pin Go 1.27.5 (or verified newer 1.27), test TLS/PQC interop, verify `GOFIPS140` active
module and checksum behavior in CI/runtime, and record evidence; never backdate these claims.

## GODEBUG changes in Go 1.27

- **Removed:** `asynctimerchan`, `gotypesalias`, `tlsunsafeekm`, `tlsrsakex`, `tls10server`, `tls3des`,
  `x509keypairleaf` (planned removal of further settings in 1.31 is noted in GODEBUG history).
- **Added/changed defaults:** `tracebacklabels` default 1, `x509sslcertoverrideplatform` default 1.
- **Behavior:** a removed setting set to an old value is fatal in the `GODEBUG` environment and a build error in
  `go.mod` or `//go:debug`; new/default values are accepted (verified with `GOTOOLCHAIN=go1.27.5` probes on 2026-12-26;
  evidence inventory says env-ignored/error in config). Audit environment, `go.mod`, and `//go:debug`, remove removed
  settings, test traceback-label and certificate-environment behavior, and record the results.

## Checklist

- [ ] Destination is latest stable Go 1.27 patch (`go1.27.5` at retrieval); security-fix exposure reviewed; scan run if
      available; results recorded.
- [ ] FIPS/PQC applicability decided; with Go 1.27.5, checksum/Ed25519+ML-DSA-44, TLS shares/GODEBUGs, `GOFIPS140`
      module evidence recorded; earlier-patch claims avoided.
- [ ] All removed GODEBUGs audited in env/`go.mod`/`//go:debug`; no old-value settings remain; new defaults tested and
      recorded.
- [ ] No stale toolchain/container image or version claim remains; results recorded in the checkpoint.

## Related references

- Read `runtime-and-platform.md` for `asynctimerchan`, Darwin/ppc64, and traceback/profile runtime details.
- Read `coverage.md` for the authoritative rows, action classes, and verification methods.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go release history](https://go.dev/doc/devel/release)
- [GODEBUG history](https://go.dev/doc/godebug)
- [Go 256-bit ECC/PQC blog](https://go.dev/blog/go-256ecc-pqc)
- [FIPS 140-3](https://go.dev/doc/security/fips140)
