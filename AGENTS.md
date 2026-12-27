# AGENTS.md

`AGENTS.md` owns repository policy and invariants; [project skills](.agents/skills/)
own procedure (Git workflow lives in `git-workflow`); [docs/skill-architecture.md](docs/skill-architecture.md) owns family boundaries;
[.agents/README.md](.agents/README.md) owns pipeline gates. A product skill's `SKILL.md` owns its domain on conflict.

## Project Overview

Go 1.27.x agent skills: core `golang` owns language/stdlib practice, `skills/golang-<package>/` holds third-party
guidance, standalone `golang-migration`/`golang-echo-migration` own versioned Go/Echo upgrades.

| Skill | Owns | Shape |
| --- | --- | --- |
| `golang` | Go 1.27 code, review, stdlib HTTP, config, packages, modernization, linting | 34 `guides/` entries; 21 hubs route 86 leaves (`modern-go.md`, `popular-libraries.md`) |
| `golang-echo` | Echo v5 services, routing, requests, responses/pagination, templates, cookies, middleware, redirects/TLS/Gzip, operations, tests | 14 flat references; requires `golang` |
| `golang-cobra` | Cobra CLIs, flags/Viper, completion/docs, CLI UX, tests | 7 flat references; requires `golang` |
| `golang-jose` | go-jose v4.1.9+ JOSE (JWS/JWE/JWK), JWT, key handling, hardening, tests | 3 flat references; requires `golang` |
| `golang-pgx` | pgx v5.14.1+ PostgreSQL 15–19 connections/pool, query modes, scanning, codecs, transactions/retries, bulk, notifications, TLS, integration tests | 7 flat references; requires `golang` |
| `golang-migration` | Stepwise Go minor upgrades (standalone workflow; no `golang`) | `SKILL.md` + `workflow.md` + 2 hops (`go-1.25-to-1.26`, `go-1.26-to-1.27`; 20 files) |
| `golang-echo-migration` | Echo v4 → v5.5.0 upgrades (standalone workflow; no `golang-echo`/`golang`) | `SKILL.md` + `workflow.md` + 1 hop `echo-v4-to-v5` (12 files incl. routed split leaf) |

- **Owner:** `shiv-source`. **License:** MIT (`LICENSE`).
- **Security:** read [SECURITY.md](SECURITY.md) before changing the trust model.
- Frontend/docs: `shiv-source/agent-skills`.

## Repo Map

```text
skills/golang/SKILL.md                    # Go 1.27 router; 34 guide entries (21 hubs, 86 leaves)
skills/golang-echo/SKILL.md               # Echo v5.5 router; 14 flat references
skills/golang-cobra/SKILL.md              # Cobra v1.10 router; 7 flat references
skills/golang-jose/SKILL.md               # go-jose v4.1.9 router; 3 flat references
skills/golang-pgx/SKILL.md                # pgx v5.14.1 router; 7 flat references
skills/golang-migration/SKILL.md          # Go migration router; 2 hops, 20 files
skills/golang-echo-migration/SKILL.md     # Echo v4→v5.5 router; 1 hop + split leaf, 12 files
README.md, CONTRIBUTING.md, AGENTS.md, SECURITY.md, LICENSE  # overview/workflow/contract/trust/MIT
docs/index.md                             # doc map
.agents/README.md                         # pipeline contract; {agents,commands,templates}/*
.agents/skills/README.md                  # vendor provenance/updates
.agents/skills/<name>/**                  # four vendored skills
.agents/skills/{golang-skills-maintainer,git-workflow}/  # project skills (SKILL.md + refs)
.claude/{agents,commands,skills}          # symlinks to ../.agents/...; settings.json
skills-lock.json                          # vendored commit, hashes
golang-lock.json                          # upgrade lock
schema/                                   # JSON Schema for golang-lock.json
package.json, package-lock.json, tsconfig.json, .npmrc, .nvmrc, .prettierrc.json, .prettierignore, .markdownlint-cli2.jsonc
tools/__init__.py, tools/{markdown_policy,check_agent_assets}/  # Python
tools/{refresh-skills,skill-upgrades}/  # TS
scripts/release.sh                        # manual SemVer tag helper; tag push publishes release
Makefile                                  # release-tag make entry points (major/minor/patch)
.github/   # templates, label/assign/refresh/upgrade/release workflows, CI
skill-upgrades/  # runbook, docs
.agents-runs/, .plans/, .superpowers/, .playwright-mcp/  # ignored local scratch
```

Keep this map synced for added, moved, or retired top-level dirs, pipeline assets, or docs. Leaf
detail: `SKILL.md` routes, [docs/index.md](docs/index.md).

## Hard rules

- **Change discipline and single source of truth:** read owning `SKILL.md`/refs/doc before editing; preserve work;
  investigate before changing/deleting; replace stale guidance, never append a second version; put each rule
  in its owner and link elsewhere. Never place secrets, tokens, personal data, or private URLs in a skill/example/commit;
  use `<redacted>`.
