# Toolchain, modules, and build: Go 1.26 to 1.27

## Read this when

Applying or reviewing `go fix`, `go doc`, `go.mod`/tidy, gofmt, VCS, response-file, and build/CI changes for the Go 1.26
→ 1.27 hop. Read with `coverage.md` and the shared workflow.

**Version:** Hop `go-1.26-to-1.27`; source Go 1.26.x → destination Go **1.27.5** (verified 2026-12-26). Standalone.

## Hard rules

- Use destination `GOTOOLCHAIN=go1.27.5`; keep `go.mod` on the patch-free `go 1.27` line. `go mod init` writes the
  running patch (`go 1.27.5` on a local probe), so use `go mod edit -go=1.27` and verify the file.
- Review every `go fix`/modernizer diff and keep only test-passing changes; update/remove scripts that reference removed
  analyzers. Removed GODEBUG names in `go.mod`/`//go:debug` are accepted only at their final default value; old values
  fail, so remove old-value settings rather than adding shims.
- Update `go` line, toolchain pins, CI, containers, and docs together; never downgrade the `go` line, add shims, or
  preserve Go 1.26 compatibility via untracked hacks.

## go fix and tooling changes

- Go 1.27 `go fix` adds analyzers `atomictypes`, `embedlit`, `slicesbackward`, and `unsafefuncs`; removes `fmtappendf`;
  renames `waitgroup` → `waitgroupgo`. Run `go tool fix help`, preview `go fix -diff` on selected packages, review each
  diff, and rerun tests to a fixed point.
- `go doc` gains `go doc package@version` and `-ex`; update developer/CI docs that need versioned or example output.
- `go mod tidy` merges duplicate `require` blocks for `go 1.27+`; inspect the tidy diff rather than hand-merging.
- `gofmt` alignment is architecture-independent; run `gofmt -l .` and commit only formatting produced by the destination
  toolchain. Removed GODEBUG names in `go.mod`/`//go:debug` are accepted only at final default values; old values fail.
- `bzr` VCS support is removed; remove Bazaar-based build/dependency scripts. `@file` response files are supported for
  compile/link/asm/cgo/cover/pack; update scripts that exceed command-line limits and test them.

## Module line and verification

- Confirm `go.mod` says `go 1.27` after `go mod edit -go=1.27`; run `go mod tidy -diff`, `go build ./...`,
  `go vet ./...`, and tests with `GOTOOLCHAIN=go1.27.5`.
- Check CI, container, release, and developer docs for stale `go1.26.x`/`GOTOOLCHAIN` pins; update to Go 1.27.5 (or the
  verified latest stable 1.27 patch) together with the module line.
- Do not add build-tag shims or keep old-value removed GODEBUG settings; report any tool that cannot support Go 1.27.5.

## Checklist

- [ ] `go.mod` says `go 1.27` via `go mod edit -go=1.27`; do not rely on `go mod init` output.
- [ ] `go tool fix help` reviewed; `go fix -diff` changes reviewed/tested; scripts updated for new/removed/renamed
      analyzers.
- [ ] `go doc` new options used/documented where needed; `go mod tidy -diff` clean and duplicate require blocks
      reviewed.
- [ ] `gofmt -l .` clean under go1.27.5; no old-value removed GODEBUG settings remain in `go.mod`/`//go:debug`; `bzr`
      scripts removed; response-file use tested if adopted.
- [ ] Toolchain pins, CI, containers, and docs aligned with Go 1.27.5; no shims, downgrades, or stale 1.26 pins.

## Related references

- Read `language-and-compiler.md` for compiler/linker changes that affect tooling and macOS build flags.
- Read `coverage.md` for the authoritative rows, action classes, and verification methods.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
- [cmd/fix documentation](https://pkg.go.dev/cmd/fix)
- [Go source at go1.27.5](https://github.com/golang/go/tree/go1.27.5)
