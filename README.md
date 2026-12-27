# Go Agent Skills

[![GitHub release](https://img.shields.io/github/v/release/shiv-source/golang-skills?display_name=tag&sort=semver)](https://github.com/shiv-source/golang-skills/releases)
[![Go: 1.27.x](https://img.shields.io/badge/Go-1.27.x-00ADD8.svg?logo=go&logoColor=white)](skills/golang/SKILL.md)
[![Agent Skills spec](https://img.shields.io/badge/spec-Agent%20Skills-6f42c1.svg)](https://agentskills.io)
[![Markdown checks](https://github.com/shiv-source/golang-skills/actions/workflows/markdown.yml/badge.svg?branch=main)](https://github.com/shiv-source/golang-skills/actions/workflows/markdown.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Enterprise-grade, production-ready, version-gated Go guidance for AI coding agents: current for Go 1.27.x, Echo v5.5.x,
Cobra v1.10.x, and go-jose v4.1.9+, plus stepwise migration skills that never skip or combine hops.

Six skills cover everyday Go work, Echo v5 services, Cobra CLIs, go-jose v4, and adjacent Go and Echo upgrades. They
are built for lazy loading and token-optimized context: each compact `SKILL.md` routes the agent to focused guides and
references on demand, keeping context usage low.

## Install

Run from your project root. You need Node.js 22.20+ and an agent that supports the
[Agent Skills specification](https://agentskills.io), such as OpenCode, Claude Code, Codex, Cursor, or Gemini CLI.

Preview the six product skills without installing:

```bash
npx skills add shiv-source/golang-skills --list
```

Install all six product skills:

```bash
# Replace claude-code with your agent ID; -y skips confirmation prompts
npx skills add shiv-source/golang-skills \
  --skill golang \
  --skill golang-echo \
  --skill golang-cobra \
  --skill golang-jose \
  --skill golang-migration \
  --skill golang-echo-migration \
  -a claude-code -y
```

### Install specific skills

Install `golang` once, then add any package skill; migration skills are standalone:

```bash
# Replace claude-code with your agent ID; add -y to skip confirmation prompts

# Core Go skill (required by package skills)
npx skills add shiv-source/golang-skills --skill golang -a claude-code

# Echo v5 (requires golang)
npx skills add shiv-source/golang-skills --skill golang-echo -a claude-code

# Cobra (requires golang)
npx skills add shiv-source/golang-skills --skill golang-cobra -a claude-code

# go-jose v4 (requires golang)
npx skills add shiv-source/golang-skills --skill golang-jose -a claude-code

# Go migration (standalone)
npx skills add shiv-source/golang-skills --skill golang-migration -a claude-code

# Echo migration (standalone; requires Go 1.27.x)
npx skills add shiv-source/golang-skills --skill golang-echo-migration -a claude-code
```

Without `-a`, `skills add` detects installed agents (or the host agent when run inside one) and prompts when it needs a
choice; the agent and scope pickers preselect your last choices. In scripts or CI, pass `-a <agent>` and `-y` (`-y`
skips confirmation prompts). Add `-g` for a global install or `--copy` to copy instead of symlinking. See the
[supported agents](https://github.com/vercel-labs/skills/blob/main/docs/agents.md). Manage installed skills with
`npx skills list`, `npx skills check`, and `npx skills update`, or try one without installing with
`npx skills use shiv-source/golang-skills@golang --agent claude-code`.

## Why these skills

- **Current by design.** Go 1.27.x, Echo v5.5.x, Cobra v1.10.x, and go-jose v4.1.9+ are the supported current stack.
  Projects on Go 1.25.x, Go 1.26.x, or Echo v4 route to the matching stepwise migration skill (upgrade Go first when
  needed); versions outside the documented hops are not covered.
- **Lazy loading with token-optimized context.** A compact `SKILL.md` routes the agent to only the guides needed for
  the task, backed by CI-enforced size budgets and on-demand references across six skills.
- **Migrations that do not skip steps.** Upgrade Go 1.25 → 1.27 through adjacent minor hops and Echo v4 → v5.5.0 after
  Go 1.27.x, with coverage ledgers, checkpoints, and verification.

## Skills

The families at a glance. Arrows point to the required `golang` companion; migration skills are standalone.

```mermaid
flowchart LR
  subgraph current["Current stack"]
    golang["golang<br/>Go 1.27.x"]
    echo["golang-echo<br/>Echo v5.5.x"] --> golang
    cobra["golang-cobra<br/>Cobra v1.10.x"] --> golang
    jose["golang-jose<br/>go-jose v4.1.9+"] --> golang
  end
  subgraph migrate["Stepwise migrations"]
    gomig["golang-migration<br/>Go 1.25 → 1.26 → 1.27"]
    ecomig["golang-echo-migration<br/>Echo v4 → v5.5.0"]
  end
```

| Skill | Use it for | Supported stack |
| --- | --- | --- |
| [`golang`](skills/golang/SKILL.md) | Writing, reviewing, refactoring, testing, optimizing, and debugging Go: concurrency, errors, context, time, caching, jobs, SQL, observability, security, HTTP, files, config, packages, architecture, linting, and modernization | Go 1.27.x |
| [`golang-echo`](skills/golang-echo/SKILL.md) | Echo v5 services: routing, binding, responses, templates, cookies, middleware, auth, rate limits, Auto TLS, Gzip, shutdown, and tests | Go 1.27.x · Echo v5.5.x |
| [`golang-cobra`](skills/golang-cobra/SKILL.md) | Cobra CLIs: commands, flags and Viper, completion, generated docs, CLI UX, exit codes, and tests | Go 1.27.x · Cobra v1.10.x |
| [`golang-jose`](skills/golang-jose/SKILL.md) | JOSE and JWT with go-jose v4: JWS, JWE, JWK/JWKS, signing, encryption, rotation, hardening, and tests | Go 1.27.x · go-jose v4.1.9+ |
| [`golang-migration`](skills/golang-migration/SKILL.md) | Adjacent Go upgrades: baseline, coverage ledger, toolchain, GODEBUG and deprecations, dependency readiness, verification, and checkpoints | Go `1.25 → 1.26` · Go `1.26 → 1.27` |
| [`golang-echo-migration`](skills/golang-echo-migration/SKILL.md) | Echo v4 to v5.5.0: inventory, API rewrites, middleware and security, operations, tests, removals, and checkpoints | Go 1.27.x + Echo v5.5.0 |

`golang-echo`, `golang-cobra`, and `golang-jose` require the `golang` skill installed alongside them.
`golang-migration` and `golang-echo-migration` are standalone. Run `golang-migration` first when an Echo v4 project is
on Go 1.25.x or 1.26.x; earlier Go versions are outside these migration hops. Never combine Go and Echo migrations.
See [skill architecture](docs/skill-architecture.md) for routing and layout details.

Existing repository conventions win for untouched code; version floors apply to new work and changed lines.

## Try it

Ask for a skill by name. The agent discovers skills from their `SKILL.md` descriptions, inspects your project, and
loads only the guides needed for the task. Copy a prompt into your agent:

```sh
# Core Go
Use golang to review the current package for Go 1.27 idioms and concurrency safety.

# Echo v5
Use golang-echo to add request validation and response envelopes to this Echo v5 service.

# Cobra
Use golang-cobra to add a --verbose persistent flag to this Cobra CLI.

# go-jose
Use golang-jose to verify JWTs and rotate JWKS keys in this go-jose v4 service.

# Go migration
Use golang-migration to upgrade this module from Go 1.25 to 1.26 as one verified hop.

# Echo migration
Use golang-echo-migration to plan the Echo v4 to v5.5.0 upgrade; confirm Go 1.27.x first.
```

## How it works

A task loads only the decision layer and the guide it needs:

```mermaid
flowchart LR
  prompt["Task prompt"] --> skill["SKILL.md<br/>rules + routes"]
  skill --> guide["Focused guide"]
  guide --> result["Project-aware answer"]
```

- **`SKILL.md` is the decision layer.** Hard rules, version gates, and the route table live there.
- **Guides load on demand.** The agent typically reads one topic guide, or a hub plus one focused sibling, instead of
  loading the whole skill.
- **Package skills build on `golang`.** `golang` owns the Go language and cross-cutting practice; package skills own
  their library rules and link back for Go-level guidance.
- **Migration skills are standalone workflows.** They load one adjacent hop at a time, with coverage ledgers,
  checklists, and `Before and after` examples.

### Context cost

Approximate tokens measured with `tiktoken`'s `cl100k_base` encoding.

**Notes on loading:** descriptions are always available; `SKILL.md` loads on trigger; the needed references load
dynamically for the task. `golang` loads its guides and their references on demand. Directory total is the sum of every
file in the skill, not a single context load.

| Skill | Description (tok) | `SKILL.md` (tok) | Directory total (tok) |
| --- | ---: | ---: | ---: |
| [`golang`](skills/golang/SKILL.md) | 87 | 2,349 | 155,821 |
| [`golang-echo`](skills/golang-echo/SKILL.md) | 78 | 2,363 | 30,880 |
| [`golang-cobra`](skills/golang-cobra/SKILL.md) | 56 | 2,255 | 15,211 |
| [`golang-jose`](skills/golang-jose/SKILL.md) | 71 | 2,815 | 8,435 |
| [`golang-migration`](skills/golang-migration/SKILL.md) | 78 | 1,837 | 26,079 |
| [`golang-echo-migration`](skills/golang-echo-migration/SKILL.md) | 88 | 2,074 | 24,759 |

## Trusted and maintained

- **CI checks skills, docs, agent assets, and release tooling.** The Markdown workflow runs Prettier, markdownlint,
  Python policy tests, agent-asset checks, release-helper tests, and whitespace checks.
- **Versions stay current.** `golang-lock.json` tracks pinned upstream versions, and the monthly upgrade workflows
  support manual `workflow_dispatch` dry runs; see [automated skill upgrades](skill-upgrades/README.md).
- **Skills are instructions, not sandboxed code.** Read [SECURITY.md](SECURITY.md) for the trust model, install review
  guidance, and vulnerability reporting.

All six skills are maintained on `main` and install from this repository with the `skills` CLI.

## Explore

- [Documentation index](docs/index.md) — repository documentation and design records
- [Skill architecture](docs/skill-architecture.md) — core, package, and migration-skill ownership
- [Contributing](CONTRIBUTING.md) — workflow, conventions, and verification
- [Release guide](docs/release.md) — versioning, tags, and release recovery
- [Repository tools](docs/tools.md) — automation and commands
- [Automated skill upgrades](skill-upgrades/README.md) — version locks and dry-run checks
- [Security policy](SECURITY.md) — trust model and vulnerability reporting

Contributions are welcome; read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

Licensed under the [MIT License](LICENSE).