- **Go and stack:** Go 1.27.x only; no 1.26 compatibility. Prefer stdlib; else maintained, reputable packages over
  reinventing; never a dependency for a trivial helper. Defaults: Echo v5.5 (web), Cobra v1.10 (CLI), Viper (config),
  pgx v5.14.1+ (PostgreSQL 15–19); follow existing choices; never a second framework. pgx v4 dependency upgrades use
  upstream's v5 guide, not a skill workflow. Lint: golangci-lint v2 only (`version: "2"`). Scoped exceptions:
  `golang-migration` writes hop destinations and shows older Go only as source/removal/replacement (never recommended),
  current guidance in `golang`; `golang-echo-migration` shows v4 only as source/removal/paired-before, targets Go 1.27.x
  + Echo v5.5.0, sends lower Go to `golang-migration`; never combine.
- **Package boundary:** core `golang` stays package-agnostic; third-party guidance lives in `skills/golang-<package>/`;
  migration skills are standalone versioned workflows. Boundaries:
  [architecture](docs/skill-architecture.md); contracts:
  [skill-authoring.md](.agents/skills/golang-skills-maintainer/references/skill-authoring.md).
- **Scratch and assets:** local scratch is git-ignored; never commit (see the [git-workflow skill](.agents/skills/git-workflow/SKILL.md)) or link from tracked docs. Never
  search/change `.agents-runs/` repo-wide; open only a named `.agents-runs/<run>/`. Vendored
  `.agents/skills/<name>/**`: never modify or review; review authored files/metadata.
- **Agent teams:** only `team-lead` talks to the user and invokes `AskUserQuestion`; teammates route questions to
  `main`. `/team-discuss` is design-only; `/team` needs user clarification and design approval before build
  tasks/authors, edits, commits, pushes. Writers/`repo-steward` never commit, push, merge, rewrite history, or run
  destructive Git; `verifier` is read-only.

## Where rules live

| Topic | Owner |
| --- | --- |
| Contracts/Go content | [project skill](.agents/skills/golang-skills-maintainer/SKILL.md) → `references/skill-authoring.md` |
| Verification matrix, commands, fixtures, smoke | project skill → `references/verification.md` |
| Docs/plans, Repo Map, Markdown/CI, agents, release checks | project skill → `references/repo-operations.md` |
| Release guide | [docs/release.md](docs/release.md) |
| Skill-family ownership/boundaries | [docs/skill-architecture.md](docs/skill-architecture.md) |
| Pipeline gates, roles, handoffs, frozen evidence | [.agents/README.md](.agents/README.md), [docs/agent-teams.md](docs/agent-teams.md) |
| Skill provenance, overrides, update flow | [.agents/skills/README.md](.agents/skills/README.md) |
| Git workflow, branches, commits, PRs, recovery | [git-workflow project skill](.agents/skills/git-workflow/SKILL.md) |
| Docs index, contributor workflow, formatting standard | [docs/index.md](docs/index.md), [CONTRIBUTING.md](CONTRIBUTING.md), [docs/design/markdown-formatting.md](docs/design/markdown-formatting.md) |

Project refs: `.agents/skills/{golang-skills-maintainer,git-workflow}/references/`. Update owners and `docs/index.md` for doc changes.

## Verification

`.github/workflows/markdown.yml` runs Markdown checks on push/PR; Go contract/fixture checks are manual. Run from repo
root:

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run check:md
git diff --check main
```

`npm run check:md` runs Prettier, markdownlint, and Python policy checks/tests. Compare against the stated base (`main`
or branch base) and check untracked files (`git ls-files --others --exclude-standard`) for trailing whitespace;
`main...HEAD` is committed history only.

When `.agents/**`, `.claude/**`, `docs/agent-teams.md`, `tools/**`, `package*.json`, or `tsconfig.json` change, run
`npm run check:agents`, `jq empty .claude/settings.json`, and `jq empty skills-lock.json`; record manifest
(`git status --porcelain=v1`, `git diff --name-status <base>`, cached diff, `git ls-files --others --exclude-standard`).

Verification claims name command and observed result; if none, say manual. Never run mutating `npx skills`
locally; only the scheduled refresh workflow may. Full matrix, manual checks, fixtures, smoke/waiver:
[references/verification.md](.agents/skills/golang-skills-maintainer/references/verification.md).

## Definition of Done

- [ ] Routes and guides are consistent and on-demand.
- [ ] Frontmatter, heading order, hub/leaf/hop contracts, budgets, links, anchors are valid.
- [ ] `Bad to good` only where required/allowed; Cobra uses `Common mistakes`; hub/leaf/package/migration
      contracts pass.
- [ ] Go examples compile where applicable.
- [ ] `README.md` and contributor contracts reflect the change.
- [ ] `## Repo Map` reflects added/moved/retired top-level assets.
- [ ] Verification commands and observed results recorded.
- [ ] The working tree is clean apart from ignored scratch.
