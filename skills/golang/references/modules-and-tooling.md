# Modules and Tooling

## Read this when

Creating a module, choosing a layout, changing dependencies, or modernizing a
tree.

**Version:** Go 1.27.x only. Latest 1.27 patch researched: go1.27.5
(2026-12-08).

## Hard rules

- The `go` line is `1.27.x`; a `toolchain` line may be newer but grants no newer
  language features. Use the latest 1.27 patch (1.27.5 today) for security/PQC
  fixes.
- Place packages by audience: `cmd/` for binaries, `internal/` for private code,
  `pkg/` only for genuinely reusable packages; no `pkg/util` or
  `internal/common`.
- Use `//go:build` constraints, never the old `// +build` form.
- `go get` then `go mod tidy`; read the `go.mod` and `go.sum` diff, including
  every new indirect dependency.
- Keep the tree `gofmt`-clean and `go vet`-clean; never hand-edit a generated
  file.
- Run `go fix` on a clean branch, review the diff, and keep only changes that
  pass tests.

## Versions

`go.mod` has two version lines:

```go
module example.com/app

go 1.27.0
toolchain go1.27.5
```

- `go` is the language version and minimum toolchain. It must be `1.27.x` for
  this skill.
- `toolchain` suggests a specific toolchain. It may be newer than the `go` line;
  it does not grant newer language features.
- `GOTOOLCHAIN=auto` (default) downloads a needed toolchain. Pin
  `GOTOOLCHAIN=local` in CI when downloads are not allowed.
- `go mod init` writes the running toolchain's version. Inspect it and set the
  `go` line to `1.27.x` deliberately.
- In a workspace, each module keeps its own `go` line. `go.work` does not raise
  a module's floor.
- Go 1.27.5 verifies Ed25519 and ML-DSA-44 checksum-database signatures; update
  local/CI toolchains that resolve new modules.

## Layout

Place packages by audience:

```text
repo/
  cmd/
    api/
      main.go
  internal/
    order/
    postgres/
  pkg/
    client/
  go.mod
  go.sum
```

- `cmd/<name>/` — a `main` package and wiring. Keep it thin.
- `internal/<area>/` — private implementation. Other modules cannot import it.
- `pkg/<area>/` — code genuinely intended for reuse outside this module. This
  is a repository convention, not a Go toolchain requirement. Do not put
  application-specific code here, and do not create `pkg/` when nothing is
  reusable.
- The repository root — only for a single-package module.

Rules:

- One responsibility per package.
- No `pkg/util` or `internal/common`. Name the package for the domain concept.
- Keep `main` to: parse flags, build dependencies, call a `run` function,
  translate the exit code.
- An existing deliberate layout wins; follow it rather than normalizing the
  repository.

## `go fix`

`go fix` applies modernizers from Go's analysis framework. Run it on a clean
branch, preview with `-diff`, and keep only what passes tests:

```bash
go fix -diff ./...
go tool fix help
go fix -any ./...
GOOS=linux GOARCH=amd64 go fix ./...
```

- Go 1.27 includes `atomictypes`, `embedlit`, `slicesbackward`, and
  `unsafefuncs`; the `waitgroup` analyzer is now `waitgroupgo`.
- Go 1.26 added the rewritten `go fix` and modernizers such as `newexpr`,
  `forvar`, `mapsloop`, `minmax`, `rangeint`, and `stringscut`.
- `go fix` skips generated files; fix the generator instead.
- Run more than once until fixes reach a fixed point; semantic conflicts can
  require manual cleanup.
- `go fix` does not replace a version check. It may produce code too new for the
  `go` line; verify with `go build` and `stdversion`.

## Vet

```bash
go vet ./...
```

`go test` runs the `stdversion` vet check by default in Go 1.27. It reports a
standard-library symbol too new for the `go` line. `go vet` also covers
`printf` (including the 1.27 `%w` pointer check), `waitgroup`, `hostport`, and
loop-variable mistakes. `waitgroupgo` is a `go fix` modernizer, not a vet
analyzer.

## Formatting

