# Security and compatibility: Go 1.25 to 1.26

## Read this when

Reviewing security-fix coverage, GODEBUG changes, and FIPS/PQC compatibility for the Go 1.25 → 1.26 hop. Read with
`coverage.md` and the shared workflow.

**Version:** Hop `go-1.25-to-1.26`; source Go 1.25.x → destination Go **1.26.12** (released 2026-12-08; verified
2026-12-26). Re-verify the latest stable 1.26 patch before executing. Standalone.

## Hard rules

- Target the latest stable 1.26 patch (`go1.26.12` at retrieval), not an earlier patch; patch releases include security
  fixes and bug fixes. Do not claim 1.26.12 fixes/FIPS/PQC behavior for earlier 1.26 patches.
- Inventory every `GODEBUG` setting in environment, `go.mod`, and `//go:debug`; removed settings cause errors in
  `go.mod`/`//go:debug`. Record defaults and test affected HTTP/URL/TLS paths.
- FIPS/PQC work is part of this hop only when the project claims FIPS or PQC behavior; record exact module/feature
  evidence rather than assuming defaults.

## Patch-level security fixes

Go 1.26.1–1.26.12 include security fixes in `crypto/x509`, `net/url`, `os`, `net`, `crypto/tls`, `html/template`,
`net/http`, `net/http/httputil`, `net/mail`, `net/textproto`, `archive/tar`, `syscall`, `encoding/asn1`, `encoding/xml`,
`mime`, `mime/multipart`, the `go` command, `pack`, cgo, the compiler, and the linker, plus bug fixes. Review the
release history for your exposed surface, upgrade to the latest stable 1.26 patch, run the repository's vulnerability
scan if it has one (`govulncheck`), and record the patch and results. Do not claim an earlier 1.26 patch includes later
fixes.

## GODEBUG changes in Go 1.26

- **Added/changed:** `urlstrictcolons` (default 1), `tlssecpmlkem`, `tracebacklabels` (opt-in), and `cryptocustomrand`
  (default 0).
- **Backports:** `httpcookiemaxnum` (default 3000), `urlmaxqueryparams` (default 10000), `htmlmetacontenturlescape`
  (1.26.1), `fips140ems` (1.26.6), `httpservecontentmaxranges` (1.26.9), and 1.26.12 `tlskex`/`tlsauth` plus
  `tlsdemote256ecc` (TLS 1.3 group preference). `tlsauth=pq` is unsupported in Go 1.26 and panics at startup.
- **Errors:** removed settings are an error in `go.mod` and `//go:debug`; audit those files and environment when
  upgrading, and remove settings that will not be supported. Verify URL colon rejection and HTTP/TLS behavior with
  tests; record every setting you keep and why.

## FIPS and PQC at Go 1.26.12

Go 1.26.12 ships FIPS module **v1.26.0** (CMVP #5581), Ed25519 + ML-DSA-44 checksum DB signatures, TLS 1.3
key-share/group preference backport (`tlsdemote256ecc=0`), and `tlskex`/`tlsauth` GODEBUGs; `tlsauth=pq` is unsupported
in Go 1.26 and panics at startup. Earlier 1.26 patches have an earlier module iteration. If FIPS or PQC claims apply,
pin the destination patch to Go 1.26.12 (or verified newer 1.26), verify `GOFIPS140=v1.26.0`/active module and checksum
behavior in CI and runtime, and record the evidence. Do not claim the 1.26.12 module/checksum behavior for earlier
patches.

## Checklist

- [ ] Destination is latest stable Go 1.26 patch (`go1.26.12` at retrieval); security-fix exposure reviewed; scan run if
      available; results recorded.
- [ ] Every `GODEBUG` setting in env/`go.mod`/`//go:debug` inventoried; changed defaults/backports tested;
      removed-setting errors addressed.
- [ ] FIPS/PQC applicability decided; if applicable, Go 1.26.12 module v1.26.0/checksum/GODEBUG evidence recorded and
      earlier-patch claims avoided.
- [ ] No stale toolchain/container image or version claim remains; results recorded in the checkpoint.

## Related references

- Read `deprecations-and-removals.md` for GODEBUGs scheduled for removal in Go 1.27 and removed platform/tool items.
- Read `coverage.md` for the authoritative rows, classes, and verification methods.

## Sources

- [Go 1.26 release notes](https://go.dev/doc/go1.26)
- [Go release history](https://go.dev/doc/devel/release)
- [GODEBUG history](https://go.dev/doc/godebug)
- [Go 256-bit ECC/PQC blog](https://go.dev/blog/go-256ecc-pqc)
- [FIPS 140-3](https://go.dev/doc/security/fips140)
