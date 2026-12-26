# Repository operations

Owns docs and plans, Repo Map synchronization, Markdown/CI tooling, agent-asset and project-skill maintenance, and
release checks. Pipeline gates, roles, risk tiers, handoffs, and frozen evidence live in
[.agents/README.md](../../../../.agents/README.md) and [docs/agent-teams.md](../../../../docs/agent-teams.md); exact
commands and change classes live in [verification.md](verification.md); core/package boundaries live in
[docs/skill-architecture.md](../../../../docs/skill-architecture.md).

## Docs and plans

- **Document owners.** Documentation index: [docs/index.md](../../../../docs/index.md); product overview:
  [README.md](../../../../README.md); contributor workflow: [CONTRIBUTING.md](../../../../CONTRIBUTING.md);
  agent/repository contract: [AGENTS.md](../../../../AGENTS.md); security: [SECURITY.md](../../../../SECURITY.md);
  agent-team playbook: [docs/agent-teams.md](../../../../docs/agent-teams.md); skill-family ownership and layout:
  [docs/skill-architecture.md](../../../../docs/skill-architecture.md); Markdown formatting standard and rollout:
  [docs/design/markdown-formatting.md](../../../../docs/design/markdown-formatting.md). Keep these files current and
  update `docs/index.md` when a document under `docs/` is added, moved, or retired.
- **Local plans.** `.plans/YYYY-MM-DD-NNN-<slug>.md`, git-ignored and never linked from tracked docs.
- **Agent pipeline runs.** `.agents/runs/YYYY-MM-DD-NNN-<slug>/`, git-ignored and never committed or linked from tracked
  docs.

## Repo Map

`AGENTS.md` owns the compact `## Repo Map` and the rule to update it in the same change for added, moved, or retired
top-level assets. Keep it to top-level directories and key files only; detailed guide and hop coverage lives in the
product `SKILL.md` route tables and [docs/index.md](../../../../docs/index.md), not in the map. Ignored local scratch
stays listed only as scratch. The new local project skill `.agents/skills/golang-skills-maintainer/` is a top-level
asset in the map; vendored skill folders remain grouped as `.agents/skills/<name>/**`. The product
`skills/golang-migration/SKILL.md` is a top-level asset; its hop directories and leaves live in its `SKILL.md` route
table, not the map.

### Adding a migration hop

1. Add one adjacent hop `skills/golang-migration/references/hops/go-<from>-to-<to>/` with the artifacts, headings,
   budgets, and source evidence required by [skill-authoring.md](skill-authoring.md); leave earlier hops unchanged
   except documented errata.
2. Route it once from `skills/golang-migration/SKILL.md`; never add a direct cross-minor route.
3. Update the map only for top-level asset changes; sync overview docs and run [verification.md](verification.md).

## Markdown and CI tooling

- [docs/design/markdown-formatting.md](../../../../docs/design/markdown-formatting.md) owns the Markdown formatting
  standard and rollout. Prettier, markdownlint, and Python policy configuration live in `.prettierrc.json`,
  `.prettierignore`, `.markdownlint-cli2.jsonc`, `package.json`, and `tools/markdown_policy/`.
- `.github/workflows/markdown.yml` runs the Markdown checks on pushes and pull requests. `npm run check:md` runs
  Prettier, markdownlint, the Python policy checker, and the policy unit tests; exact commands and change classes live
  in [verification.md](verification.md). Authored Markdown under `.agents/` (including the project skill and
  `.agents/skills/README.md`) is Prettier-checked; vendored skill folders keep upstream formatting and are excluded.
- **PR labels and assignment.** Same-repository pull requests are labeled from changed paths by
  `.github/workflows/label-pr.yml` using `.github/labeler.yml`; labels are `golang`, `golang-echo`, `golang-cobra`,
  `golang-jose`, `docs`, `agents`, `ci`, `tooling`, and `deps`, resynced on change, and configured labels that no longer
  match are removed. `.github/workflows/assign-pr.yml` auto-assigns same-repository pull requests to their author on
  open/reopen, preserving existing assignees and not re-adding a removed author. Fork and Dependabot pull requests are
  skipped by the `pull_request` guards and labeled and assigned manually. Verify workflow changes by opening or updating
  a same-repository PR and checking `gh pr view --json labels,assignees`; to change the label mapping, update
  `.github/labeler.yml` and keep the list current.

## Agent assets and project skill

- Canonical agent assets live under `.agents/`: roles in `.agents/agents/`, commands in `.agents/commands/`, templates
  in `.agents/templates/`, skills in `.agents/skills/`, and the stage/handoff contract in `.agents/README.md`.
  `.claude/agents`, `.claude/commands`, and `.claude/skills` are symlinks to the canonical directories;
  `.claude/settings.json` enables agent teams and task tools. Layout and conventions are owned by
  [.agents/README.md](../../../../.agents/README.md#agent-definition-conventions).
- **Project skill vs vendored skills.** `.agents/skills/golang-skills-maintainer/` is the local project skill authored
  in this repository: `SKILL.md` plus `references/` for maintainer procedure. It is discovered through the
  `.claude/skills` symlink, is not vendored, is not in `skills-lock.json`, is never updated by `npx skills`, and is not
  assigned through agent `skills:` frontmatter; role prompts point directly to the relevant reference. Four vendored
  skills from obra/superpowers remain pinned in `skills-lock.json`, unmodified, and assigned through agent `skills:`
  frontmatter. [.agents/skills/README.md](../../../../.agents/skills/README.md) owns provenance, MIT license
  attribution, overrides, and the update flow; validate lock and assignment wiring with `npm run check:agents` and
  read-only `npx skills list` / `npx skills check`. [docs/skill-architecture.md](../../../../docs/skill-architecture.md)
  owns the product-skill boundary between core and package skills.
- **Vendored skills policy.** Do not modify or review third-party vendored skills under `.agents/skills/<name>/**`
  (content, scripts, upstream fidelity, overrides, or security) in pull requests or audits; they are upstream-maintained
  and already well used. Review PR-authored files and integration metadata (lock entries, symlinks, and `skills:`
  wiring) instead.
- **Agent run process.** Use the pipeline for team runs and design-only `/team-discuss` runs; qualifying
  Small/sequential `/team` work skips the run, but the lead still confirms intended tracked edits with the user before
  editing. Pipeline presets, gates, handoffs, smoke, and ownership live in `.agents/README.md` and
  `docs/agent-teams.md`; link to those owners from roles, commands, and templates instead of copying rules. When
  changing `.agents/**`, `.claude/**`, `docs/agent-teams.md`, or `tools/check_agent_assets/**`, keep roles, commands,
  templates, settings, symlinks, docs, and validator tests aligned; run `npm run check:agents` and record observed
  results. List role definitions with `ls .claude/agents/` or by asking Claude to list subagents; the `/agents` wizard
  was removed.
- **Tool support.** Only Claude Code is wired now. Adding another tool's agent directory is future work and requires its
  own format and symlink compatibility check; see [docs/agent-teams.md](../../../../docs/agent-teams.md).

## Release checks

- `AGENTS.md` `## Repo Map` and `## Definition of Done` are current; documentation owners reflect the change.
- Exact commands and observed results are recorded, and change-class checks are complete per
  [verification.md](verification.md).
- Pipeline/gate changes have an interactive smoke pass or explicit user acceptance of unverified smoke recorded in
  `run.md`/`release.md`; otherwise release is blocked. Headless smoke stays `manual/unverified (pending)`.
- The working tree is clean apart from ignored local scratch; nothing from `.agents/runs/`, `.plans/`, `.superpowers/`,
  or `.playwright-mcp/` is committed.
