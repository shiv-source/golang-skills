# Modern Go 1.27

## Read this when

The code may be old, the 1.27 idiom is unclear, or you are planning an in-project Go modernization, deprecated-API
replacement, or `go fix` pass. For minor-version upgrades, use `golang-migration`.

**Version:** Go 1.27.x only. **Reviewed:** 2026-12-25 against Go 1.27.x docs/source. This skill does not write code for
older Go versions.

## Hard rules

- Read the nearest `go.mod` first; a `go` line below `1.27` gets an upgrade recommendation, never a compatibility branch
  or lowered version. For cross-minor upgrades, route to `golang-migration`: one adjacent minor hop at a time, never a
  direct jump.
- Write only Go 1.27.x language and standard-library APIs; a newer toolchain does not authorize a newer feature. Fix
  `stdversion` failures in code, not by lowering the `go` line.
- Do not mass-rewrite unrelated code during an active feature task. Use a clean branch/worktree and review tooling
  diffs; keep tests passing.
- This is a router: load one topic file for the task. Details owned elsewhere stay in their reference (JSON, security,
  testing, HTTP, lint, modules).

## Route this topic

| Task or need                                                          | Read                                           |
| --------------------------------------------------------------------- | ---------------------------------------------- |
| Go 1.27 language/stdlib/runtime changes and upgrade risks             | [go-1.27.md](go-1.27.md)                       |
| In-project 1.21–1.26 idioms while targeting Go 1.27                   | [versions-1.21-1.26.md](versions-1.21-1.26.md) |
| Deprecated packages/APIs and replacements                             | [deprecated-apis.md](deprecated-apis.md)       |
| `go fix`, `modernize` linter, `stdversion`, `go doc`, `tidy`, tools   | [tooling.md](tooling.md)                       |
| Inline/full-scan workflow, baselines, ignored suggestions, PR staging | [workflow.md](workflow.md)                     |

Load one primary topic; add a second only for a named boundary or review.

## Related references

- Read `../modules-and-tooling/modules-and-tooling.md` for module versions, layout, and tooling.
- Read `../modules-and-tooling/lint.md` for golangci-lint v2 config and the `modernize` linter.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.27 release blog](https://go.dev/blog/go1.27)
- [Go release history](https://go.dev/doc/devel/release)
- [Generic Methods](https://go.dev/blog/generic-methods)
- [A new Go API for JSON](https://go.dev/blog/jsonv2)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
