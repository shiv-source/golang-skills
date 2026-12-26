# Modules and Tooling

## Read this when

Creating a module, choosing a layout, changing dependencies, generating code or analyzing Go source, configuring lint,
building release artifacts, or modernizing a tree.

**Version:** Go 1.27.x only. `go get -tool`/`go tool`, `go mod tidy -diff`, and the rewritten `go fix` are available.

## Hard rules

- The `go` line is `1.27.x`; a `toolchain` line may be newer but grants no newer language features. Use Go 1.27.5+
  (current 1.27 patch) for PQC/checksum/FIPS fixes; keep `go.mod` on a patch-free `go 1.27` line (`go mod init` writes
  the running patch; run `go mod edit -go=1.27`).
- Place packages by audience: `cmd/` for binaries, `internal/` for private code, `pkg/` only for genuinely reusable
  packages; no `pkg/util` or `internal/common`.
- Use `//go:build` constraints, never the old `// +build` form.
- `go get` then `go mod tidy`; read the `go.mod` and `go.sum` diff, including every new indirect dependency.
- Keep the tree `gofmt`-clean and `go vet`-clean; never hand-edit a generated file.
- Lint with pinned golangci-lint v2 (`version: "2"`); fix findings or use narrow justified exclusions (`lint.md`).
- Run `go fix` on a clean branch, review the diff, and keep only changes that pass tests.

## Route this topic

| Task or need                                                                        | Read                                                                       |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Versions, layout, `go fix`, vet, formatting, docs, dependencies, workspaces         | [modules-and-dependencies.md](modules-and-dependencies.md)                 |
| `go generate`, tool pinning, generated headers, deterministic generators            | [code-generation.md](code-generation.md)                                   |
| CI gates, reproducible builds, coverage merging, version stamping                   | [ci-and-reproducible-builds.md](ci-and-reproducible-builds.md)             |
| Cross-compilation, cgo, WASM, containers, static/non-root images                    | [containers-and-cross-compilation.md](containers-and-cross-compilation.md) |
| golangci-lint v2 config, linters, exclusions, CI, and finding triage                | [lint.md](lint.md)                                                         |
| `go/ast`, `go/parser`, `go/types`, `go/format`, `go/doc`, doc-comment format, gopls | [go-source-tools.md](go-source-tools.md)                                   |

Load the hub plus one leaf; add a second only for a release/pipeline review.

## Related references

- Read `../modern-go/modern-go.md` for the modernization router and `go fix` changes.
- Read `../ecosystem-packages/ecosystem-packages.md` for dependency selection and defaults.

## Sources

- [Go modules reference](https://go.dev/ref/mod)
- [Organizing a Go module](https://go.dev/doc/modules/layout)
- [Go toolchains](https://go.dev/doc/toolchain)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
