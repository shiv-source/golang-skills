# Verification

Owns change-class verification matrix, commands, manual checks, fixtures, smoke/waiver rules. Pipeline
roles/gates/frozen evidence/delta rules: [.agents/README.md](../../../../.agents/README.md); walkthroughs:
[docs/agent-teams.md](../../../../docs/agent-teams.md); boundaries:
[docs/skill-architecture.md](../../../../docs/skill-architecture.md).

## Change-class verification matrix

`.github/workflows/markdown.yml` runs Markdown checks on push/PR; Go contract/fixture checks are manual. Record exact
commands/results; claims name command/result; manual checks stated.

Mandatory baseline for every change:

- **Scope/manifest:** `git status --porcelain=v1`, `git diff --name-status <base>` (plus `--cached` when staged), and
  `git ls-files --others --exclude-standard`; compare ownership map and working tree.
- **Whitespace:** `git diff --check <base>` (base) plus an untracked trailing-whitespace check over
  `git ls-files --others --exclude-standard` (e.g.
  `git ls-files --others --exclude-standard -z | xargs -0 grep -n '[[:blank:]]$'`; exit 1 = none).
- **JSON:** `jq empty .claude/settings.json` and `jq empty skills-lock.json` when `.agents/**`, `.claude/**`,
  `docs/agent-teams.md`, or any JSON changes.
- **Markdown:** `npm run check:md` for `skills/**`/`docs/**` or `tools/markdown_policy/**`; `.github/**`:
  `npx prettier --check .github`.
- **Agent assets:** `npm run check:agents` whenever `.agents/**`, `.claude/**`, `docs/agent-teams.md`, `tools/**`, or
  `scripts/**` changes.

Class-specific first-round checks:

- **Pipeline docs/agent assets:** baseline + `check:md` + `check:agents` + read-only
  `npx skills list`/`npx skills check` for `.agents/`/`.claude/`/`docs/agent-teams.md` changes + static gate tests +
  smoke/waiver below.
