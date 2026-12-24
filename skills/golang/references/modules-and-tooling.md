# Modules and Tooling

## Read this when

Creating a module, choosing a layout, changing dependencies, or modernizing a
tree.

**Version:** Go 1.27.x only.

## Hard rules

- The `go` line is `1.27.x`; a `toolchain` line may be newer but grants no newer
  language features.
- Place packages by audience: `cmd/` for binaries, `internal/` for private code,
  `pkg/` only for genuinely reusable packages; no `pkg/util` or
  `internal/common`.
- Use `//go:build` constraints, never the old `// +build` form.
- `go get` then `go mod tidy`; read the `go.mod` and `go.sum` diff, including
  every new indirect dependency.
- Keep the tree `gofmt`-clean and `go vet`-clean; never hand-edit a generated
  file.

## Versions

`go.mod` has two version lines:

```go
module example.com/app

go 1.27.0
toolchain go1.27.3
```

- `go` is the language version and the minimum toolchain. It must be `1.27.x`
  for this skill.
- `toolchain` suggests a specific toolchain. It may be newer than the `go`
  line; it does not grant newer language features.
- `GOTOOLCHAIN=auto` (the default) downloads a needed toolchain. Pin
  `GOTOOLCHAIN=local` in CI when downloads are not allowed.
- `go mod init` writes the running toolchain's version. Inspect it and set the
  `go` line to `1.27.x` deliberately.
- In a workspace, each module keeps its own `go` line. `go.work` does not raise
  a module's floor.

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

`go fix ./...` applies modernizers. Run it on a branch, read the diff, and keep
it only when the tests pass.

- Go 1.27 includes `atomictypes`, `embedlit`, `slicesbackward`, and
  `unsafefuncs`; the `waitgroup` analyzer is now `waitgroupgo`.
- `go fix` does not replace a version check. It may produce a change that is
  newer than the `go` line.
- Do not run `go fix` on generated code.

## Vet

```bash
go vet ./...
```

`go test` runs the `stdversion` vet check by default in Go 1.27. It reports a
standard-library symbol that is too new for the `go` line. `go vet` also covers
`printf`, `waitgroup`, `hostport`, and loop-variable mistakes. `waitgroupgo` is
a `go fix` modernizer, not a vet analyzer.

## Formatting

```bash
gofmt -l .
go fmt ./...
```

- Run `gofmt` before every commit. Do not hand-align.
- `goimports` is optional; keep imports grouped and sorted.
- A formatting-only diff is noise in a review. Separate it from behavior.

## Builds

```bash
go build ./...
go build -trimpath -ldflags="-s -w" ./cmd/api
```

- Use `//go:build linux` (not the old `// +build`) for build constraints.
- Cross-compile with `GOOS` and `GOARCH`.
- `CGO_ENABLED=0` gives a static binary when cgo is not needed.
- `-trimpath` removes local paths from the binary.
- Do not embed a version string without a source of truth; link it from the
  build or `debug.ReadBuildInfo`.

## Documentation

```bash
go doc example.com/app/internal/order
go doc example.com/pkg@v1.2.3   # Go 1.27
go list ./... | xargs -n1 go doc
```

- Doc comment rules and examples are in `style-and-design.md#comments`.
- Examples (`ExampleX`) are runnable tests; use them for public APIs.
- `go doc` is the fast local view; pkg.go.dev is the published view.

## Dependencies

Package selection, reputation, defaults, and the latest-compatible version rule
live in `ecosystem-packages.md`. This section owns the module mechanics.

- `go get example.com/pkg@latest` then `go mod tidy`.
- Go 1.27 `go mod tidy` merges duplicate `require` blocks into one direct and
  one indirect block.
- Read the diff of `go.mod` and `go.sum`; a new indirect dependency is still a
  dependency.
- Run `govulncheck ./...` when it is installed.
- Use semantic import versioning for a v2+ module: `module example.com/pkg/v2`.
- Do not vendor unless the repository already vendors or the build needs it.
- Use `replace` for a local or temporary override, and remove it before release.
  Use `retract` to withdraw a bad published version.
- `GOPRIVATE` and `GONOSUMDB` are for private modules; do not disable the
  checksum database globally.

## CI and supply chain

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
- Run `go mod why` and `go mod graph` when a transitive dependency surprises you.
- Record why a dependency exists. A license that is incompatible with the
  product is a blocker; check it before adopting the package.
- Keep the Go patch release current; a security fix is usually a patch upgrade.
- Do not commit a `go.work` file unless the repository already does.

## Workspaces

`go.work` is for local multi-module development.

```bash
go work init ./app ./shared
go work use ./tools
go work sync
```

- Do not commit `go.work` unless the repository already does.
- A workspace does not change a module's language version.
- `go work sync` writes the workspace's requirements back to the modules.

## Generate

- Use `go generate` sparingly and pin the tool version.
- Generated files carry `// Code generated ... DO NOT EDIT.`
- Never edit a generated file; change the generator and regenerate.
- Keep generated files out of the review diff when the repository's tooling
  already checks them.

## Bad to good

| Bad | Good |
| --- | --- |
| A `go` line held back "for compatibility" | `go 1.27.0`, or an upgrade recommendation, not a compatibility patch |
| `// +build linux` | `//go:build linux` |
| `pkg/util` and `internal/common` | A package named for the domain concept |
| Hand-editing a `// Code generated ... DO NOT EDIT.` file | Change the generator and regenerate |

## Verify

```bash
gofmt -l .
go vet ./...
go build ./...
go test ./...
go mod tidy
git diff --exit-code go.mod go.sum
```

## Sources

- [Go modules reference](https://go.dev/ref/mod)
- [Organizing a Go module](https://go.dev/doc/modules/layout)
- [Go toolchains](https://go.dev/doc/toolchain)
- [`go fix`](https://go.dev/doc/go1.27)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
