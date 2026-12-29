Use `golang-echo` with its `golang` companion skill to review and improve this existing Echo v5.5.x service on Go
1.27.x. Apply high-confidence, minimal fixes directly; stop when a stop condition applies.

## Goal and preflight

- Confirm every in-scope module targets Go 1.27 with a patch-free `go 1.27` directive; normalize an existing
  patch-pinned directive per `golang`. Verify the delivered toolchain is the current supported 1.27 patch from the
  skill; report a stale toolchain and never add a patch to the `go` directive.
- Confirm every in-scope module imports Echo `/v5` at v5.5.x. Echo v4 is unsupported here: stop, do not modify it, and
  route it to `golang-echo-migration` only after Go 1.27. For an earlier v5.x, stop before edits and report the v5.5.x
  upgrade gap. Stop Echo v6 or other majors as unsupported.
- Enumerate in-scope modules from `go.mod`/`go.work` and record each `go` line and Echo version; `go.work` does not
  raise a module’s version. Stop and ask if scope is unclear or modules have different versions.
- If a module is below Go 1.27, stop and do not modify it: Go 1.25.x/1.26.x route to `golang-migration` one adjacent hop
  at a time; Go 1.24 or earlier is outside the supported migration hops. Stop Go 1.28+ as outside this skill. Never
  combine Go and Echo migrations.
- Before editing, require no tracked or staged changes in `git status --porcelain=v1`. If the tree is dirty, stop and
  ask; never stash, reset, checkout, or commit pre-existing work. Leave unrelated untracked files untouched. If this is
  not a Git repository, stop and ask before editing.
- Audit hand-written first-party code only; generated, vendored, and module-cache code is out of scope for edits. Report
  generator/upstream issues separately.
- Check versions before loading any other `golang-<package>` skill and follow its version gate; route or report
  unsupported versions per that skill. Report missing package skills instead of improvising package-specific changes.
- Apply fixes that preserve existing behavior and public APIs. Defer behavior-changing, API-breaking, broad redesign,
  and speculative modernizations with a clear reason. Ask before any breaking change, including a bug or security fix
  that changes behavior or the public API.

## Process

- Load `golang-echo` and `golang`; read the `golang-echo` `SKILL.md`, the `golang` `SKILL.md`, and `golang`’s
  `guides/review-checklist/review-checklist.md`. Read only the Echo references routed to the areas present and the Go
  guides needed. If either skill is unavailable, stop instead of improvising.
- Read `go.mod`/`go.work`, router setup, middleware order, handlers, DTOs, error mapping, response contracts,
  renderer/template usage, TLS/proxy/shutdown configuration, and tests. Find the repository’s real build, test,
  race/integration, lint, generated-code, and CI commands before claiming a check passed.
- Record baseline results with those commands before editing and preserve pre-existing failures. Follow the skills’
  verification/review checks, including Echo handler/middleware/security/proxy/TLS/shutdown tests plus CI-equivalent and
  generated-code checks where configured, after each task and at completion.
- Audit in the review checklist’s order, using the Echo skill’s hard rules for Echo-specific APIs and `golang` for
  Go-level policy. Pay particular attention to middleware order, error/response contracts, pooled context lifetime,
  input bounds, CORS/CSRF/auth, proxy trust/TLS/startup, observability, and tests. Record findings with severity,
  `path:line`, problem, consequence, concrete fix, and proof; deduplicate and skip style preferences and unmeasured
  micro-optimizations.
- Prioritize correctness, safety, security, concurrency, data-loss, and resource-leak issues before maintainability,
  testing, observability, architecture, and tooling. Create the execution plan in your response before editing and
  include it in the final report; add no plan or scratch files unless the repository already has a convention.
- Split the plan into small, independent, testable tasks in dependency order and group them into phases. Define each
  task’s verification before starting it. Complete and verify one task before starting the next.
- Use supported Echo v5.5.x APIs and repository patterns; verify Echo APIs/defaults against the pinned v5.5.0 tag.
  Preview `go fix -diff` or the repository modernizer and keep only reviewed, test-passing changes; keep optional
  modernization separate.
- Do not downgrade the `go` line, add shims or dual implementations, keep v4 Echo APIs, hand-edit generated/vendored
  files, or make a blind JSON v2 swap. Follow `golang`’s package-selection and modernization rules.
- Commit task by task using Conventional Commits: a conventional subject (`<type>(<scope>): <summary>` or
  `<type>: <summary>`) and a non-empty body explaining why, summarizing the change, and recording the verification
  evidence. One focused commit per completed task after its checks pass. Keep regenerated tracked files with the task
  that requires them. Never commit unrelated changes, unrelated build outputs, or scratch files. Stop a blocked/failing
  task and do not commit it or start dependents.
- Do not push or open a pull request unless I explicitly ask.

## Constraints

- Preserve existing behavior and unrelated code; make the smallest correct quality change.
- Do not add secrets or private URLs. Do not create scratch files unless this repository already has a convention for
  them.

## Report

- Go/Echo version findings, toolchain status, and baseline failures.
- Plan and task/commit list.
- Prioritized findings summary (fixed vs deferred) with file references and reasons for deferral.
- Files changed and why; behavioral or API risks.
- Exact verification commands and observed results, including checks not run.
- Optional follow-ups and recommended next review batch.
