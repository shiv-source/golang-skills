# Verification

Owns change-class verification matrix, commands, manual checks, fixtures, smoke rules. Pipeline roles/gates/frozen
evidence/delta: [.agents/README.md](../../../../.agents/README.md); walkthroughs:
[docs/agent-teams.md](../../../../docs/agent-teams.md); boundaries:
[docs/skill-architecture.md](../../../../docs/skill-architecture.md).

## Change-class verification matrix

`.github/workflows/markdown.yml` runs Markdown checks on push/PR; Go checks are manual. Name exact commands/results;
state manual checks.

Mandatory baseline per change:

- **Scope/manifest:** `git status --porcelain=v1`, `git diff --name-status <base>` (`--cached` staged),
  `git ls-files --others --exclude-standard`; compare ownership map/tree.
- **Whitespace:** `git diff --check <base>` (base) plus an untracked trailing-whitespace check over
  `git ls-files --others --exclude-standard` (e.g.
  `git ls-files --others --exclude-standard -z | xargs -0 grep -n '[[:blank:]]$'`; exit 1 = none).
- **JSON:** `jq empty` for `.claude/settings.json`, `skills-lock.json`, `golang-lock.json`,
  `schema/golang-lock.schema.json` when `.agents/**`, `.claude/**`, `docs/agent-teams.md`, or JSON changes.
- **Markdown:** `npm run check:md` for `skills/**`, `docs/**`, `skill-upgrades/**`, `.github/**`, or
  `tools/markdown_policy/**`; Prettier checks JSON/Markdown/YAML globs (`package.json`); workflow YAML:
  `actionlint .github/workflows/*.yml`.
- **Agent assets:** `npm run check:agents` for `.agents/**`, `.claude/**`, `docs/agent-teams.md`, `tools/**`,
  `package*.json`, or `tsconfig.json` changes.

Class-specific first-round checks:

- **Pipeline docs/agent assets:** baseline + `check:md` + `check:agents` + read-only `npx skills list`/`check` (when
  `.agents/`/`.claude/`/`docs/agent-teams.md` change) + static gate tests + smoke/waiver below.
