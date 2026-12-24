# Modernization Workflow

## Read this when

Planning a modernization pass, deciding whether to suggest changes during an
active feature task, handling ignored suggestions, or staging a broad upgrade
across a codebase.

**Version:** Go 1.27.x only. **Reviewed:** 2026-12-25.

## Hard rules

- **Inline scope:** while a developer is working on an unrelated task, suggest
  only modernizations in the files/feature they are changing. Record other
  opportunities as a note with the expected benefit; do not start a broad sweep.
- **Full-scan scope:** explicit modernization requests or CI may scan the whole
  codebase. Do the scan read-only first, consolidate suggestions, then apply a
  codebase-wide rewrite on a clean branch/worktree so the main tree stays safe
  to review or abandon.
- Read `go.mod`/`go.work` first. A module below `go 1.27` gets an upgrade
  recommendation, not compatibility shims or a lowered `go` line.
- Read `.modernize` at the repo root before suggesting; never re-suggest an
  ignored item unless the developer asks. Add a new line when a suggestion is
  explicitly ignored.
- Verify behavior with tests, `gofmt`, `go vet`, `go test -race`, and
  `stdversion`; keep diffs small and stage broad sweeps as reviewable PRs.
- Before dependency updates, run `go mod tidy` and tests, and review release
  notes/changelog for breaking changes.

## Modes

| Mode | Trigger | Scope and output |
| --- | --- | --- |
| Inline | Developer is actively coding another task | Suggest only changes related to the current file/feature; mention other findings and let them schedule them |
| Full scan | Explicit modernization request or CI | Scan across the repo, consolidate, prioritize, apply in a clean branch/worktree, and review as a unit |

Never bury an unrelated modernization sweep inside someone else's feature
change: it makes the real diff unreviewable.

## `.modernize` ignored-suggestion file

Use a project-root `.modernize` file to remember deliberately skipped
suggestions. One line per item, short description:

```text
# Ignored modernization suggestions
# Format: <date> <category> <description>
2026-01-15 slog-migration Team decided to keep zap for now
2026-02-01 math-rand-v2 Legacy module requires math/rand compatibility
```

- Read it before scanning; do not repeat those suggestions.
- Append only when the developer explicitly ignores an item; do not write it
  for ordinary pending work.

## Migration priority guide

1. **Safety and correctness first:** remove loop-variable shadow copies; prefer
   `math/rand/v2` for new/changed code; use `os.Root`/`os.OpenInRoot` for
   user-controlled paths; run `govulncheck`; use `errors.Is`/`errors.AsType`;
   migrate deprecated crypto packages; resolve removed Go 1.27 GODEBUG values
   and `tls.Config.Rand` callers before/with a bump.
2. **Readability and maintainability next:** `any`, `min`/`max`, `range` over
   int, `slices`/`maps`, `cmp.Or`, `sync.Once*`, `sync.WaitGroup.Go`,
   `t.Context()`, `b.Loop()`, generic methods, `strings.CutLast`/
   `bytes.CutLast`, and deliberate `encoding/json/v2` migration.
3. **Gradual improvements last:** `slog`, iterators, `sort`→`slices.SortFunc`,
   `strings.SplitSeq`/`FieldsSeq`, tool directives, PGO, golangci-lint v2 with
   `modernize`, CI `govulncheck`, monthly modernization checks, stdlib `uuid`
   after feature checks, and periodic `go fix` runs.

Keep security-sensitive changes (crypto, TLS, JSON wire format, UUID identity)
as separate reviewable changes with explicit tests.

## Large-codebase rollout

- Enable linters and fixers incrementally; record a baseline and require
  new/changed code to pass. Use `golangci-lint` baseline flags (`../lint.md`)
  or `go fix -diff` per package.
- For legacy code, choose small packages or a single linter/analyzer at a time;
  do not reformat and change behavior in the same commit.
- Keep PRs independently reviewable: one concern per PR, tests with the change,
  and no drive-by edits to unrelated files.
- Record verification commands/output in the PR or review; stop and fix
  regressions before continuing.

## Bad to good

```go
// Bad: mixed legacy idioms from several Go versions in an unreviewed sweep.
func sample(items []any, n int) any {
	rand.Seed(1)
	for i := 0; i < n; i++ {
		if len(items) == 0 {
			return nil
		}
	}
	return items[rand.Intn(len(items))]
}
```

```go
// Good: reviewed modernize pass: any, range over int, math/rand/v2, tests pass.
func sample(items []any, n int) any {
	for range n {
		if len(items) == 0 {
			return nil
		}
	}
	return items[rand.IntN(len(items))]
}
```

## Checklist

- [ ] Scope is inline (current task only) or a deliberate full scan.
- [ ] `go.mod` is 1.27.x; `.modernize` ignored items were read and not repeated.
- [ ] Broad sweep runs on a clean branch/worktree, prioritized by risk.
- [ ] Dependency updates include changelog review, tests, and tidy diff review.
- [ ] Changes are small, tested, reviewed, and verified with `go vet`/`go test`.

## Related references

- Read `../modules-and-tooling.md` for module/toolchain mechanics and `go fix`.
- Read `../lint.md` for golangci-lint v2 baseline and `modernize` configuration.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
- [Go release history](https://go.dev/doc/devel/release)
- [golangci-lint linters and `modernize`](https://golangci-lint.run/docs/linters/)
- [golangci-lint configuration reference](https://golangci-lint.run/docs/configuration/file/)
