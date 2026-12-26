# Verification

Owns the change-class verification matrix, commands, manual checks, Go fixture runs, and smoke/waiver rules. Pipeline
roles, gates, frozen evidence, delta rules in [.agents/README.md](../../../../.agents/README.md); walkthroughs in
[docs/agent-teams.md](../../../../docs/agent-teams.md); boundary checks in
[docs/skill-architecture.md](../../../../docs/skill-architecture.md).

## Change-class verification matrix

`.github/workflows/markdown.yml` runs the Markdown checks on push/PR; Go contract/fixture checks remain manual. Record
exact commands with observed results; a claim names the command and its result, and a manual check is stated as manual.

Mandatory baseline for every change:

- **Scope/manifest:** `git status --porcelain=v1`, `git diff --name-status <base>` (plus `--cached` when staged), and
  `git ls-files --others --exclude-standard`; compare the ownership map and working tree.
- **Whitespace:** `git diff --check <base>` (the stated `main` or branch base) plus an untracked trailing-whitespace
  check over `git ls-files --others --exclude-standard` (for example
  `git ls-files --others --exclude-standard -z | xargs -0 grep -n '[[:blank:]]$'`; exit 1 means none).
- **JSON:** `jq empty .claude/settings.json` and `jq empty skills-lock.json` when `.agents/**`, `.claude/**`,
  `docs/agent-teams.md`, or any JSON changes.
- **Markdown:** `npm run check:md` whenever `skills/**`/`docs/**` Markdown, `tools/markdown_policy/**`, or any Markdown
  changes.
- **Agent assets:** `npm run check:agents` whenever `.agents/**`, `.claude/**`, `docs/agent-teams.md`, or
  `tools/check_agent_assets/**` changes.

Class-specific first-round checks:

- **Pipeline docs/agent assets:** baseline + `check:md` + `check:agents` + read-only
  `npx skills list`/`npx skills check` for `.agents/`/`.claude/`/`docs/agent-teams.md` changes + static gate tests +
  smoke/waiver per below.
- **Skill content:** baseline; `check:md` (including the `golang` route/heading/related-reference/`Bad to good` policy
  checks); `check:agents` only if pipeline/assets also touched; manual review of ownership, version claims, and changed
  examples; Go fixtures for changed examples; Echo/Cobra/go-jose per changed package.
- **Validator/tooling:** baseline; `check:md` (always for `tools/markdown_policy/**`); `check:agents` (validator +
  tests); new-test coverage.

`npx skills` commands are read-only (`list`, `check`); never run mutating `add`, `update`, or non-dry-run `install`. Run
`npx skills list` and `npx skills check` where the matrix requires them (`.agents/`/`.claude/`/`docs/agent-teams.md` or
vendored skill/lock changes). Use scoped `rg` (`-l`/counts; exclude `.agents/runs/**` and vendor unless in scope),
record summary counts/matches not broad dumps, and avoid duplicate `git status` snapshots.

## Commands

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run check:md
git diff --check main
```

Run from the repository root. `npm run check:md` runs Prettier, markdownlint, the Python policy checker, and the policy
unit tests so local and CI checks cannot drift. Compare against the stated base; `main...HEAD` is committed history
only.

`npm run check:agents` runs Prettier on authored `.agents` Markdown (including the project skill) and
`docs/agent-teams.md`, validates agent assets and project-skill allowlisting/size ceilings, and runs its unit tests
under `tools/check_agent_assets/tests/`, including prompt/command ceiling boundary and static gate-preservation tests.
Exact rules live in [.agents/README.md](../../../../.agents/README.md#agent-definition-conventions).

## Skill and asset checks

- `npm run check:md` enforces the `golang` layout contract through `tools/markdown_policy`: `SKILL.md` routes all 34
  entries; each of the 21 hubs routes every sibling (86 leaves total) exactly once; entry/leaf/catalog heading order,
  `**Version:**` placement, 1–2 `Related references` with resolvable backticked paths, and the `Bad to good`
  required/allowed set. Confirm the check passed and inspect changed route tables.
- `golang-echo`, `golang-cobra`, and `golang-jose` skill structure stays manual (`structure.py` checks core only):
  `SKILL.md` frontmatter triggers, flat reference routing, pinned heading order, budgets, no `## Related references` on
  package `SKILL.md`, reference `## Related references`/`## Sources`; Echo and `golang-jose` refs keep paired
  `## Bad to good` (with the `golang-jose` mistakes table on `SKILL.md`), Cobra uses `## Common mistakes`; no Echo v4
  APIs or SSE/WebSocket content in `golang-echo`.
