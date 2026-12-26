# Code Generation

## Read this when

Using `go generate`, pinning code generators, checking generated files in CI, or deciding whether a generator or
hand-written code is appropriate.

**Version:** Go 1.27.x. `go get -tool`/`go tool` pin tool dependencies in `go.mod`/`go.sum`; `go generate` directives
run only when explicitly invoked.

## Hard rules

- Generation is a build step, not magic: commit the generator configuration and the command that reproduces the output.
  Do not hand-edit generated files.
- Generated files carry `// Code generated <tool> <version>. DO NOT EDIT.` so tools and reviewers recognize them.
- Pin generator versions with `go.mod` tool dependencies (`go get -tool`) or an explicit version argument; never run an
  unpinned `latest` in CI.
- Prefer deterministic output (stable ordering, timestamps excluded or injected). A generated-file diff in CI must be
  empty.
- Keep generated code at a clear boundary; do not let it become the hand-written domain layer. Add generation only when
  the source of truth is machine-readable.
- Package-specific generator APIs and templates belong in the package's `skills/golang-<package>/` skill, not in core
  `golang`.
- When a generator parses, type-checks, or formats Go source, use stdlib `go/ast`, `go/parser`, `go/types`, and
  `go/format`; the rules live in `go-source-tools.md`.

## Workflow

```bash
go generate ./...
test -z "$(gofmt -l .)"
go vet ./...
go test ./...
```

- Put `//go:generate` directives next to the source they generate from, not in an unrelated package. A directive runs in
  the package directory and receives no automatic module/tool context; use explicit flags and paths.
- On Go 1.24+, add a tool with `go get -tool example.com/cmd/gen@v1.2.3` and run it with `go tool gen`; this records the
  tool in `go.mod` and checksums in `go.sum`.
- Generate into a temporary directory and compare with the checked-in file in CI when the generator writes many files or
  has partial-failure behavior.
- Run generation twice in development to detect non-determinism; review the generated diff for accidental changes to
  unrelated packages.

## Generated-file policy

- Exclude generated files from manual lint fixes only through an explicit generated-file header/configuration; fix the
  generator instead.
- Keep generated test fixtures and golden files in `testdata/` or an ignored directory according to the repository
  convention; do not commit generated artifacts unless consumers need them.
- If a generator rewrites interfaces or wire formats, add compile and contract tests at the generated boundary, not just
  golden-file comparisons.
- Mock generators are optional: prefer a small hand-written fake for consumer-owned interfaces
  (`../testing/golden-and-running.md`), and use a generator only when many interfaces make hand maintenance costly.

## Checklist

- [ ] Generator version and `//go:generate` command are pinned and documented.
- [ ] Generated files have the standard header and are never hand-edited.
- [ ] Output is deterministic; CI fails on generated-file drift.
- [ ] Generation is scoped to a source-of-truth boundary and tested.
- [ ] Package-specific generator details are routed to a package skill.

## Related references

- Read `modules-and-dependencies.md` for module versions and tool dependencies.
- Read `../testing/golden-and-running.md` for fakes vs generated mocks.

## Sources

- [`go generate`](https://pkg.go.dev/cmd/go#hdr-Generate_Go_files_by_processing_source)
- [`go tool` and tool dependencies](https://go.dev/doc/modules/managing-dependencies#tools)
- [Go 1.24 release notes: tool dependencies](https://go.dev/doc/go1.24)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
