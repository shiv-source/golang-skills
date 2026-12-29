# Contributing

Thanks for helping improve Go Agent Skills. This repository holds version-gated skills for Go 1.27, Echo v5.5, Cobra
v1.10, go-jose v4.1.9+, pgx v5.14.1+ (PostgreSQL 15–19), and stepwise Go and Echo migration workflows. Contributions can
change skill instructions, references, examples, or repository docs.

## Before you start

- Read [README.md](README.md) for the product overview and [AGENTS.md](AGENTS.md) for always-on repository policy, hard
  rules, and the Definition of Done.
- Maintainer procedure lives in the local project skill
  [`golang-skills-maintainer`](.agents/skills/golang-skills-maintainer/SKILL.md): skill authoring and Go content rules
  in [skill-authoring.md](.agents/skills/golang-skills-maintainer/references/skill-authoring.md), verification in
  [verification.md](.agents/skills/golang-skills-maintainer/references/verification.md), and docs/Repo Map/CI/agent
  assets/release in [repo-operations.md](.agents/skills/golang-skills-maintainer/references/repo-operations.md).
  Day-to-day branch, commit, pull-request, review, and recovery procedure lives in the local project skill
  [`git-workflow`](.agents/skills/git-workflow/SKILL.md).
- Read [docs/skill-architecture.md](docs/skill-architecture.md) before adding or changing a package or migration
  skill. Core `golang` stays package-agnostic; third-party guidance lives under `skills/golang-<package>/` and package
  skills such as `golang-pgx` require `golang`; the standalone `golang-migration` and `golang-echo-migration` skills own
  versioned adjacent-hop workflows.
- **Agent skills under `.agents/skills/`:** vendored upstream skills listed in `skills-lock.json` live under
  `.agents/skills/<name>/**`; they are pinned in `skills-lock.json`, kept unmodified, and documented in
  [.agents/skills/README.md](.agents/skills/README.md) for provenance, overrides, and the update flow. The local
  project skills `golang-skills-maintainer` and `git-workflow` are authored in this repository, not vendored, and not
  in `skills-lock.json`. Do not edit vendored files by hand.
- Open an issue using a template (bug or incorrect guidance, feature or new skill, or usage question) to discuss larger
  changes before writing code or docs. Report vulnerabilities through the security form described in
  [SECURITY.md](SECURITY.md).

## Quick start

The contribution loop:

```mermaid
flowchart LR
  branch["Branch from origin/main"] --> edit["Edit skill or docs"]
  edit --> check["Run change-class checks"]
  check -->|fail| edit
  check -->|pass| commit["Commit with body and evidence"]
  commit --> pr["Open pull request"]
```

1. **Branch from latest `main`:**

   ```bash
   git fetch origin main
   git switch -c feat/<short-description> origin/main
   ```

   Never commit on `main`. Use `feat/`, `fix/`, `docs/`, `refactor/`, or `chore/` to match the change.

2. **Install tools** (Node.js 22.20+ is required by `package.json`; `.nvmrc` pins 26.15 for local development and CI):

   ```bash
   npm ci --ignore-scripts --no-audit --no-fund
   ```

3. **Make a focused change** following the conventions below and in
   [skill-authoring.md](.agents/skills/golang-skills-maintainer/references/skill-authoring.md).

