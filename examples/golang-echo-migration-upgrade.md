Use the `golang-echo-migration` skill to upgrade this Echo project from v4 to v5.5.0 as one adjacent major hop. Apply
the changes directly; stop only when a stop condition below applies.

## Goal

- Read each in-scope module’s `go.mod`, any `go.work`, the delivered Go toolchain, the Echo module path and version, and
  replace directives. Base decisions on each module’s `go` line; `go.work` does not raise it.
- Enumerate every in-scope module. Stop and ask which single module to migrate first if scope is unclear or modules
  differ in Go/Echo versions or required hops.
- Require the project to already run Go 1.27.x and import Echo `/v4`. The only supported Echo hop is v4 → v5.5.0. If a
  module is below Go 1.27, stop and report: Go 1.25.x/1.26.x need the next `golang-migration` hop; Go 1.24 or earlier is
  outside the supported migration hops. Do not combine Go and Echo migrations. If it already imports Echo `/v5`, stop
  and route it to `golang-echo`; refuse v4 → v6 and combined hops.
- Re-verify the latest stable Echo v4.16.x source and v5.5.x destination pins before executing, excluding prereleases.
  Resolve the destination as the verified latest stable v5.5.x, or the skill’s pinned v5.5.0 when verification is
  unavailable, and report the gap. If I name an Echo target, stop and explain unless it matches the resolved
  destination; if I name none, use the resolved destination.
- Record the actual Echo v4 version and any deltas from the pinned v4.16.6 source inventory.

## Preflight and stop conditions

Before editing:

- Confirm `git status --porcelain=v1` reports no tracked or staged changes. If it does, stop and ask; never stash,
  reset, checkout, or commit pre-existing work. Leave unrelated untracked files untouched. If this is not a Git
  repository, stop and ask before editing.
- Stop before any edits when the project is not on Go 1.27.x, Echo is not v4, a dependency, framework, generator, or
  build tool requires a later Go or unsupported Echo version, or a baseline command cannot establish the starting state.
  Also stop if the `golang-echo-migration` skill is unavailable.
- On a stop, report the detected versions, blocker, and exact next step; do not make partial migration edits.

## Scope and process

- This run performs only the Echo v4 → v5.5.0 hop. Do not execute `golang-migration` or another package migration, and
  do not combine Go and Echo migrations. If Go is below 1.27, stop; supported Go 1.25.x/1.26.x projects must complete
  that stepwise Go migration first.
- Load `golang-echo-migration` and read its `SKILL.md`, `references/workflow.md`, and the `echo-v4-to-v5` hop’s
  `index.md`, `coverage.md`, and `checklist.md`; load only the hop leaves the inventory needs. Follow the skill’s
  baseline, inventory, coverage ledger, dependency-readiness, apply, verification/sweep, checklist, and checkpoint rules
  as the source of truth. Do not improvise steps from memory or copy `golang-echo`/`golang` guidance.
- Before editing, record the source baseline with the repository’s real commands, including formatting, vet, build,
  tests, race/integration, template/static/proxy/TLS/shutdown behaviour, generated-code, and CI-equivalent checks where
  applicable. Preserve pre-existing failures; do not fix unrelated failures.
- Create the execution plan in your response before editing and include it in the final report. Do not add plan,
  coverage, checkpoint, or scratch files unless the repository already has a convention for them.
- Split the plan into small, independent, testable tasks in dependency order and group them into phases. Define each
  task’s verification before starting it. Complete and verify one task before starting the next.
- Apply required and recommended changes in dependency order on the existing Go 1.27.x base. Follow the hop’s module and
  import (`/v4` → `/v5`), dependency, and API rules; migrate Echo code, middleware, startup/TLS/trust, tests, CI,
  containers, and docs together. Keep optional adoptions separate; review automated fixes; regenerate generated/vendored
  files with repository commands. Do not downgrade the Go line, add shims, keep v4 APIs, or add dual implementations.
- Commit task by task using Conventional Commits: a conventional subject (`<type>(<scope>): <summary>` or
  `<type>: <summary>`) and a non-empty body explaining why, summarizing the change, and recording the verification
  evidence. One focused commit per completed task after its checks pass. Keep regenerated tracked files with the task
  that requires them. Never commit unrelated changes, unrelated build outputs, or scratch files. Stop a blocked/failing
  task and do not commit it or start dependents.
- Do not push or open a pull request unless I explicitly ask.

## Constraints

- Preserve existing behavior and unrelated code outside the migration; make the smallest correct Echo migration change.
- Echo v4 is source-only; never recommend v4 APIs or staying on v4. Do not add secrets or private URLs.
- Do not start another migration automatically. At the checkpoint, stop and report; wait for my approval.

## Report

- Detected Go version, Echo source/destination versions, module(s) in scope, and whether latest stable pins were
  verified.
- Baseline failures and dependency/framework readiness.
- Plan and task/commit list, files changed and why, plus coverage and checkpoint details.
- Exact verification commands and observed results, including checks not run and why.
- Remaining risks, optional follow-ups, and any next prerequisite or separate migration.
