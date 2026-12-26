# Verification

Owns the change-class verification matrix, exact commands, manual checks, Go fixture runs, and smoke/waiver rules.
Pipeline roles, gates, frozen evidence, and delta re-verification live in
[.agents/README.md](../../../../.agents/README.md); walkthroughs in
[docs/agent-teams.md](../../../../docs/agent-teams.md); boundary checks in
[docs/skill-architecture.md](../../../../docs/skill-architecture.md).

## Change-class verification matrix

`.github/workflows/markdown.yml` runs the Markdown checks on pushes and pull requests; Go contract and Go fixture checks
remain manual. Record exact commands with observed results; a claim names the command and its observed result, and a
manual check is stated as manual.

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
- **Skill content:** baseline; `check:md`; `check:agents` only if pipeline/assets also touched;
  route/heading/budget/`Bad to good` scans scoped to changed dirs/hubs; Go fixtures for changed examples; Echo/Cobra per
  changed package.
- **Validator/tooling:** baseline; `check:md` (always for `tools/markdown_policy/**`); `check:agents` (validator +
  tests); new-test coverage.

`npx skills` commands are read-only (`list`, `check`); never run mutating `add`, `update`, or non-dry-run `install`. Run
`npx skills list` and `npx skills check` where the matrix requires them (`.agents/`/`.claude/`/`docs/agent-teams.md` or
vendored skill/lock changes). Use scoped `rg` (`-l`/counts; exclude `.agents/runs/**` and vendor unless in scope),
record summary counts/matches rather than broad dumps, and avoid duplicate `git status` snapshots.

## Commands

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run check:md
git diff --check main
```

Run from the repository root. `npm run check:md` runs Prettier, markdownlint, the Python policy checker, and the policy
unit tests in one command so local and CI checks cannot drift. Compare against the stated base; `main...HEAD` covers
only committed history.

`npm run check:agents` runs Prettier on authored `.agents` Markdown (including the local project skill) and
`docs/agent-teams.md`, validates agent assets and local project skill allowlisting/size ceilings, and runs its unit
tests under `tools/check_agent_assets/tests/`, including prompt/command ceiling boundary and static gate-preservation
tests. Exact enforced asset rules live in
[.agents/README.md](../../../../.agents/README.md#agent-definition-conventions).

## Manual skill and asset checks

- Skill structure: `SKILL.md` frontmatter triggers, hub/leaf guide contracts, heading order, character budgets,
  `## Related references` (1–2 relative links), and routing coverage for all three skills.
- `guides/` coverage: `SKILL.md` routes all 33 entries; each of the 21 hubs' `## Route this topic` tables covers every
  sibling guide (82 leaves total) exactly once; every sibling is reachable; leaf links/anchors resolve from their own
  directory.
- `## Bad to good` exists only on required/allowed high-impact `golang` guides and all `golang-echo` refs; Cobra uses
  `## Common mistakes`; it is absent from hubs, catalog guides, `modern-go` leaves, and all other guides.
- Modernization/catalog coverage: `guides/modern-go/modern-go.md` routes all five sibling guides and
  `guides/popular-libraries/popular-libraries.md` routes all six catalog siblings; each leaf is reachable and relative
  references resolve.
- Relative links and anchors resolve; each skill installs and links alone.
- No v4 Echo APIs outside the marked table in `SKILL.md`; no SSE/WebSocket content in `golang-echo`.
- Lint guidance stays on golangci-lint v2 config (`version: "2"`). Markdown formatting runs the tracked
  Prettier/markdownlint/Python checks in `.github/workflows/markdown.yml`.
- Framework contracts: every `golang-echo` and `golang-cobra` reference is routed from its `SKILL.md`, has 1–2
  `## Related references` and `## Sources`; Echo keeps paired `## Bad to good`, Cobra uses `## Common mistakes`.
- Go examples compile under Go 1.27.x and are gofmt/lint-clean under the starter config. Run the core fixture
  (`test -z "$(gofmt -l .)"`, `go vet ./...`, `go test -count=1 -race ./...`, `go mod tidy -diff`,
  `golangci-lint run ./...`) and the Echo/Cobra fixtures (`go test -mod=readonly ./...`); fixture paths live in
  [docs/agent-teams.md](../../../../docs/agent-teams.md). Fixtures live in ignored `.plans/fixtures/`; a missing fixture
  or toolchain is reported as not run, not passed.
- Agent team assets: `npm run check:agents` passes — `.claude/{agents,commands,skills}` symlinks resolve; required
  commands adopt `.agents/agents/team-lead.md` and set `disable-model-invocation: true`; agent frontmatter, tools,
  `skills:`, handles, and coordination rules validate per
  [.agents/README.md](../../../../.agents/README.md#agent-definition-conventions); prompt/command ceilings
  (`agent-prompt-size`; `command-size`) have N/N+1 boundary tests; templates and tracked static gate-preservation tests
  assert required sections, unchanged `TEMPLATE_SECTIONS`, state/approval values, and gate-edge markers; vendored
  skills, `LICENSE`, `README.md`, and `skills-lock.json` validate schema, shared commit, computed hashes, and pinned
  commit in `.agents/skills/README.md` and `docs/agent-teams.md`; `.claude/settings.json` has exactly the required `env`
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
session. Task tools and teammate spawning do not run headless, so record smoke as `manual/unverified (pending)`, never
as a pass. For pipeline or gate changes, interactive smoke must pass before commit, push, merge, or PR, or the user must
explicitly accept unverified smoke recorded in `run.md`/`release.md`; otherwise the release is blocked. Enumerated smoke
cases and the headless smoke gate live in [.agents/README.md](../../../../.agents/README.md#headless-smoke-gate).
