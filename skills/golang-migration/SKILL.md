---
name: golang-migration
description: Use when upgrading a Go module across one adjacent minor version (1.25.x to 1.26.x or 1.26.x to 1.27.x), including baseline and inventory, release-note coverage ledgers, toolchain and module updates, deprecated API removal, GODEBUG changes, dependency readiness, verification, and hop checkpoints. Refuses combined cross-minor plans.
---

# Go migration

## Version policy

**Stepwise Go minor-version migrations only.** Write the declared destination Go version for one hop and show older
versions only as source material, removal/deprecation entries, or paired Before/After data; never recommend an older
version or a compatibility shim. Current-target guidance (Go 1.27.x today) remains in `golang` when available.

- **One adjacent minor per hop:** `1.25.x → 1.26.x`, then `1.26.x → 1.27.x`; never a direct `1.25 → 1.27` jump or
  combined hops. Complete and verify each hop before the next.
- **Pinned destinations:** `go-1.25-to-1.26` → Go **1.26.12**; `go-1.26-to-1.27` → Go **1.27.5** (both released
  2026-12-08; verified 2026-12-26). Re-verify the latest stable destination patch before executing; exclude pre-releases
  (Go 1.28rc1 excluded). Include patch-level security/fix notes and never claim them for earlier patches.
- **Standalone:** no required `golang` skill or package skill; link to `golang` for current-target depth and to package
  skills for their migration steps when installed, never copying their guidance. Package-specific migration
  (Echo/Cobra/JOSE/etc.) is out of scope; this skill checks dependency readiness and names packages.

## Project check

1. Read the nearest `go.mod` first; record its `go` line, the source toolchain actually delivered, and `go.work` if
   present (it does not raise a module's version).
2. Route one next adjacent hop. Refuse multi-minor, backward, or combined plans; when already at the supported
   destination, return to current-target guidance.
3. Inventory Go code, build tags, generated/vendored code, `go.mod`/`go.work`, toolchain pins, CI, containers, lint
   config, dependencies/floors, and goldens/tests; record baseline commands/results before editing.
4. Check dependency/framework readiness before code changes. A dependency requiring a later minor blocks the hop; never
   skip or combine hops. Route package-specific steps to the owning package skill.
5. Find the repository's real build, test, lint, release, and generated-code commands before claiming a check passed.

## Route the task

Read the module's `go` line and route one next adjacent hop with the shared procedure; never route two hops together or
a non-adjacent pair.

| Request / source state                                                     | Read                                                                                    |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `go 1.25` / Go 1.25.x source → Go 1.26.x (destination `go1.26.12`)         | `hops/go-1.25-to-1.26/index.md`                                                         |
| `go 1.26` / Go 1.26.x source → Go 1.27.x (destination `go1.27.5`)          | `hops/go-1.26-to-1.27/index.md`                                                         |
| Shared baseline, inventory, coverage, apply, verify, exit gate, checkpoint | `workflow.md`                                                                           |
| `go 1.27` / at destination or newer                                        | Stop; use current-target guidance in `golang` when available                            |
| `1.25 → 1.27`, multi-minor, or combined request                            | Refuse; complete the first adjacent hop, then re-enter this skill                       |
| Package-specific upgrade (Echo, Cobra, JOSE, etc.)                         | Check readiness here; route steps to the owning package skill after Go 1.27 if required |

A completed hop re-enters this skill for the next version check; load only the active hop index and `workflow.md`.

## Hard rules

- **Strict stepwise order.** One adjacent minor per plan, branch, and checkpoint; latest stable destination patch; no
  pre-release, direct cross-minor plan, or combined hop.
- **Baseline, inventory, coverage first.** Record the source toolchain and clean baseline; inventory code/tags/
  generated/`go.mod`/`go.work`/pins/CI/containers/lint/deps/tests; classify every `coverage.md` item
  `required|recommended|optional|no-action` with owning leaf and verification. No-action cites evidence; optional never
  blocks; all six dimensions remain visible.
- **Dependency readiness and apply order.** A later-minor dependency blocks the hop (never skip/combine). Apply required
  then recommended changes in dependency order, review automated fixes, keep optional adoption separate, and update `go`
  line, toolchains, CI, containers, and docs together; never downgrade `go` or add shims.
- **Destination verification.** Compile affected tags/platforms, run tests and race/integration checks, check behaviour
  changes, and sweep stale toolchain pins, removed GODEBUGs, build-tag shims, and old APIs outside source/removal
  sections; destination `After` examples compile on the hop toolchain.
- **Exit gate.** Stop only when every coverage row is done or justified no-action with evidence, the checklist is
  complete, and a checkpoint is recorded; only then re-enter this skill for the next version check.
- **Evidence only.** Verify patch-specific behaviour with the pinned toolchain/source or soften/remove the claim and
  report; never put secrets or private URLs in examples.

## Verify

Run from the module root with the hop's destination toolchain (`GOTOOLCHAIN=go1.26.12` for hop 1, `GOTOOLCHAIN=go1.27.5`
for hop 2):

```bash
go version
gofmt -l .
go vet ./...
go build ./...
go test ./...
go test -count=1 -race ./...   # when concurrency or shared state changes
go mod tidy -diff
```

Also run CI-equivalent commands and affected `GOOS`/`GOARCH` cross-builds; preview `go fix -diff` on a clean tree,
review, and keep only test-passing changes; sweep removed GODEBUGs and deprecated APIs with destination tooling. Never
claim a command passed without its output; report missing fixtures/toolchains as not run rather than passed.

## Red flags

- "Jump 1.25 → 1.27 in one PR; combine hops if a dependency needs it."
- "Bump `go` now and fix API breaks later; keep removed GODEBUGs/APIs or shims just in case."
- "Skip coverage or optional/no-action evidence because the build passes."
- "Assume `go mod init` writes the right `go` line; it may write the running patch or a historical line."
- "Treat optional adoption as a blocker or stop at compile success; copy `golang`/package guidance here."

## Sources

- [Go 1.26 notes](https://go.dev/doc/go1.26), [Go 1.27 notes](https://go.dev/doc/go1.27)
- [Go release history](https://go.dev/doc/devel/release), [GODEBUG history](https://go.dev/doc/godebug)
- [Go 1.27 blog](https://go.dev/blog/go1.27), [JSON v2 blog](https://go.dev/blog/jsonv2),
  [JSON v2 migration](https://go.dev/doc/jsonv2-migration), [Generic methods](https://go.dev/blog/generic-methods)
- [go fix blog](https://go.dev/blog/gofix), [cmd/fix](https://pkg.go.dev/cmd/fix),
  [PQC blog](https://go.dev/blog/go-256ecc-pqc), [FIPS 140-3](https://go.dev/doc/security/fips140)
- [crypto/mldsa](https://pkg.go.dev/crypto/mldsa), [httptest](https://pkg.go.dev/net/http/httptest),
  [testing/synctest](https://pkg.go.dev/testing/synctest)
