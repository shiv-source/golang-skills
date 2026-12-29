Use the `golang-migration` skill to upgrade this Go project’s existing codebase. Apply the changes directly; stop only
when a stop condition below applies.

## Goal

- Read the nearest `go.mod`, any `go.work`, the delivered `go version`, and the current `GOTOOLCHAIN` before choosing a
  hop. Base the hop on each module’s `go` line, not just the installed toolchain; `go.work` does not raise a module’s
  `go` line.
- Select and execute exactly one adjacent hop: Go 1.25.x → 1.26.x or Go 1.26.x → 1.27.x. Never skip or combine hops.
- If I name a target Go version, honor only its minor when it is one adjacent hop; always resolve the patch to the
  verified latest stable release in that minor. Stop and explain if the target is non-adjacent, names an older patch, or
  is a prerelease.
- Re-verify the latest stable destination patch before executing; exclude prereleases. If verification is unavailable,
  use the skill’s pinned destination and report that gap.
- Enumerate every in-scope module from `go.work`/`go.mod`. If scope is unclear or modules require different hops, stop
  and ask which single module/hop to run first.

## Preflight and stop conditions

Before editing:

- Confirm `git status --porcelain=v1` reports no tracked or staged changes. If it does, stop and ask; never stash,
  reset, checkout, or commit pre-existing work. Leave unrelated untracked files untouched. If this is not a Git
  repository, stop and ask before editing.
- Stop before any edits when the module is below Go 1.25, already on Go 1.27.x or newer, needs more than one hop, has a
  dependency, framework, generator, or build tool requiring a later Go minor, or a baseline command cannot establish the
  starting state. Also stop if the `golang-migration` skill is unavailable.
- On a stop, report the detected versions, the blocker, and the exact next adjacent hop; do not make partial migration
  edits.

## Scope and process

- This run performs only the selected Go hop. Check package/framework readiness, but do not execute package migration
  skills or change package APIs. For Echo v4, do not load or execute `golang-echo-migration`; report Echo v4 → v5.5.0 as
  a separate step after Go 1.27. Do not combine Go and Echo migrations.
- Load `golang-migration` and read its `SKILL.md`, `references/workflow.md`, and the active hop’s `index.md`,
  `coverage.md`, and `checklist.md`; load only the hop leaves the inventory needs. Follow the skill’s workflow, coverage
  ledger, dependency-readiness, apply, verification, checklist, and checkpoint rules as the source of truth. Do not
  improvise migration steps from memory.
- Before editing, record the source baseline with the repository’s real commands, including formatting, vet, build,
  tests, race/integration, golden/behaviour, generated-code, and CI-equivalent checks where applicable. Preserve
  pre-existing failures; do not fix unrelated failures.
- Create the execution plan in your response before editing and include it in the final report. Do not add plan, ledger,
  coverage, checkpoint, or scratch files unless the repository already has a convention for them.
- Split the plan into small, independent, testable tasks in dependency order and group them into phases. Define each
  task’s verification before starting it. Complete and verify one task before starting the next.
- Apply the hop’s required and recommended changes in dependency order using the destination toolchain. Follow the hop’s
  exact module-line and toolchain-pin rules, including keeping the `go.mod` directive patch-free (`go 1.26` or
  `go 1.27`); never write the destination patch into the `go` directive. Preview automated fixes, review every diff,
  regenerate generated/vendored files with repository commands, and keep optional adoptions separate.
- Commit task by task using Conventional Commits: a conventional subject (`<type>(<scope>): <summary>` or
  `<type>: <summary>`) and a non-empty body explaining why, summarizing the change, and recording the verification
  evidence. One focused commit per completed task, only after that task’s checks pass. Keep regenerated tracked files
  with the task that requires them. Never commit unrelated changes, unrelated build outputs, or scratch files. If a task
  is blocked or its checks fail, stop, report the blocker, and do not commit it or start dependent tasks.
- Do not push or open a pull request unless I explicitly ask.

## Constraints

- Preserve existing behavior and unrelated code; make the smallest correct migration change.
- Do not modify files outside the active hop’s scope. Do not add secrets or private URLs.
- Do not start the next hop automatically. At the checkpoint, stop and report; wait for my approval before the next hop.

## Report

- Detected source/destination versions, selected hop, destination toolchain, and whether the latest stable patch was
  verified.
- Modules in scope, baseline failures, and dependency-readiness result.
- Plan and task/commit list, files changed and why, plus coverage and checkpoint details.
- Exact verification commands and observed results, including checks not run and why.
- Remaining risks, optional follow-ups, and the next adjacent hop or package migration if one remains.
