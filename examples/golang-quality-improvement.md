Use the `golang` skill to review and improve this existing Go 1.27.x codebase. Apply high-confidence, minimal fixes
directly; stop when a stop condition applies.

## Goal and preflight

- Confirm every in-scope module targets Go 1.27 with a patch-free `go 1.27` directive; normalize an existing
  patch-pinned directive per the skill. Verify the delivered toolchain is the current supported 1.27 patch from the
  skill; report a stale toolchain and never add a patch to the `go` directive.
- Enumerate in-scope modules from `go.mod`/`go.work` and record each `go` line; `go.work` does not raise a module’s
  version. Stop and ask if scope is unclear or modules have different versions.
- If a module is below Go 1.27, stop and do not modify it: Go 1.25.x/1.26.x route to `golang-migration` one adjacent hop
  at a time; Go 1.24 or earlier is outside the supported migration hops. If a module is above Go 1.27.x, stop and report
  it as outside this skill.
- Before editing, require no tracked or staged changes in `git status --porcelain=v1`. If the tree is dirty, stop and
  ask; never stash, reset, checkout, or commit pre-existing work. Leave unrelated untracked files untouched. If this is
  not a Git repository, stop and ask before editing.
- Audit hand-written first-party code only; generated, vendored, and module-cache code is out of scope for edits. Report
  generator/upstream issues separately.
- Check package versions before loading an installed `golang-<package>` skill and follow its version gate. Route or
  report unsupported versions per the owning skills (Echo v4 → `golang-echo-migration` only after Go 1.27; pgx v4 →
  upstream v5 guide), and report missing package skills instead of improvising package-specific changes. Do not combine
  Go and Echo migrations.
- Apply fixes that preserve existing behavior and public APIs. Defer behavior-changing, API-breaking, broad redesign,
  and speculative modernizations with a clear reason. Ask before any breaking change, including a bug or security fix
  that changes behavior or the public API.

## Process

- Load `golang` and read its `SKILL.md`, `guides/review-checklist/review-checklist.md`, and only the guides routed to
  the areas present in the repository. If the skill is unavailable, stop instead of improvising.
- Read `go.mod`/`go.work`, existing package style, naming, error shape, and test patterns. Find the repository’s real
  build, test, lint, generated-code, and CI commands before claiming a check passed.
- Record baseline results with those commands before editing and preserve pre-existing failures; do not fix unrelated
  failures. Follow the skill’s verification/review checks, including CI-equivalent and generated-code checks where
  configured, after each task and at completion.
- Audit in the review checklist’s order and use its evidence rules: severity, `path:line`, problem, consequence,
  concrete fix, and proof. Deduplicate findings; skip style preferences, unjustified abstractions, and unmeasured
  micro-optimizations.
- Prioritize correctness, safety, security, concurrency, data-loss, and resource-leak issues before maintainability,
  testing, observability, architecture, and tooling. Create the execution plan in your response before editing and
  include it in the final report; add no plan or scratch files unless the repository already has a convention.
- Split the plan into small, independent, testable tasks in dependency order and group them into phases. Define each
  task’s verification before starting it. Complete and verify one task before starting the next.
- Load a matching package skill for supported package APIs while keeping `golang` as the owner of Go-level policy. Use
  only APIs supported by the module’s Go line; preview `go fix -diff` or the repository modernizer and keep only
  reviewed, test-passing changes. Keep optional modernization separate.
- Do not downgrade the `go` line, add shims or dual implementations, hand-edit generated/vendored files, or make a blind
  JSON v2 swap. Follow `golang`’s package-selection and modernization rules; do not hand-roll a maintained package or
  add one for a trivial helper.
- Commit task by task using Conventional Commits: a conventional subject (`<type>(<scope>): <summary>` or
  `<type>: <summary>`) and a non-empty body explaining why, summarizing the change, and recording the verification
  evidence. One focused commit per completed task after its checks pass. Keep regenerated tracked files with the task
  that requires them. Never commit unrelated changes, unrelated build outputs, or scratch files. Stop a blocked/failing
  task and do not commit it or start dependents.
- Do not push or open a pull request unless I explicitly ask.

## Constraints

- Preserve existing behavior and unrelated code; make the smallest correct quality change.
- Do not add secrets or private URLs.
- Do not create scratch files unless this repository already has a convention for them.

## Report

- Version/toolchain findings and baseline failures.
- Plan and task/commit list.
- Prioritized findings summary (fixed vs deferred) with file references and reasons for deferral.
- Files changed and why; behavioral or API risks.
- Exact verification commands and observed results, including checks not run.
- Optional follow-ups and recommended next review batch.
