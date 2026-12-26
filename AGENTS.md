# AGENTS.md

Operating contract for agents and contributors. `AGENTS.md` owns repository policy and always-on invariants; the project
skill [`.agents/skills/golang-skills-maintainer/`](.agents/skills/golang-skills-maintainer/SKILL.md) owns maintainer
procedure; [docs/skill-architecture.md](docs/skill-architecture.md) owns core/package boundaries;
[.agents/README.md](.agents/README.md) owns pipeline gates. A product skill's `SKILL.md` owns its domain on conflict;
this file owns repository policy.

## Project Overview

Reusable agent skills for Go 1.27.x, maintained as their own repository so Go guidance, modernization, framework skills,
and package catalog evolve independently. The core `golang` skill owns the Go language, stdlib, and cross-cutting best
practices; third-party guidance lives in `skills/golang-<package>/` skills; see
[docs/skill-architecture.md](docs/skill-architecture.md).

| Skill | Owns | Shape |
| --- | --- | --- |
| `golang` | Go 1.27 code, review, stdlib HTTP, configuration, packages, modernization, linting | 34 topic entries under `guides/<topic>/<topic>.md`; 21 hubs route 84 sibling guides (including `modern-go.md`, `popular-libraries.md`) |
| `golang-echo` | Echo v5 services, routing, requests, responses/pagination, templates, cookies, middleware, redirects/Auto TLS/Gzip, operations, tests | Thirteen flat references; requires `golang` skill |
| `golang-cobra` | Cobra CLIs, flags/Viper, completion/docs, CLI UX, tests | Five flat references; requires `golang` skill |
| `golang-jose` | go-jose v4.1.9+ JOSE (JWS/JWE/JWK), JWT, key handling, hardening, tests | Two flat references; requires `golang` skill |

- **Owner:** `shiv-source`. **License:** MIT (`LICENSE`).
- **Security:** read [SECURITY.md](SECURITY.md) before changing the trust model.
- The frontend and documentation skills live in the separate `shiv-source/agent-skills` repository.

## Repo Map

```text
skills/golang/SKILL.md                    # Go 1.27 router; guides/: 34 entries (21 hubs, 84 leaves)
skills/golang-echo/SKILL.md               # Echo v5.5 router; 13 flat references
skills/golang-cobra/SKILL.md              # Cobra v1.10 router; 5 flat references
skills/golang-jose/SKILL.md               # go-jose v4.1.9 router; 2 flat references
README.md, CONTRIBUTING.md, AGENTS.md, SECURITY.md, LICENSE  # overview, workflow, contract, trust, MIT
docs/index.md                             # doc map; docs/agent-teams.md, docs/skill-architecture.md, docs/design/
.agents/README.md                         # pipeline contract; .agents/{agents,commands,templates}/*.md
.agents/skills/README.md                  # vendor provenance, overrides, update flow, vendored vs project
.agents/skills/<name>/**                  # four vendored upstream skill folders
.agents/skills/golang-skills-maintainer/  # local project skill: SKILL.md + three references
.claude/{agents,commands,skills}          # symlinks to ../.agents/...; .claude/settings.json
skills-lock.json                          # vendored commit, hashes
package.json, package-lock.json, .npmrc, .nvmrc, .prettierrc.json, .prettierignore, .markdownlint-cli2.jsonc
tools/__init__.py, tools/{markdown_policy,check_agent_assets}/  # Python tooling and tests
.github/labeler.yml, .github/workflows/   # PR and Markdown CI
.agents/runs/, .plans/, .superpowers/, .playwright-mcp/  # ignored local scratch
```

Keep this map synchronized: update it in the same change for added, moved, or retired top-level skill directories,
agent/pipeline assets, or tracked documents. Leaf detail: `SKILL.md` routes and [docs/index.md](docs/index.md).

## Hard rules

- **Change discipline and single source of truth:** read the owning `SKILL.md` and routed references (or owning doc)
  before editing; preserve existing work and investigate before changing or deleting; replace stale guidance in place
  and never append a second version; put each rule in its owning file and link from elsewhere.
  Never place secrets, tokens, personal data, or private URLs in a skill, example, or commit; use `<redacted>` in
  examples.
- **Go and stack:** Go 1.27.x only; no Go 1.26 compatibility. Prefer stdlib; otherwise a maintained, well-reputed
  package over reinventing, never a dependency for a trivial helper. New projects default to Echo v5.5 (web), Cobra
  v1.10 (CLI), Viper (configuration); follow an existing repository choice; never add a second framework for the same
  job. Lint targets golangci-lint v2 only (`version: "2"`).