- Each skill installs and links alone; relative links and anchors resolve; no `TODO` or placeholder content.
- Lint stays on golangci-lint v2 config (`version: "2"`). Markdown formatting and Python policy checks run through
  `npm run check:md` and `.github/workflows/markdown.yml`.
- Review changed Go guidance against Go 1.27.x docs/release notes and the owning guide; run Go fixtures for changed
  complete examples where practical.
- Go examples compile under Go 1.27.x and are gofmt/lint-clean under the starter config. Run the core and `jose-v1`
  fixtures (`test -z "$(gofmt -l .)"`, `go vet ./...`, `go test -count=1 -race ./...`, `go mod tidy -diff`,
  `golangci-lint run ./...`) and the Echo/Cobra fixtures (`go test -mod=readonly ./...`); fixture paths live in
  [docs/agent-teams.md](../../../../docs/agent-teams.md). `jose-v1` pins Go 1.27.x (>=go1.27.5) and go-jose v4.1.9+;
  confirm no deprecated root `ParseSigned`/`ParseEncrypted` and non-deprecated `jwt` APIs. Fixtures live in ignored
  `.plans/fixtures/`; a missing fixture or toolchain is reported as not run, not passed.
- Agent team assets: `npm run check:agents` passes — `.claude/{agents,commands,skills}` symlinks resolve; required
  commands adopt `.agents/agents/team-lead.md` with `disable-model-invocation: true`; agent frontmatter, tools,
  `skills:`, handles, and coordination rules validate per
  [.agents/README.md](../../../../.agents/README.md#agent-definition-conventions); prompt/command ceilings
  (`agent-prompt-size`; `command-size`) have N/N+1 boundary tests; templates and static gate-preservation tests assert
  required sections, unchanged `TEMPLATE_SECTIONS`, state/approval values, and gate-edge markers; vendored skills,
  `LICENSE`, `README.md`, and `skills-lock.json` validate schema, shared commit, computed hashes, and pinned commit in
  `.agents/skills/README.md` and `docs/agent-teams.md`; `.claude/settings.json` has exactly the required `env`
  keys/values; scratch entries stay ignored without unignore negations; the local project skill is allowlisted with
  required references and size ceilings.
- Agent pipeline verification: verify the frozen manifest (stated base, exclusions, tracked/cached/untracked), scoped
  diff including frozen untracked content, deletion/rename hunks or coverage evidence plus `evidence/removed/<path>`,
  PASS content hashes, `jq`/`check:md`/`check:agents` per change class, smoke pass or explicit user waiver, and Repo
  Map/Definition of Done; rules live in
  [.agents/README.md](../../../../.agents/README.md#frozen-evidence-and-delta-re-verification) and
  [.agents/README.md](../../../../.agents/README.md#verification-matrix).

## Smoke and waiver

Smoke-test `/team`, `/team-discuss`, the user design gate (clarification, approval, changes-requested, stop, reuse,
mid-build re-gate, and mismatch reset), named-agent delegation, and teammate spawning in an interactive Claude Code
session. Task tools and spawning do not run headless; record smoke as `manual/unverified (pending)`, never a pass. For
pipeline or gate changes, interactive smoke must pass before commit, push, merge, or PR, or the user must explicitly
accept unverified smoke recorded in `run.md`/`release.md`; otherwise the release is blocked. Enumerated smoke cases and
the headless smoke gate live in [.agents/README.md](../../../../.agents/README.md#headless-smoke-gate).