4. **Run the checks for what you changed** (see [Verify](#verify)).

5. **Commit and open a pull request** with a conventional subject, a body explaining why and what changed, and the
   exact verification commands and results. Use the
   [pull request template](.github/pull_request_template.md).

## Skill and docs conventions

- **One source of truth:** put a rule in its owner and link from elsewhere instead of copying it. `AGENTS.md`
  `## Hard rules` owns change discipline, secrets, and vendored-asset rules. Update `README.md`, `AGENTS.md`, and
  `CONTRIBUTING.md` when behavior, scope, or repository files change, and keep the `AGENTS.md` Repo Map synchronized as
  described in
  [repo-operations.md](.agents/skills/golang-skills-maintainer/references/repo-operations.md#repo-map).
- **Project prompt examples:** user-facing copy-paste prompts live under `examples/`. Keep
  [examples/README.md](examples/README.md) metadata, installation notes, and prompt version gates synchronized with
  the prompts and skills; prompt files contain only the prompt text, so they intentionally omit a top-level heading.
- **Product skill contract:** [skill-authoring.md](.agents/skills/golang-skills-maintainer/references/skill-authoring.md)
  owns Go 1.27.x-only rules, Echo v5.5.x, Cobra v1.10.x, go-jose v4.1.9+, and pgx v5.14.1+ (PostgreSQL 15–19) floors,
  core/package/migration boundaries (with [docs/skill-architecture.md](docs/skill-architecture.md)), routed `guides/`
  shape and versioned migration hop contracts, budgets, `Bad to good`/`Common mistakes`, `Before and after`, examples,
  lint v2, and the seven skill quality gates.
- **Migration workflows:** `golang-migration` (Go `1.25.x → 1.26.x`, then `1.26.x → 1.27.x`) and
  `golang-echo-migration` (Echo `v4 → v5.5.0`, requiring Go 1.27.x first) are standalone; pgx v4 dependency upgrades
  use upstream's v5 guide rather than a migration skill. Ownership and hop layouts live in
  [docs/skill-architecture.md](docs/skill-architecture.md), contracts in
  [skill-authoring.md](.agents/skills/golang-skills-maintainer/references/skill-authoring.md), and hop addition in
  [repo-operations.md](.agents/skills/golang-skills-maintainer/references/repo-operations.md#adding-a-migration-hop).
- **Repository changes:** [repo-operations.md](.agents/skills/golang-skills-maintainer/references/repo-operations.md)
  owns docs and plans, Repo Map sync, Markdown/CI tooling, agent assets, the project skills, and release checks.
  Pipeline gates and roles live in [.agents/README.md](.agents/README.md) and
  [docs/agent-teams.md](docs/agent-teams.md).
- **Larger or parallel changes:** use the agent team described in [docs/agent-teams.md](docs/agent-teams.md). Run
  `/team-discuss <idea>` for a design-only conversation that stops at an approved design, and `/team <task>` for a team
  run that requires user clarification and explicit design approval before building. Pipeline runs live under ignored
  `.agents-runs/`.

## Verify

Run the checks from the repository root and report exact commands with observed results:

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run check:md
npm run check:agents   # when changing .agents/**, .claude/**, docs/agent-teams.md, tools/**, package*.json, or tsconfig.json
bash -n scripts/release.sh && shellcheck scripts/release.sh && npm run test:release   # when release script/Makefile/workflow changes
npx tsx tools/skill-upgrades/cli.ts validate --lock golang-lock.json   # when the lock changes
jq empty .claude/settings.json skills-lock.json golang-lock.json schema/golang-lock.schema.json   # when agent assets, scaffold, or JSON change
npx prettier --check .github   # when .github/** changes
actionlint .github/workflows/*.yml   # when workflow YAML changes
git diff --check main
```

The full change-class verification matrix, manual skill checks, Go fixture runs (`gofmt`, `go vet`, `go test`,
`golangci-lint`), interactive smoke requirements, and waiver rules live in
[verification.md](.agents/skills/golang-skills-maintainer/references/verification.md). Scheduled skill-upgrade
automation, the upgrade lock, and local dry-run commands live in
[skill-upgrades/README.md](skill-upgrades/README.md). Go migration `After` examples compile under
`go1.26.12`/`go1.27.5`; Echo migration `After` examples compile under Go 1.27.5 + Echo v5.5.0. If a check was manual,
say so.

## Labels and assignment

Same-repository pull requests are automatically labeled from changed paths and assigned to their author. Fork and
Dependabot pull requests are skipped and handled manually by maintainers. Issue forms apply a type label (`bug`,
`enhancement`, `question`, or `security`), and the issue label workflow adds the matching area label for mapped area,
family, or skill selections. All repository workflows except read-only Markdown checks and pull-request path labeling
are guarded to run only in `shiv-source/golang-skills`, so fork copies skip the rest. Mapping rules, label names, and
verification steps live in
[repo-operations.md](.agents/skills/golang-skills-maintainer/references/repo-operations.md#markdown-and-ci-tooling).

## What not to commit

`.agents-runs/`, `.plans/`, `.superpowers/`, and `.playwright-mcp/` are local scratch and are ignored. Never commit
local plans, evidence, pipeline runs, or generated tool output. See the
[`git-workflow` skill](.agents/skills/git-workflow/SKILL.md) and
[repo-operations.md](.agents/skills/golang-skills-maintainer/references/repo-operations.md#docs-and-plans).

## Security and license

Report security issues by creating a GitHub issue as described in [SECURITY.md](SECURITY.md). Contributions are part of
this [MIT License](LICENSE) repository.
