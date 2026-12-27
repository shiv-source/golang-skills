# CI and Reproducible Builds

## Read this when

Designing CI gates, failing on formatting/module drift, merging coverage, stamping version metadata, or producing
reproducible release binaries.

**Version:** Go 1.27.x. `go mod tidy -diff` is available; `-trimpath`, `-buildvcs`, and `debug.ReadBuildInfo` are
standard build inputs.

## Hard rules

- A gate must fail non-zero on failure: `gofmt -l` only prints files, so wrap it in `test -z "$(gofmt -l .)"` or a CI
  action that fails on output.
- CI runs the same Go version/toolchain policy as the repository and pins actions/tools; no unpinned `latest` in release
  jobs.
- Check module drift with `go mod tidy -diff` (or tidy then `git diff --exit-code`); never mutate `go.mod`/`go.sum` in a
  verification job.
- Build release artifacts from a clean commit with `-trimpath`; record the commit, Go version, module path, and build
  flags. Do not fabricate version strings outside the build/metadata source of truth.
- Reproducibility means the same source, toolchain, flags, and dependencies produce the same binary; verify by
  rebuilding in a second clean environment and comparing hashes.
- Measure coverage only on meaningful scopes; merge `GOCOVERDIR` binary coverage with `go tool covdata merge` (then
  `textfmt` if needed), or merge `-coverprofile` text files with a text-profile merge tool; a percentage without
  scope/commands is not evidence.

## CI gate order

```bash
test -z "$(gofmt -l .)"
go mod verify
go mod tidy -diff
go vet ./...
go build ./...
go test -race -count=1 -shuffle=on ./...
govulncheck ./...
golangci-lint run ./...
```

- Cheapest deterministic gates first (format, module drift, vet), then tests, then vulnerability/lint jobs. Use a matrix
  only when OS/arch/heap/race differences are meaningful.
- Cache only immutable dependencies/build caches, never test results; key caches by `go.sum` and toolchain version.
- Set `GOTOOLCHAIN=local` in hermetic jobs and install the exact patch explicitly; otherwise auto-download can make CI
  depend on the network.
- Upload test JSON, failure artifacts, coverage, and profiles with retention and secret redaction
  (`../testing/ci-and-reporting.md`).

## Version metadata and release

```bash
go build -trimpath -buildvcs=true \
  -ldflags='-X main.version=1.2.3 -X main.commit=<sha> -X main.date=<rfc3339>' \
  ./cmd/app
```

- Prefer `debug.ReadBuildInfo()` for module/vcs/settings metadata; use ldflags only for values not available there. Do
  not hardcode release versions.
- Build with `CGO_ENABLED=0` unless cgo is required; test the target OS/arch and static linking in the same job. See
  `containers-and-cross-compilation.md`.
- Generate an SBOM (CycloneDX/SPDX) and provenance, include the Go toolchain and module graph, and sign/attest the
  artifact; verify before deployment.
- Keep release steps idempotent and dry-runnable; tag only from a passing commit.

## Checklist

- [ ] Formatting/module gates fail non-zero and use `go mod tidy -diff`.
- [ ] CI pins toolchain/actions, uses a clean tree, and caches only immutable data.
- [ ] Release builds use `-trimpath`, record commit/toolchain/flags, and are reproducible.
- [ ] Coverage is scoped; `GOCOVERDIR` data uses `go tool covdata merge` and `-coverprofile` data uses a text-profile
      merge tool; reported with commands.
- [ ] SBOM/provenance are generated, verified, and attached to the release.

## Related references

- Read `modules-and-dependencies.md` for versions, `go fix`, and workspace rules.
- Read `../security/supply-chain.md` for vulnerability and provenance policy.

## Sources

- [`go build` flags](https://pkg.go.dev/cmd/go#hdr-Compile_packages_and_dependencies)
- [`go mod tidy`](https://pkg.go.dev/cmd/go#hdr-Add_missing_and_remove_unused_modules)
- [`debug.ReadBuildInfo`](https://pkg.go.dev/runtime/debug#ReadBuildInfo)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
