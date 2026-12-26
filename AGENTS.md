# AGENTS.md

Agent/contributor contract. `AGENTS.md` owns repository policy and invariants; the project skill
[`.agents/skills/golang-skills-maintainer/`](.agents/skills/golang-skills-maintainer/SKILL.md) owns maintainer
procedure; [docs/skill-architecture.md](docs/skill-architecture.md) owns skill-family boundaries;
[.agents/README.md](.agents/README.md) owns pipeline gates. A product skill's `SKILL.md` owns its domain on conflict.

## Project Overview

Reusable Go 1.27.x agent skills in their own repository so Go guidance, modernization, framework skills, and package
catalog evolve independently. Core `golang` owns Go language, stdlib, and cross-cutting practices; third-party guidance
lives in `skills/golang-<package>/`.

| Skill | Owns | Shape |
| --- | --- | --- |
| `golang` | Go 1.27 code, review, stdlib HTTP, config, packages, modernization, linting | 34 `guides/<topic>/<topic>.md` entries; 21 hubs route 86 guides (`modern-go.md`, `popular-libraries.md`) |
| `golang-echo` | Echo v5 services, routing, requests, responses/pagination, templates, cookies, middleware, redirects/Auto TLS/Gzip, operations, tests | 13 flat references; requires `golang` |
| `golang-cobra` | Cobra CLIs, flags/Viper, completion/docs, CLI UX, tests | 5 flat references; requires `golang` |
| `golang-jose` | go-jose v4.1.9+ JOSE (JWS/JWE/JWK), JWT, key handling, hardening, tests | 2 flat references; requires `golang` |
| `golang-migration` | Stepwise adjacent Go minor upgrades (standalone versioned workflow, no `golang` requirement) | `workflow.md` + `hops/go-<from>-to-<to>/` (index, coverage, checklist, six leaves) |

- **Owner:** `shiv-source`. **License:** MIT (`LICENSE`).
- **Security:** read [SECURITY.md](SECURITY.md) before changing the trust model.
- Frontend/docs skills live in the separate `shiv-source/agent-skills` repo.

## Repo Map

```text
skills/golang/SKILL.md                    # Go 1.27 router; 34 guide entries (21 hubs, 86 leaves)
skills/golang-echo/SKILL.md               # Echo v5.5 router; 13 flat references
skills/golang-cobra/SKILL.md              # Cobra v1.10 router; 5 flat references
skills/golang-jose/SKILL.md               # go-jose v4.1.9 router; 2 flat references
skills/golang-migration/SKILL.md          # migration router; workflow.md + hop dirs
README.md, CONTRIBUTING.md, AGENTS.md, SECURITY.md, LICENSE  # overview/workflow/contract/trust/MIT
docs/index.md                             # doc map; agent-teams.md, skill-architecture.md, design/
.agents/README.md                         # pipeline contract; {agents,commands,templates}/*.md
.agents/skills/README.md                  # vendor provenance, overrides, updates, vendored/project
.agents/skills/<name>/**                  # four vendored upstream skill folders
.agents/skills/golang-skills-maintainer/  # local project skill: SKILL.md + three references
.claude/{agents,commands,skills}          # symlinks to ../.agents/...; .claude/settings.json
skills-lock.json                          # vendored commit, hashes
package.json, package-lock.json, .npmrc, .nvmrc, .prettierrc.json, .prettierignore, .markdownlint-cli2.jsonc
tools/__init__.py, tools/{markdown_policy,check_agent_assets}/  # Python tooling and tests
.github/labeler.yml, .github/workflows/   # PR and Markdown CI
.agents/runs/, .plans/, .superpowers/, .playwright-mcp/  # ignored local scratch
```

Keep this map synced in the same change for added, moved, or retired top-level skill directories, agent/pipeline
assets, or tracked docs. Leaf detail: `SKILL.md` routes and [docs/index.md](docs/index.md).

## Hard rules

- **Change discipline and single source of truth:** read the owning `SKILL.md`/routed references or doc before editing;
  preserve work and investigate before changing/deleting; replace stale guidance in place, never append a second
  version; put each rule in its owning file and link from elsewhere. Never place secrets, tokens, personal data, or
  private URLs in a skill, example, or commit; use `<redacted>` in examples.
