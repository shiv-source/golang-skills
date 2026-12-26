# Modernization Workflow

## Read this when

Planning an in-project modernization pass while targeting Go 1.27, deciding whether to suggest changes during an active
feature task, handling ignored suggestions, or staging a broad modernization across a codebase.

**Version:** Go 1.27.x only. **Reviewed:** 2026-12-25.

## Hard rules

- **Inline scope:** while a developer is working on an unrelated task, suggest only modernizations in the files/feature
  they are changing. Record other opportunities as a note with the expected benefit; do not start a broad sweep.
- **Full-scan scope:** explicit modernization requests or CI may scan the whole codebase. Do the scan read-only first,
  consolidate suggestions, then apply a codebase-wide rewrite on a clean branch/worktree so the main tree stays safe to
  review or abandon.
- Read `go.mod`/`go.work` first. A module below `go 1.27` gets an upgrade recommendation, not compatibility shims or a
  lowered `go` line. For upgrades across Go minor versions, use `golang-migration`: one adjacent minor hop at a time,
  never a direct cross-minor jump; this workflow covers in-project modernization targeting Go 1.27.
- Record deliberate skips with tool-native suppressions: `//nolint:modernize // reason` or `.golangci.yml` exclusions
  for golangci-lint, and selected analyzer flags for `go fix` (`tooling.md`). Never re-suggest a skipped item unless the
  developer asks or the skip expires; a `.modernize` memo is not read by Go or golangci-lint and must not be treated as
  configuration.
- Verify behavior with `gofmt`, `go vet`, `go test`, `go test -race`, and `stdversion`; use `go fix -diff` when applying
  fixer output. Keep diffs small and stage broad sweeps as reviewable PRs.
- Before dependency updates, run `go mod tidy` and tests, and review release notes/changelog for breaking changes.

## Modes

| Mode      | Trigger                                   | Scope and output                                                                                            |
| --------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Inline    | Developer is actively coding another task | Suggest only changes related to the current file/feature; mention other findings and let them schedule them |
| Full scan | Explicit modernization request or CI      | Scan across the repo, consolidate, prioritize, apply in a clean branch/worktree, and review as a unit       |

Never bury an unrelated modernization sweep inside someone else's feature change: it makes the real diff unreviewable.

## Suppressing deliberate skips

Use suppressions the tools actually read:

```go
//nolint:modernize // Keep legacy math/rand until the wire-format migration lands.
```

- In golangci-lint, prefer config exclusions in `.golangci.yml` for a repository-wide, reviewed exception
  (`../modules-and-tooling/lint.md`); use a line `//nolint:modernize // reason` only for a narrow, justified case.
- With `go fix`, select or disable analyzers explicitly (`go tool fix help`, `go fix -diff ./...`, or analyzer flags);
  do not assume a repository memo disables a fixer.
- If a team keeps a `.modernize` note for humans, label it as an optional memo; Go and golangci-lint do not read it.

## Modernization priority guide

1. **Safety and correctness first:** remove loop-variable shadow copies; prefer `math/rand/v2` for new/changed code; use
   `os.Root`/`os.OpenInRoot` for user-controlled paths; run `govulncheck`; use `errors.Is`/`errors.AsType`; migrate
   deprecated crypto packages; resolve removed Go 1.27 GODEBUG values and `tls.Config.Rand` callers before/with a bump.
2. **Readability and maintainability next:** `any`, `min`/`max`, `range` over int, `slices`/`maps`, `cmp.Or`,
   `sync.Once*`, `sync.WaitGroup.Go`, `t.Context()`, `b.Loop()`, generic methods, `strings.CutLast`/ `bytes.CutLast`,
   and deliberate `encoding/json/v2` migration.
3. **Gradual improvements last:** `slog`, iterators, `sort`→`slices.SortFunc`, `strings.SplitSeq`/`FieldsSeq`, tool
   directives, PGO, golangci-lint v2 with `modernize`, CI `govulncheck`, monthly modernization checks, stdlib `uuid`
   after feature checks, and periodic `go fix` runs.

Keep security-sensitive changes (crypto, TLS, JSON wire format, UUID identity) as separate reviewable changes with
explicit tests.

## Large-codebase rollout

- Enable linters and fixers incrementally; record a baseline and require new/changed code to pass. Use `golangci-lint`
  baseline flags (`../modules-and-tooling/lint.md`) or `go fix -diff` per package.
- For legacy code, choose small packages or a single linter/analyzer at a time; do not reformat and change behavior in
  the same commit.
- Keep PRs independently reviewable: one concern per PR, tests with the change, and no drive-by edits to unrelated
  files.
- Record verification commands/output in the PR or review; stop and fix regressions before continuing.

## Checklist

- [ ] Scope is inline (current task only) or a deliberate full scan.
- [ ] `go.mod` is 1.27.x; deliberate skips use tool-native suppressions and are not repeated.
- [ ] Broad sweep runs on a clean branch/worktree, prioritized by risk.
- [ ] Dependency updates include changelog review, tests, and tidy diff review.
- [ ] Changes are small, tested, reviewed, and verified with `gofmt`, `go vet`, `go test`, `go test -race`,
      `stdversion`, and `go fix -diff` where used.

## Related references

- Read `../modules-and-tooling/modules-and-tooling.md` for module/toolchain mechanics and `go fix`.
- Read `../modules-and-tooling/lint.md` for golangci-lint v2 baseline and `modernize` configuration.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
- [Go release history](https://go.dev/doc/devel/release)
- [golangci-lint linters and `modernize`](https://golangci-lint.run/docs/linters/)
- [golangci-lint configuration reference](https://golangci-lint.run/docs/configuration/file/)
