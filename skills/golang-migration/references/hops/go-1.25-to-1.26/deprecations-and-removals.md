# Deprecations and removals: Go 1.25 to 1.26

## Read this when

Removing or tracking removed tools, platforms, binary sections, WEBASSEMBLY features, and GODEBUGs for the Go 1.25 →
1.26 hop. Read with `coverage.md` and the shared workflow.

**Version:** Hop `go-1.25-to-1.26`; source Go 1.25.x → destination Go **1.26.12** (verified 2026-12-26). Standalone.

## Hard rules

- Removed items and ignored settings are source-only history: remove/replace or stop relying on them in code, scripts,
  build config, and docs; never add shims or keep unsupported targets to avoid edits.
- Track GODEBUGs that Go 1.27 removes now so the next hop does not fail on configuration; record absence or a blocked
  removal with rationale (the hop does not permit skipping Go 1.27 changes later).
- Deprecated APIs owned by the standard-library leaf (`EncryptPKCS1v15`/`DecryptPKCS1v15`/`DecryptPKCS1v15SessionKey`,
  `crypto/ecdsa` raw `big.Int` fields, `ReverseProxy.Director`) are tracked there; do not duplicate replacement rules
  here.

## Removed or ignored in Go 1.26

| Removed/ignored item                  | Replacement / action                                                                                       | Verification                                 |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `cmd/doc` and `go tool doc`           | Use `go doc`; update scripts, Makefiles, CI, and docs.                                                     | Search/grep; run replacement; record output. |
| Historical `go fix` fixers            | Use the rewritten `go fix` modernizers and review diffs; remove scripts invoking removed fixers.           | `go tool fix help`; `go fix -diff`; tests.   |
| `windows/arm`                         | Remove from build matrices, release configs, and container images.                                         | Cross-build matrix and CI config inspection. |
| `.gosymtab` section                   | Update binary/symbol consumers for the new layout (see `language-and-compiler.md`).                        | Inspect ELF/Mach-O outputs and tooling.      |
| `GOWASM` `signext`/`satconv` settings | Ignored in Go 1.26; rebuild Wasm targets without the ignored settings; verify Wasm tests/host integration. | Wasm build/test; grep configs.               |

## GODEBUGs removed in Go 1.27

Go 1.26 release notes also list GODEBUG settings removed in Go 1.27: `tlsunsafeekm`, `tlsrsakex`, `tls10server`,
`tls3des`, `x509keypairleaf`, `gotypesalias`, and `asynctimerchan`. Audit the environment, `go.mod` `godebug` lines, and
`//go:debug` directives now; remove or stop relying on them to avoid old-value failures in `go.mod`/`//go:debug` at the
1.26 → 1.27 hop (environment settings are ignored). Record the audit result even if no occurrences are found. The Go
1.27 hop owns the destination failure behavior.

## Checklist

- [ ] Removed `cmd/doc`/`go tool doc`, historical fixers, `windows/arm`, `.gosymtab`, and ignored Wasm settings are gone
      from code, scripts, CI, release configs, and docs (or each absence/removal recorded).
- [ ] `tlsunsafeekm`, `tlsrsakex`, `tls10server`, `tls3des`, `x509keypairleaf`, `gotypesalias`, and `asynctimerchan`
      audited across environment, `go.mod`, and `//go:debug`; results recorded for the next hop.
- [ ] Deprecated standard-library APIs tracked in `standard-library.md` are completed/replaced; no replacement rule is
      duplicated here.
- [ ] No shims, dual implementations, or unsupported targets retained to avoid removals.

## Related references

- Read `standard-library.md` for deprecated API replacements (`PKCS#1 v1.5` encryption, ECDSA fields, `ReverseProxy`).
- Read `coverage.md` for the authoritative rows, classes, and verification methods.

## Sources

- [Go 1.26 release notes](https://go.dev/doc/go1.26)
- [Go release history](https://go.dev/doc/devel/release)
- [GODEBUG history](https://go.dev/doc/godebug)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