- **Skill content:** baseline; `check:md` (core, package, and both migration skills' policy checks); `check:agents` only
  if pipeline/assets also touched; manual review: ownership, version claims, changed examples, source accuracy, Go/Echo
  migration coverage; Go fixtures for changed examples; Echo/Cobra/go-jose/pgx per changed package (pgx PostgreSQL 15–19
  integration or not run); Go/Echo migration `After` examples compile on their destination stacks.
- **Validator/tooling:** baseline; `check:md` (always for `tools/markdown_policy/**`); `check:agents` (validator +
  tests); new-test coverage (positive/negative, boundaries).

`npx skills` is read-only (`list`/`check`); scheduled refresh owns mutation. Use scoped `rg` (`-l`/counts; exclude
`.agents-runs/**` and unscoped vendor), record counts/matches; no duplicate `git status` snapshots.

## Commands

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run check:md
npm run check:agents
npm run test:release
npx tsx tools/skill-upgrades/cli.ts validate --lock golang-lock.json
bash -n scripts/release.sh && shellcheck scripts/release.sh
actionlint .github/workflows/*.yml
git diff --check main
```

Run from repo root; compare to base (`main...HEAD` committed history only). `check:md` runs Prettier, markdownlint,
policy checks/tests; `check:agents` runs Prettier, `typecheck`, asset/ceiling validation, tool tests, lock `validate`;
`test:release` checks release helper, Makefile, workflow SemVer validation. Rules:
[.agents/README.md](../../../../.agents/README.md#agent-definition-conventions).

## Skill and asset checks

- `npm run check:md` enforces core `golang` via `tools/markdown_policy`: `SKILL.md` routes 34 entries; 21 hubs/86 leaves
  once; entry/leaf/catalog heading order, `**Version:**`, 1–2 `Related references`, `Bad to good` required/allowed set;
  inspect routes.
- `tools/markdown_policy` mechanically validates package skills: `SKILL.md` frontmatter/triggers, flat references routed
  once, pinned headings, budgets, related references/sources, `Bad to good` (Echo/go-jose/pgx) or `Common mistakes`
  (Cobra). Semantic accuracy, version claims, deprecated-API exclusion manual; no Echo v4, SSE/WebSocket, or pgx
  v4/v6/migration workflow (pgx v4 upgrades use upstream's v5 guide).
- `tools/markdown_policy` mechanically validates both migration skills by config: shared
  headings/budgets/`Before and after`; Go hops adjacent `go-1.<N>-to-1.<N+1>`, Echo hops adjacent `echo-v<N>-to-v<N+1>`
  (first `echo-v4-to-v5`); `SKILL.md` routes `workflow.md` and each hop `index.md` once, no cross-hop route; hop indexes
  route required artifacts (`coverage.md`, `checklist.md`, required leaves) and theme leaves once; Echo migration exempt
  from package checks/budgets. Manual review: source accuracy, deprecation exclusion (v4 never recommended),
  coverage-ledger completeness/classes/no-action evidence, stepwise refusal, Echo Go 1.27.x precondition/delegation,
  standalone use.
- Each skill installs/links alone; links/anchors resolve; no `TODO`/placeholder.
- Lint: golangci-lint v2 (`version: "2"`). Policy checks: `npm run check:md`, `.github/workflows/markdown.yml`.
- Review changed Go guidance against Go 1.27.x docs/release notes and owning guide; run fixtures for changed complete
  examples.
- Go examples compile under Go 1.27.x and gofmt/lint-clean. Run core/`jose-v1`/`pgx-v1` fixtures
  (`test -z "$(gofmt -l .)"`, `go vet ./...`, `go test -count=1 -race ./...`, `go mod tidy -diff`,
  `golangci-lint run ./...`) and Echo/Cobra (`go test -mod=readonly ./...`) under ignored `.plans/fixtures/`
  (`golang-v3`, `echo-v2`, `cobra-v2`, `jose-v1`, `pgx-v1`). `jose-v1` pins Go 1.27.x (>=go1.27.5), go-jose v4.1.9+;
  confirm no deprecated root `ParseSigned`/`ParseEncrypted` and non-deprecated `jwt` APIs. `pgx-v1` pins Go 1.27.x
  (>=go1.27.5), pgx v5.14.1+, PostgreSQL 15–19; integration uses `PGX_TEST_DATABASE_URL` or is not run. Missing
  fixture/toolchain/database: not run, not passed.
- Migration `After` examples compile under each hop destination stack: Go `go1.26.12` (`go-1.25-to-1.26`), `go1.27.5`
  (`go-1.26-to-1.27`), Echo Go 1.27.5 + Echo v5.5.0 (`echo-v4-to-v5`), per-hop fixtures under ignored `.plans/fixtures/`
  (`gofmt`, `go vet`, `go test` as applicable); missing fixture/toolchain not run, not passed. Manual evidence compares
  Go `coverage.md` with release-note/deprecation/GODEBUG sources and Echo `coverage.md` with `API_CHANGES_V5`, v5.5.0
  CHANGELOG/source/docs, and v4 source; route-load/removed-rule reports reviewed.
- Agent team assets: `npm run check:agents` passes: symlinks, required commands adopt `team-lead.md` with
  `disable-model-invocation: true`, role frontmatter/tools/`skills:`/handles/coordination, prompt/command ceilings
  (N/N+1 boundary tests), static gate tests (`TEMPLATE_SECTIONS`, state/approval values, gate-edge markers), vendored
  skill/lock schema/hashes/pinned commit, `.claude/settings.json` exact `env`, ignored scratch, project-skill
  allowlist/references/size ceilings per
  [.agents/README.md](../../../../.agents/README.md#agent-definition-conventions).
- Agent pipeline verification: frozen manifest (base, exclusions, tracked/cached/untracked), scoped diff incl. frozen
  untracked, deletion/rename hunks or `evidence/removed/<path>`, PASS hashes, `jq`/`check:md`/`check:agents` per change
  class, smoke pass/waiver, Repo Map/Definition of Done; rules in
  [.agents/README.md](../../../../.agents/README.md#frozen-evidence-and-delta-re-verification) and
  [.agents/README.md](../../../../.agents/README.md#verification-matrix).

## Smoke and waiver

Smoke-test `/team`, `/team-discuss`, user design gate (clarification, approval, changes-requested, stop, reuse,
mid-build re-gate, mismatch reset), named-agent delegation and spawning in interactive Claude Code. Headless task
tools/spawning do not run; smoke is `manual/unverified (pending)`, never a pass. Pipeline/gate changes need interactive
smoke pass before commit/push/merge/PR or explicit acceptance in `run.md`/`release.md`; else blocked. Headless gate:
[.agents/README.md](../../../../.agents/README.md#headless-smoke-gate).