```bash
gofmt -l .
go fmt ./...
```

- Run `gofmt` before every commit. Do not hand-align.
- Go 1.27 fixed `gofmt` column-alignment decisions across CPU architectures; a
  small number of existing files may change whitespace. Review and separate
  formatting-only diffs.
- `goimports` is optional; keep imports grouped and sorted.
- A formatting-only diff is noise in a review. Separate it from behavior.

## Builds

```bash
go build ./...
go build -trimpath -ldflags="-s -w" ./cmd/api
```

- Use `//go:build linux` (not old `// +build`) for constraints.
- Cross-compile with `GOOS` and `GOARCH`. `CGO_ENABLED=0` gives a static binary
  when cgo is not needed; `-trimpath` removes local paths.
- Do not embed a version string without a source of truth; link it from the
  build or `debug.ReadBuildInfo`.
- Go 1.27 requires macOS 13 Ventura+ on Darwin; linux/ppc64 uses ELFv2 ABI.

## Documentation

```bash
go doc example.com/app/internal/order
go doc example.com/pkg@v1.2.3   # Go 1.27
go doc -ex example.com/pkg      # executable examples
go list ./... | xargs -n1 go doc
```

- Doc comment rules and examples are in `style-and-design.md#comments`.
- Examples (`ExampleX`) are runnable tests; use them for public APIs.
- `go doc` is the fast local view; pkg.go.dev is the published view.
- `go doc ExampleX` prints example source along with comments.

## Dependencies and workspaces

Package selection, reputation, defaults, and latest-compatible-version policy
live in `ecosystem-packages.md`. This section owns module mechanics.

- `go get example.com/pkg@latest` then `go mod tidy`.
- Go 1.27 `go mod tidy` merges duplicate `require` blocks into one direct and
  one indirect block for modules declaring `go 1.27+`.
- Read `go.mod`/`go.sum` diffs; a new indirect dependency is still a dependency.
- Run `govulncheck ./...` when installed.
- Semantic import versioning for v2+: `module example.com/pkg/v2`.
- Do not vendor unless the repository already vendors or the build needs it.
- `replace` is for local/temporary overrides; remove before release. `retract`
  withdraws a bad published version.
- `GOPRIVATE`/`GONOSUMDB` are for private modules; do not disable the checksum
  database globally.
- `go.work` is for local multi-module development:

```bash
go work init ./app ./shared
go work use ./tools
go work sync
```

Do not commit `go.work` unless the repository already does; a workspace does not
change a module's language version.

## CI, supply chain, and generate

```bash
go mod verify
go mod tidy
git diff --exit-code go.mod go.sum
go vet ./...
go build ./...
go test -race -count=1 -shuffle=on ./...
govulncheck ./...
```

- Pin GitHub Actions and tool versions; do not run an unpinned `latest`.
- Run `go mod why` and `go mod graph` when a transitive dependency surprises.
- Record why a dependency exists; check license before adopting it.
- Keep the Go patch release current; security fixes are usually patch upgrades.
- Use `go generate` sparingly and pin tool versions. Generated files carry
  `// Code generated ... DO NOT EDIT.`; change the generator and regenerate.

## Bad to good

```go
// Bad: legacy build tag and a hand-edited generated file.
// +build linux
package sample
```

```go
// Good: modern build constraint; regenerate instead of editing generated code.
//go:build linux
package sample
```

## Verify

```bash
gofmt -l .
go vet ./...
go build ./...
go test ./...
go mod tidy
git diff --exit-code go.mod go.sum
```

## Related references

- Read `modern-go.md` for Go 1.27 feature/version changes and `go fix` context.
- Read `ecosystem-packages.md` for dependency selection and package defaults.

## Sources

- [Go modules reference](https://go.dev/ref/mod)
- [Organizing a Go module](https://go.dev/doc/modules/layout)
- [Go toolchains](https://go.dev/doc/toolchain)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go release history](https://go.dev/doc/devel/release)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
- [Go, 256-bit ECC, and Post-Quantum Cryptography](https://go.dev/blog/go-256ecc-pqc)
