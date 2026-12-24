# AGENTS.md

Operating contract for agents and contributors. When this file conflicts with a
skill's `SKILL.md`, the skill owns its domain; this file owns repository policy.

## Project Overview

Reusable agent skills for Go 1.27.x, maintained as their own repository so Go
guidance, framework skills, package catalog, and design records can evolve
independently.

| Skill | Owns | Shape |
| --- | --- | --- |
| `golang` | Ordinary Go 1.27 code, review, stdlib HTTP, configuration, packages | 22 top-level references and a six-file package catalog |
| `golang-echo` | Echo v5 services, routing, requests, middleware, operations | Echo index + five topics and a Go baseline |
| `golang-cobra` | Cobra CLIs, flags/Viper, completion/docs, CLI UX, tests | Five flat references; requires `golang` skill |

- **Owner:** `shiv-source`. **License:** Apache 2.0 (`LICENSE`, `NOTICE`).
- **Security:** read [SECURITY.md](SECURITY.md) before changing the trust model.
- The frontend and documentation skills live in the separate
  `shiv-source/agent-skills` repository.

## Repo Map

```text
skills/golang/SKILL.md                        # core Go judgment layer
skills/golang/references/                     # core depth, loaded on demand
skills/golang/references/catalog/             # six-file package catalog
skills/golang-echo/SKILL.md                   # Echo v5 judgment layer
skills/golang-echo/references/echo/           # index + five Echo v5 topics
skills/golang-echo/references/go-baseline.md  # self-contained Go floor
skills/golang-cobra/SKILL.md                  # Cobra judgment layer
skills/golang-cobra/references/commands.md    # architecture, tree, groups, exit codes
skills/golang-cobra/references/flags-and-config.md # pflag, deprecation, Viper, secrets
skills/golang-cobra/references/completion-and-docs.md # help, completion, cobra/doc
skills/golang-cobra/references/testing.md     # factory-based in-memory tests
skills/golang-cobra/references/cli-ux.md      # CLI grammar, output, streams, trust
# golang-cobra uses the companion skills/golang references for the Go floor
docs/index.md                                 # documentation index
docs/design/                                  # design records
scripts/verify-skills.sh                      # tracked quality gate
.github/workflows/verify.yml                  # CI quality gate
SECURITY.md                                   # trust model and reporting
LICENSE, NOTICE                               # Apache 2.0 and attribution
.plans/                                       # local plans and evidence (ignored)
```

`.plans/`, `.superpowers/`, and `.playwright-mcp/` are local scratch and must not
be committed.

## Rules

### Skill contract

- Directory name and frontmatter `name` match; lowercase letters, digits, and
  hyphens only.
- `description` starts with "Use when", is third person, names triggers only,
  and stays under 1024 characters.
- `SKILL.md` carries judgment and routing, not reference depth. Stay within
  7,000–9,500 characters.
- Every reference starts with `## Read this when`, has a `**Version:**` line,
  and ends with `## Sources`. Stay within 3,500–9,000 characters; a tree router
  `index.md`, catalog entry, and Echo tree topics follow their own budgets.
- Every reference is reachable from `SKILL.md`, directly or via its tree index;
  a task loads one or two files, three only for a cross-layer review.
- A library tree routes through its `index.md`: `SKILL.md` names the index, the
  index names its subfiles, and a task loads one index plus one topic.
- Relative links resolve; examples are short and compile-checkable; no `TODO`
  or placeholder content.
- One source of truth: put the rule in the file that owns it and link from
  elsewhere. If a reference is missing, apply the `SKILL.md` floor and say so.

### Change discipline

- Read `SKILL.md` and the routed references before editing.
- Preserve existing work and investigate unfamiliar files before changing or
  deleting them.
- Replace stale guidance; never append a second version alongside the old one.
- Never place secrets, tokens, personal data, or private URLs in a skill,
  example, or commit. Use `<redacted>` in examples.

### Go

`skills/golang` targets **Go 1.27.x only**.

- A module below 1.27 gets an upgrade recommendation, not a compatibility layer.
  Never add older-version fallbacks or silently bump the `go` line.
- No legacy coding standards: do not teach, recommend, or preserve pre-1.27
  idioms. Pre-1.27 patterns appear only as **do not write** examples paired with
  the Go 1.27 replacement.
- Defaults for new projects: Echo v5 for web, Cobra for CLI, Viper for
  configuration. Follow an existing repository choice; never add a second
  framework for the same job.
- Prefer the standard library. Otherwise choose a maintained, well-reputed
  package over reinventing a solved problem; do not add a dependency for a
  trivial helper.
- Use the latest stable release compatible with Go 1.27.x for a package being
  added or upgraded. Do not opportunistically upgrade unrelated dependencies.
- Keep package lists in `skills/golang/references/catalog/`; keep policy and
  defaults in `ecosystem-packages.md`.
- Keep framework guidance in its dedicated skill: Echo in `skills/golang-echo`,
  Cobra in `skills/golang-cobra`. Cobra references stay flat directly under
  `skills/golang-cobra/references/` (no nested directory or index) and are all
  named in `SKILL.md`; Echo uses its routed tree. `golang-cobra` requires the
  `golang` skill installed alongside and references it by skill name (never
  sibling paths or a local baseline copy); Echo keeps its self-contained
  `references/go-baseline.md`.

### Docs and plans

- Product overview: `README.md`. Design records: `docs/design/<slug>.md`.
- Local plans: `.plans/YYYY-MM-DD-NNN-<slug>.md`, git-ignored and never linked
  from tracked docs.
- Update `docs/index.md` when a tracked document is added, moved, or retired.
- Replace stale content in place; do not leave a superseded copy behind.

## Skill Quality

A release-quality skill meets all seven gates:

| Gate | Requirement |
| --- | --- |
| Routing | `SKILL.md` has a route table; every reference is routed; the router loads one or two files |
| Version | An explicit version floor and an outdated-to-current table; below the floor is an upgrade recommendation |
| Contract | Frontmatter, reference headers, budgets, and relative links pass the gate |
| Safety | Security rules, least privilege, no secrets, and untrusted input treated as data |
| Evidence | Claims cite a path, command, SHA, or version and its observed result |
| Lifecycle | A design record, owner, status, and replacement of stale guidance |
| Portability | Skills resolve links alone; `golang-cobra` declares `golang` as its required companion skill and references it by skill name |

## Verification

Run the tracked quality gate:

```bash
bash scripts/verify-skills.sh
```

It checks structure, frontmatter, reference contracts and budgets, routing
coverage, relative links, standalone installation, Echo v5 API rules, anchors,
and Git hygiene. For Markdown changes, also confirm anchors resolve. For Go
examples, compile them in a temporary module with `go 1.27.0`.

A verification claim names the command and its observed result. If no command
exists, say the check was manual.

## Git

- Branch from `main`; do not use a worktree unless asked.
- Use conventional commit subjects: `feat(golang): ...`, `fix(golang): ...`,
  `docs: ...`, `refactor(golang): ...`.
- Keep commits focused. Do not commit `.plans/`, `.playwright-mcp/`, or
  `.superpowers/`.
- Never push, merge to `main`, or open a pull request unless explicitly asked.
- Never rewrite published history.

## Definition of Done

- [ ] Routes and references are consistent and on-demand.
- [ ] `bash scripts/verify-skills.sh` passes.
- [ ] Frontmatter, links, and anchors are valid.
- [ ] Go examples compile where applicable.
- [ ] `README.md` and `docs/index.md` reflect the change.
- [ ] The working tree is clean apart from ignored scratch.