- **Package boundary:** core `golang` stays package-agnostic; third-party guidance lives in `skills/golang-<package>/`.
  Boundary checks live in [docs/skill-architecture.md](docs/skill-architecture.md); the product content
  contract lives in [references/skill-authoring.md](.agents/skills/golang-skills-maintainer/references/skill-authoring.md).
- **Scratch and assets:** local scratch is git-ignored; never commit (see Git) or link it from tracked docs.
  Vendored skills under `.agents/skills/<name>/**` are upstream-maintained: never modify or review them; review authored
  files and metadata.
- **Agent teams:** only `team-lead` talks to the user and invokes `AskUserQuestion`; teammates route questions to
  `main`. `/team-discuss` is design-only; `/team` requires user clarification and explicit design approval before build
  tasks, build authors, tracked edits, commits, or pushes. Writers and `repo-steward` never commit, push, merge, rewrite
  history, or run destructive Git; `verifier` runs read-only checks.

## Where rules live

| Topic | Owner |
| --- | --- |
| Product skill contract and Go content | [golang-skills-maintainer](.agents/skills/golang-skills-maintainer/SKILL.md) → `references/skill-authoring.md` |
| Verification matrix, commands, fixtures, smoke | `golang-skills-maintainer` → `references/verification.md` |
| Docs/plans, Repo Map, Markdown/CI, agent assets, release | `golang-skills-maintainer` → `references/repo-operations.md` |
| Core/package ownership and boundaries | [docs/skill-architecture.md](docs/skill-architecture.md) |
| Pipeline gates, roles, handoffs, frozen evidence | [.agents/README.md](.agents/README.md), [docs/agent-teams.md](docs/agent-teams.md) |
| Skill provenance, overrides, update flow | [.agents/skills/README.md](.agents/skills/README.md) |
| Docs index, contributor workflow, formatting standard | [docs/index.md](docs/index.md), [CONTRIBUTING.md](CONTRIBUTING.md), [docs/design/markdown-formatting.md](docs/design/markdown-formatting.md) |

Project-skill references live under `.agents/skills/golang-skills-maintainer/references/`. Update the owner and
`docs/index.md` when documents are added, moved, or retired.

## Verification

`.github/workflows/markdown.yml` runs Markdown checks on push/PR; Go contract/fixture checks are manual. Run from repo
root:

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run check:md
git diff --check main
```

`npm run check:md` runs Prettier, markdownlint, the Python policy checker, and the policy unit tests. Compare against the
stated base (`main` or branch base) and check untracked files from `git ls-files --others --exclude-standard`
for trailing whitespace; `main...HEAD` is committed history only.

When changing `.agents/**`, `.claude/**`, `docs/agent-teams.md`, or `tools/check_agent_assets/**`, also run
`npm run check:agents`, `jq empty .claude/settings.json`, and `jq empty skills-lock.json`; record scope manifest
(`git status --porcelain=v1`, `git diff --name-status <base>`, cached diff, `git ls-files --others --exclude-standard`).

A verification claim names the command and its observed result; if no command exists, say it was manual. Never run
mutating `npx skills` (`add`, `update`, non-dry-run `install`). Full matrix, manual checks, fixtures, and smoke/waiver
rules:
[references/verification.md](.agents/skills/golang-skills-maintainer/references/verification.md).

## Git

- Branch from `main`; do not use a worktree unless asked.
- Use conventional commit subjects: `feat(golang): ...`, `fix(golang): ...`, `docs: ...`, `refactor(golang): ...`.
- Keep commits focused. Do not commit `.agents/runs/`, `.plans/`, `.playwright-mcp/`, or `.superpowers/`.
- Run `git add`/`git commit` only when the user explicitly asks.
- Never push, merge to `main`, or open a pull request unless explicitly asked.
- Never rewrite published history.

## Definition of Done

- [ ] Routes and guides are consistent and on-demand.
- [ ] Frontmatter, heading order, hub/leaf contracts, budgets, links, and anchors are valid.
- [ ] `Bad to good` appears only where required or allowed; Cobra uses `Common mistakes`; hubs/leaves and framework
      contracts pass.
- [ ] Go examples compile where applicable.
- [ ] `README.md` and contributor contracts reflect the change.
- [ ] `## Repo Map` is synchronized with added, moved, or retired top-level assets.
- [ ] Verification commands and observed results are recorded.
- [ ] The working tree is clean apart from ignored scratch.
