# Repository operations

Owns docs/plans, Repo Map sync, Markdown/CI tooling, agent-asset/project-skill maintenance, release checks. Pipeline
gates, roles, risk tiers, handoffs, frozen evidence: [.agents/README.md](../../../../.agents/README.md),
[docs/agent-teams.md](../../../../docs/agent-teams.md); commands/change classes: [verification.md](verification.md);
core/package boundaries: [docs/skill-architecture.md](../../../../docs/skill-architecture.md).

## Docs and plans

- **Document owners.** Index: [docs/index.md](../../../../docs/index.md); overview: [README.md](../../../../README.md);
  workflow: [CONTRIBUTING.md](../../../../CONTRIBUTING.md); contract: [AGENTS.md](../../../../AGENTS.md); security:
  [SECURITY.md](../../../../SECURITY.md); playbook: [docs/agent-teams.md](../../../../docs/agent-teams.md); family
  layout: [docs/skill-architecture.md](../../../../docs/skill-architecture.md); tools:
  [docs/tools.md](../../../../docs/tools.md); Markdown standard:
  [docs/design/markdown-formatting.md](../../../../docs/design/markdown-formatting.md). Keep current; update
  `docs/index.md` for added/moved/retired `docs/` files.
- **Local plans.** `.plans/YYYY-MM-DD-NNN-<slug>.md`, git-ignored and never linked from tracked docs.
- **Agent pipeline runs.** `.agents-runs/YYYY-MM-DD-NNN-<slug>/`, git-ignored and never committed or linked from tracked
  docs.

## Repo Map

`AGENTS.md` owns the compact `## Repo Map` and its same-change rule for added, moved, or retired top-level assets. Keep
it to top-level dirs/key files; guide/hop detail lives in `SKILL.md` routes and
[docs/index.md](../../../../docs/index.md), not the map; scratch stays listed only as scratch. Project skills under
`.agents/skills/` (`golang-skills-maintainer`, `git-workflow`) are top-level assets; vendored folders stay grouped as
`.agents/skills/<name>/**`. Product migration `SKILL.md` files are top-level assets; hop directories/leaves stay in
route tables, not the map.

### Adding a migration hop

1. Add one adjacent hop under `skills/golang-migration/references/hops/go-1.<N>-to-1.<N+1>/` (Go) or
   `skills/golang-echo-migration/references/hops/echo-v<N>-to-v<N+1>/` (Echo) with the per-skill required leaves,
   artifacts, headings, budgets, target stack, and source evidence from [skill-authoring.md](skill-authoring.md) and
   [docs/skill-architecture.md](../../../../docs/skill-architecture.md); leave earlier hops unchanged except errata.
2. Route it once from that skill's `SKILL.md`; never add a direct cross-minor Go route or non-adjacent Echo route; never
   combine Go/Echo hops.
3. Update the map only for top-level asset changes; sync overview docs and run [verification.md](verification.md).

## Markdown and CI tooling

- [docs/design/markdown-formatting.md](../../../../docs/design/markdown-formatting.md) owns the Markdown formatting
  standard and rollout. Prettier, markdownlint, and Python policy configuration live in `.prettierrc.json`,
  `.prettierignore`, `.markdownlint-cli2.jsonc`, `package.json`, and `tools/markdown_policy/`.
- `.github/workflows/markdown.yml` runs Markdown checks on push/PR; `npm run check:md` runs Prettier, markdownlint,
  policy checks/tests; commands/change classes: [verification.md](verification.md). Authored `.agents/` Markdown is
  Prettier-checked; vendored folders excluded.