- **Go and stack:** Go 1.27.x only; no Go 1.26 compatibility. Prefer stdlib; else a maintained, well-reputed package
  over reinventing; never a dependency for a trivial helper. Defaults: Echo v5.5 (web), Cobra v1.10 (CLI), Viper
  (configuration); follow existing choices; never a second framework for one job. Lint: golangci-lint v2 only
  (`version: "2"`). Scoped exception: `golang-migration` writes its hop destination version and shows older versions
  only as source/removal/replacement data, never recommended; current-target guidance stays in `golang`.
- **Package boundary:** core `golang` stays package-agnostic; third-party guidance lives in `skills/golang-<package>/`;
  `golang-migration` is standalone. Boundaries:
  [docs/skill-architecture.md](docs/skill-architecture.md); product contract:
  [references/skill-authoring.md](.agents/skills/golang-skills-maintainer/references/skill-authoring.md).
- **Scratch and assets:** local scratch is git-ignored; never commit (see Git) or link from tracked docs. Vendored
  skills under `.agents/skills/<name>/**` are upstream-maintained: never modify or review them; review authored
  files/metadata.
- **Agent teams:** only `team-lead` talks to the user and invokes `AskUserQuestion`; teammates route questions to
  `main`. `/team-discuss` is design-only; `/team` needs user clarification and design approval before build
  tasks/authors, tracked edits, commits, or pushes. Writers/`repo-steward` never commit, push, merge, rewrite history,
  or run destructive Git; `verifier` runs read-only checks.

## Where rules live

| Topic | Owner |
| --- | --- |
| Product/migration contracts, Go content | [golang-skills-maintainer](.agents/skills/golang-skills-maintainer/SKILL.md) → `references/skill-authoring.md` |
| Verification matrix, commands, fixtures, smoke | `golang-skills-maintainer` → `references/verification.md` |
| Docs/plans, Repo Map, Markdown/CI, agent assets, release | `golang-skills-maintainer` → `references/repo-operations.md` |
| Skill-family ownership and boundaries | [docs/skill-architecture.md](docs/skill-architecture.md) |
| Pipeline gates, roles, handoffs, frozen evidence | [.agents/README.md](.agents/README.md), [docs/agent-teams.md](docs/agent-teams.md) |
| Skill provenance, overrides, update flow | [.agents/skills/README.md](.agents/skills/README.md) |
| Docs index, contributor workflow, formatting standard | [docs/index.md](docs/index.md), [CONTRIBUTING.md](CONTRIBUTING.md), [docs/design/markdown-formatting.md](docs/design/markdown-formatting.md) |

Project-skill references live under `.agents/skills/golang-skills-maintainer/references/`. Update the owner and
`docs/index.md` when docs are added, moved, or retired.

## Verification

`.github/workflows/markdown.yml` runs Markdown checks on push/PR; Go contract/fixture checks are manual. Run from repo
root:

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run check:md
git diff --check main
```

`npm run check:md` runs Prettier, markdownlint, Python policy checks, and policy unit tests. Compare against the stated
base (`main` or branch base) and check untracked files from `git ls-files --others --exclude-standard`
for trailing whitespace; `main...HEAD` is committed history only.

When changing `.agents/**`, `.claude/**`, `docs/agent-teams.md`, or `tools/check_agent_assets/**`, also run
`npm run check:agents`, `jq empty .claude/settings.json`, and `jq empty skills-lock.json`; record manifest
(`git status --porcelain=v1`, `git diff --name-status <base>`, cached diff, `git ls-files --others --exclude-standard`).

A verification claim names the command and observed result; if none exists, say manual. Never run mutating
`npx skills` (`add`, `update`, non-dry-run `install`). Full matrix, manual checks, fixtures, smoke/waiver:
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
- [ ] Frontmatter, heading order, hub/leaf/hop contracts, budgets, links, anchors are valid.
- [ ] `Bad to good` appears only where required or allowed; Cobra uses `Common mistakes`; hubs/leaves, package,
      migration contracts pass.
- [ ] Go examples compile where applicable.
- [ ] `README.md` and contributor contracts reflect the change.
- [ ] `## Repo Map` reflects added, moved, or retired top-level assets.
- [ ] Verification commands and observed results are recorded.
- [ ] The working tree is clean apart from ignored scratch.
