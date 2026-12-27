# Modules and Dependencies

## Read this when

Setting module versions, choosing layout, running `go fix`/vet/format, reading docs, managing dependencies and
workspaces, or publishing and releasing modules.

**Version:** Go 1.27.x only. `go doc package@version` and `go doc -ex` are available; `go mod tidy` merges duplicate
require blocks for `go 1.27+`.

## Hard rules

- `go` is the language version and minimum toolchain; use `1.27.x`. `toolchain` may be newer but grants no newer
  language features.
- Use Go 1.27.5+ for checksum/PQC/FIPS fixes without pinning a patch in `go.mod`.
- Place packages by audience (`cmd/`, `internal/`, `pkg/` only when reusable); follow an existing deliberate layout.
- Use `//go:build`, never `// +build`; keep `gofmt`/`go vet` clean.
- Run `go fix` on a clean branch, preview with `-diff`, and keep only test-passing changes.

## Versions and layout

```text
module example.com/app

go 1.27
```

- `go` is the language version and minimum toolchain. Set it to `1.27.x` deliberately; in Go 1.27.x, `go mod init`
  writes the running toolchain's exact version (for example `go 1.27.5`), so follow it with `go mod edit -go=1.27` to
  get the patch-free `go 1.27` policy line.
- `GOTOOLCHAIN=auto` downloads the needed toolchain; pin `GOTOOLCHAIN=local` in CI when downloads are forbidden.
- In a workspace, each module keeps its own `go` line; `go.work` does not raise a module's floor.
- `cmd/<name>/` is a thin `main` and wiring; `internal/<area>/` is private; `pkg/<area>/` is only for code reused
  outside the module. Do not create `pkg/` when nothing is reusable.
- One responsibility per package; no `pkg/util` or `internal/common`. Keep `main` to parsing flags, building
  dependencies, calling `run`, and translating the exit code.

## `go fix`, vet, and format

```bash
go fix -diff ./...
go tool fix help
go fix -any ./...            # only the interface{}->any modernizer
GOOS=linux GOARCH=amd64 go fix ./...
go vet ./...
```

- Go 1.27 includes `atomictypes`, `embedlit`, `slicesbackward`, and `unsafefuncs`; the `waitgroup` analyzer is now
  `waitgroupgo`.
- Go 1.26 added the rewritten `go fix`, `//go:fix inline`, and `newexpr`, `forvar`, `mapsloop`, `minmax`, `rangeint`,
  `stringscut`.
- `go fix` skips fixes that would edit generated files; fix the generator instead. Run until a fixed point and review
  semantic conflicts.
- `go test` runs `stdversion` vet by default in Go 1.27. Vet also covers `printf` (including `%w` pointer checks),
  `waitgroup`, `hostport`, and loop-variable mistakes.
- Run `gofmt` before every commit. Go 1.27 fixed column-alignment decisions across architectures; review formatting-only
  diffs separately. Keep imports grouped and sorted; `goimports` is optional.

## Compiler response files

- Go 1.27 compiler tools (`compile`, `link`, `asm`, `cgo`, `cover`, `pack`) accept `@file` response files with
  GCC-compatible quoting, escapes, and backslash-newline continuation. Use them for long generated tool invocations;
  keep the file deterministic and use the documented GCC quoting rules, not shell quoting.

## Docs and dependencies

```bash
go doc example.com/app/internal/order
go doc example.com/pkg@v1.2.3   # Go 1.27
go doc -ex example.com/pkg      # executable examples
go list ./... | xargs -n1 go doc
```

- `ExampleX` examples are runnable tests; use them for public APIs.
- `go get example.com/pkg@latest` then `go mod tidy`. Read `go.mod`/`go.sum` diffs; a new indirect dependency is still a
  dependency.
- Run `govulncheck ./...`, semantic import versioning for v2+, and keep `GOPRIVATE`/`GONOSUMDB` scoped; never disable
  the checksum DB globally.
- Do not vendor unless the repository already vendors or the build needs it. `replace` is local/temporary; remove before
  release. `retract` withdraws a bad version.
- `go.work` is for local multi-module development; do not commit it unless the repository already does.

```bash
go work init ./app ./shared
go work use ./tools
go work sync
```

## Publishing and releasing modules

- Publish by pushing a semantic-version tag (for example `v1.2.3`) to the repository; the `go` command and module
  proxies resolve that tag. Never move or delete a published tag; release a corrected version instead.
- Follow semantic versioning: backward-compatible fixes are patches, additive changes are minors, and breaking changes
  require a new major version with a `/vN` module path for v2+. Prerelease tags such as `v1.2.0-rc.1` sort before the
  final release.
- Before tagging, run the verify commands below (`go mod tidy -diff`, tests, `go vet ./...`). After pushing, verify the
  new version resolves from a clean module cache and that the tagged commit builds and passes tests.
- Withdraw a bad release with a `retract` directive in `go.mod` (or `go mod edit -retract=...`), add a rationale
  comment, and publish a new version; retraction does not delete the tag, so existing pins still build.
- Tag from the reviewed, tested commit; keep release notes and the changelog consistent with that commit.

## Verify

```bash
test -z "$(gofmt -l .)"
go vet ./...
go build ./...
go test ./...
go mod tidy -diff
```

## Related references

- Read `code-generation.md` for generated files and tool pinning.
- Read `../ecosystem-packages/ecosystem-packages.md` for dependency selection policy.

## Sources

- [Go modules reference](https://go.dev/ref/mod)
- [Organizing a Go module](https://go.dev/doc/modules/layout)
- [Publishing a module](https://go.dev/doc/modules/publishing)
- [Module release workflow](https://go.dev/doc/modules/release-workflow)
- [Module version numbers](https://go.dev/doc/modules/version-numbers)
- [Go toolchains](https://go.dev/doc/toolchain)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