- **Vendored skill refresh.** `.github/workflows/refresh-skills.yml` (Sundays 02:00 UTC, `workflow_dispatch`) skips
  while a `chore/refresh-skills` PR is open; else updates via pinned `npx skills`, validates with
  `tools/refresh-skills/cli.ts`, and opens a ready/draft PR with `github.token`; guard failures abort. Full CI is manual
  on bot PRs; Actions PR creation must be enabled. Update flow:
  [.agents/skills/README.md](../../../../.agents/skills/README.md#updating).
- **Skill upgrades.** Monthly 15th/16th 03:00 UTC; root lock `golang-lock.json`, static schema
  `schema/golang-lock.schema.json`, guards: `tools/skill-upgrades/cli.ts`; setup:
  [README](../../../../skill-upgrades/README.md).
- **PR labels and assignment.** `.github/workflows/label-pr.yml` resyncs `.github/labeler.yml` area labels (`golang`,
  `golang-echo`, `golang-cobra`, `golang-jose`, `golang-migration`, `golang-echo-migration`, `docs`, `agents`, `ci`,
  `tooling`, `deps`); `assign-pr.yml` assigns authors on open/reopen, preserving assignees. Fork/Dependabot PRs skip;
  verify with `gh pr view --json labels,assignees`.
- **Issue labels and templates.** Issue forms auto-label `bug`, `enhancement`, `question`, or `security`;
  `.github/workflows/label-issue.yml` maps `Affected area`, `Change family`, or `Skill` to area labels. PR/issue
  templates sit outside `check:md`; run `npx prettier --check .github`. Security per `SECURITY.md`.

## Agent assets and project skills

- Canonical agent assets live under `.agents/`: roles in `.agents/agents/`, commands in `.agents/commands/`, templates
  in `.agents/templates/`, skills in `.agents/skills/`, and the stage/handoff contract in `.agents/README.md`.
  `.claude/agents`, `.claude/commands`, and `.claude/skills` are symlinks to the canonical directories;
  `.claude/settings.json` enables agent teams and task tools. Layout and conventions are owned by
  [.agents/README.md](../../../../.agents/README.md#agent-definition-conventions).
- **Project skills vs vendored skills.** Project skills `.agents/skills/golang-skills-maintainer/`
  (authoring/verification/repo ops) and `.agents/skills/git-workflow/` (Git workflow) each route `SKILL.md` to
  `references/`, via `.claude/skills`; not vendored, absent from `skills-lock.json`, never updated by `npx skills`, not
  assigned via `skills:`; role prompts link them. Four vendored obra/superpowers skills stay pinned in
  `skills-lock.json`, unmodified, assigned via `skills:`.
  [.agents/skills/README.md](../../../../.agents/skills/README.md) owns provenance, MIT attribution, overrides, and
  update flow; validate with `npm run check:agents` and read-only `npx skills list`/`check`.
  [docs/skill-architecture.md](../../../../docs/skill-architecture.md) owns core/package boundaries.
- **Vendored skills policy.** Do not modify or review third-party vendored skills under `.agents/skills/<name>/**`
  (content, scripts, upstream fidelity, overrides, or security) in pull requests or audits; they are
  upstream-maintained. Review PR-authored files and integration metadata (lock entries, symlinks, and `skills:` wiring)
  instead.
- **Agent run process.** Use the pipeline for team runs and design-only `/team-discuss` runs; qualifying
  Small/sequential `/team` work skips the run, but the lead confirms intended tracked edits with the user first.
  Presets, gates, handoffs, smoke, and ownership live in `.agents/README.md` and `docs/agent-teams.md`; link from roles,
  commands, and templates instead of copying rules. When changing `.agents/**`, `.claude/**`, `docs/agent-teams.md`, or
  `tools/**`, keep roles, commands, templates, settings, symlinks, docs, and validator tests aligned; run
  `npm run check:agents` and record results. List roles with `ls .claude/agents/` or ask Claude; `/agents` was removed.
- **Tool support.** Only Claude Code is wired now. Adding another tool's agent directory is future work and requires its
  own format and symlink compatibility check; see [docs/agent-teams.md](../../../../docs/agent-teams.md).

## Release checks

- `AGENTS.md` `## Repo Map` and `## Definition of Done` are current; documentation owners reflect the change.
- Exact commands/results are recorded and change-class checks complete per [verification.md](verification.md).
- Pipeline/gate changes have an interactive smoke pass or explicit user acceptance of unverified smoke recorded in
  `run.md`/`release.md`; otherwise release is blocked. Headless smoke stays `manual/unverified (pending)`.
- The working tree is clean apart from ignored local scratch; nothing under `.agents-runs/`, `.plans/`, `.superpowers/`,
  or `.playwright-mcp/` is committed.