- **Skill content:** baseline; `check:md` (core, package, and both migration skills' policy checks); `check:agents` only
  if pipeline/assets also touched; manual review: ownership, version claims, changed examples, source accuracy, Go/Echo
  migration coverage; Go fixtures for changed examples; Echo/Cobra/go-jose per changed package; Go/Echo migration
  `After` examples compile on their destination stacks.
- **Validator/tooling:** baseline; `check:md` (always for `tools/markdown_policy/**`); `check:agents` (validator +
  tests); new-test coverage (positive/negative cases, budget boundaries).

`npx skills` run manually or by agents is read-only (`list`, `check`); the scheduled refresh workflow owns mutation. Run
them where required (`.agents/`/`.claude/`/`docs/agent-teams.md` or vendored skill/lock changes). Use scoped `rg`
(`-l`/counts; exclude `.agents/runs/**` and vendor unless scoped), record summary counts/matches, not dumps; no
duplicate `git status` snapshots.

## Commands

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run check:md
git diff --check main
```

Run from repository root. `npm run check:md` runs Prettier, markdownlint, the Python policy checker, and policy unit
tests. Compare against base; `main...HEAD` is committed history only.

`npm run check:agents` runs Prettier on authored `.agents` Markdown (including the project skill),
`docs/agent-teams.md`, and `scripts/` JS, validates agent assets and project-skill allowlisting/size ceilings, and runs
unit tests under `tools/check_agent_assets/tests/` (ceiling/static-gate) and `scripts/refresh-skills.test.mjs`. Exact
rules: [.agents/README.md](../../../../.agents/README.md#agent-definition-conventions).

## Skill and asset checks

- `npm run check:md` enforces core `golang` via `tools/markdown_policy`: `SKILL.md` routes 34 entries; 21 hubs route 86
  leaves once; entry/leaf/catalog heading order, `**Version:**`, 1–2 `Related references`, and `Bad to good`
  required/allowed set; inspect routes.
- `tools/markdown_policy` mechanically validates package skills: `SKILL.md` frontmatter/triggers, flat references routed
  once, pinned headings, budgets, related references/sources, and `Bad to good` (Echo/go-jose) or `Common mistakes`
  (Cobra). Semantic accuracy, version claims, deprecated-API exclusion manual; no Echo v4 or SSE/WebSocket.
- `tools/markdown_policy` mechanically validates both migration skills by config: shared
  headings/budgets/`Before and after`; Go hops adjacent `go-1.<N>-to-1.<N+1>`, Echo hops adjacent `echo-v<N>-to-v<N+1>`
  (first `echo-v4-to-v5`); `SKILL.md` routes `workflow.md` and each hop `index.md` once, no cross-hop route; hop indexes
  route required artifacts (`coverage.md`, `checklist.md`, required leaves) and theme leaves once; Echo migration exempt
  from package checks/budgets. Manual review: source accuracy, deprecation exclusion (v4 never recommended),
  coverage-ledger completeness/classes/no-action evidence, stepwise refusal, Echo Go 1.27.x precondition/delegation,
  standalone use.
- Each skill installs and links alone; relative links and anchors resolve; no `TODO` or placeholder content.
- Lint uses golangci-lint v2 (`version: "2"`). Markdown/Python policy checks run via `npm run check:md` and
  `.github/workflows/markdown.yml`.
- Review changed Go guidance against Go 1.27.x docs/release notes and the owning guide; run fixtures for changed
  complete examples.
- Go examples compile under Go 1.27.x and gofmt/lint-clean. Run core/`jose-v1` fixtures (`test -z "$(gofmt -l .)"`,
  `go vet ./...`, `go test -count=1 -race ./...`, `go mod tidy -diff`, `golangci-lint run ./...`) and Echo/Cobra
  (`go test -mod=readonly ./...`); fixture paths: [docs/agent-teams.md](../../../../docs/agent-teams.md). `jose-v1` pins
  Go 1.27.x (>=go1.27.5), go-jose v4.1.9+; confirm no deprecated root `ParseSigned`/`ParseEncrypted` and non-deprecated
  `jwt` APIs. Ignored `.plans/fixtures/`; missing fixture/toolchain reported not run, not passed.
- Migration `After` examples compile under each hop destination stack: Go `go1.26.12` (`go-1.25-to-1.26`), `go1.27.5`
  (`go-1.26-to-1.27`), Echo Go 1.27.5 + Echo v5.5.0 (`echo-v4-to-v5`), per-hop fixtures under ignored `.plans/fixtures/`
  (`gofmt`, `go vet`, `go test` as applicable); missing fixture/toolchain reported not run, not passed. Manual evidence
  compares Go `coverage.md` with release-note/deprecation/GODEBUG sources and Echo `coverage.md` with `API_CHANGES_V5`,
  v5.5.0 CHANGELOG/source/docs, and v4 source; route-load/removed-rule reports reviewed.
- Agent team assets: `npm run check:agents` passes — symlinks, required commands adopt `team-lead.md` with
  `disable-model-invocation: true`, role frontmatter/tools/`skills:`/handles/coordination, prompt/command ceilings
  (N/N+1 boundary tests), static gate tests (`TEMPLATE_SECTIONS`, state/approval values, gate-edge markers), vendored
  skill/lock schema/hashes/pinned commit, `.claude/settings.json` exact `env`, ignored scratch, and project-skill
  allowlist/references/size ceilings per
  [.agents/README.md](../../../../.agents/README.md#agent-definition-conventions).
- Agent pipeline verification: frozen manifest (base, exclusions, tracked/cached/untracked), scoped diff incl. frozen
  untracked, deletion/rename hunks or `evidence/removed/<path>`, PASS hashes, `jq`/`check:md`/`check:agents` per change
  class, smoke pass/waiver, Repo Map/Definition of Done; rules in
  [.agents/README.md](../../../../.agents/README.md#frozen-evidence-and-delta-re-verification) and
  [.agents/README.md](../../../../.agents/README.md#verification-matrix).

## Smoke and waiver

Smoke-test `/team`, `/team-discuss`, user design gate (clarification, approval, changes-requested, stop, reuse,
mid-build re-gate, mismatch reset), named-agent delegation, teammate spawning in interactive Claude Code. Task
tools/spawning do not run headless; record smoke `manual/unverified (pending)`, never a pass. Pipeline/gate changes need
interactive smoke pass before commit/push/merge/PR or explicit acceptance in `run.md`/`release.md`; else release
blocked. Enumerated cases/headless smoke gate: [.agents/README.md](../../../../.agents/README.md#headless-smoke-gate).
