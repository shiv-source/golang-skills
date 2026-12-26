# Security: Supply Chain and Verification

## Read this when

Verifying module checksums, toolchain security patches, vulnerable dependencies, `govulncheck`, dependency review,
fuzzing, or reproducible security checks.

**Version:** Go 1.27.x. Go 1.27.5+ (current 1.27 patch) verifies Ed25519 + ML-DSA-44 checksum signatures, ships FIPS
v1.26.0, and includes TLS PQC defaults; earlier 1.27 patches lack these.

## Hard rules

- Use Go 1.27.5+ (current 1.27 patch) for checksum-database ML-DSA verification, TLS PQC defaults, and FIPS module
  v1.26.0; keep `go.mod` on a patch-free `go 1.27` line (`go mod init` writes the running patch; see
  `../modules-and-tooling/modules-and-dependencies.md`) and update local/CI toolchains.
- Never disable checksum verification or `GOSUMDB` for public modules; `GOPRIVATE`/`GONOSUMDB` are for private modules
  only.
- Update Go and dependencies together when a vulnerability requires it; transitive dependencies are not a waiver. Review
  release notes before upgrades and follow `../ecosystem-packages/ecosystem-packages.md`.
- Run `govulncheck`, `go vet`, `go test -race`, and `stdversion`; fuzz every parser/decoder, keep seeds small, and
  record commands and observed output.

## Checksums and toolchains

Go 1.27.5+ verifies module checksums with both Ed25519 and ML-DSA-44 signatures. Earlier 1.27 patches do not provide
that verification, so security-sensitive builds should stay on Go 1.27.5+ even though the module's `go` line stays
patch-free (`go 1.27`). Check the installed toolchain and module graph before claiming a build is verified:

```bash
go version
go version -m ./bin/app
go env GOSUMDB GOPRIVATE GONOSUMDB
go mod verify
```

- Do not set `GOSUMDB=off` or `GONOSUMDB=*` to work around a checksum failure; investigate the proxy/sum database or
  private-module configuration instead.
- Review `go.mod`/`go.sum` diffs, including new indirect dependencies. Keep private modules under `GOPRIVATE` rather
  than disabling verification globally.
- Verify release binaries with `go version -m`; build provenance and toolchain version are part of the security claim.

## Vulnerability workflow

`govulncheck ./...` reports reachable vulnerabilities; update Go and dependencies, then rerun it. A transitive
dependency is not a waiver.

- Triage reachable call paths first; document accepted risk with an owner and expiry rather than silently ignoring an
  alert.
- Patch the toolchain for standard-library/runtime fixes; update modules for dependency fixes. Keep unrelated upgrades
  out of urgent security patches.
- Use the vulnerability database and release notes as evidence; never rely on a stale local scanner alone.
- Keep CI and local toolchains on Go 1.27.5+ (current 1.27 patch) so checksum, TLS, and FIPS behavior match production.

## Dependency and release review

- `go list -m -u all` shows available updates to review, not apply blindly. Check release notes, maintenance, license,
  major-version/import compatibility, and advisories before upgrading (`../ecosystem-packages/ecosystem-packages.md`).
- Prefer the standard library; adding a dependency for a trivial helper expands the trust and patch surface.
- Pin tool and CI versions; do not run `@latest` in CI. Keep generated files reproducible and review diffs before
  release.
- Generate an SBOM (CycloneDX or SPDX) and build provenance for each release; include the Go toolchain, module graph,
  and binary hash. Verify artifacts with `go version -m`, then sign/attest and check before deployment.
- For parsers and protocol decoders, fuzz the documented invariant and commit minimal reproducers from `testdata/fuzz/`.

## Verification commands

```bash
go vet ./...
go test -race ./...
go test -fuzz=FuzzParser -fuzztime=30s ./pkg
govulncheck ./...
go mod verify
```

`go test` runs `stdversion` by default in Go 1.27; `go build` catches language features newer than the `go` line.
`-race` only observes executed code paths and `go vet` catches statically detectable constructs; neither replaces
targeted tests or fuzzing. Treat any warning, skipped assertion, or unexpected scanner finding as a review item, not
noise.

## Checklist

- [ ] Go 1.27.5+ current 1.27 patch is used and recorded.
- [ ] Checksum verification is on; `GOSUMDB`/`GOPRIVATE` settings are deliberate.
- [ ] `govulncheck` is clean or risks have an owner and expiry.
- [ ] `go.mod`/`go.sum` diff, licenses, and release notes were reviewed.
- [ ] `go vet`, race tests, fuzzing, and `govulncheck` output recorded.
- [ ] Build provenance/toolchain verified with `go version -m`.

## Verify

```bash
govulncheck ./...
go test -race ./...
go mod verify
git diff --check
```

## Related references

- Read `security.md` for the hub to trust-boundaries and crypto/TLS/FIPS guides.
- Read `../modules-and-tooling/modules-and-tooling.md` for module, toolchain, build, and CI mechanics.

## Sources

- [Go vulnerability database and `govulncheck`](https://go.dev/doc/security/vuln/)
- [Go modules reference: authenticating modules](https://go.dev/ref/mod#authenticating)
- [Go security best practices](https://go.dev/doc/security/best-practices)
- [Go, 256-bit ECC, and Post-Quantum Cryptography](https://go.dev/blog/go-256ecc-pqc)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
