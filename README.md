# Go Agent Skills

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Go: 1.27.x](https://img.shields.io/badge/Go-1.27.x-00ADD8.svg?logo=go&logoColor=white)](skills/golang/SKILL.md)
[![Skills: 6](https://img.shields.io/badge/skills-6-informational.svg)](#skills)
[![Agent Skills spec](https://img.shields.io/badge/spec-Agent%20Skills-6f42c1.svg)](https://agentskills.io)
[![Node.js 22.20+](https://img.shields.io/badge/node-%E2%89%A522.20-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)

Version-gated, production-minded Go skills for AI coding agents. Six skills cover Go 1.27, Echo v5.5, Cobra v1.10,
go-jose v4.1.9+, and stepwise Go and Echo migration. Each skill has a compact `SKILL.md` that routes the agent to
focused guides and references, so agents load current guidance without filling their context window.

The skill families at a glance (arrows point to a required companion skill; migration skills are standalone):

```mermaid
flowchart LR
  subgraph current["Current-target skills"]
    core["golang<br/>core Go 1.27 guidance"]
    echo["golang-echo<br/>Echo v5.5"]
    cobra["golang-cobra<br/>Cobra v1.10"]
    jose["golang-jose<br/>go-jose v4.1.9+"]
    echo --> core
    cobra --> core
    jose --> core
  end
  subgraph migrate["Standalone migration skills"]
    gomig["golang-migration<br/>1.25.x to 1.26.x, then 1.26.x to 1.27.x"]
    ecomig["golang-echo-migration<br/>Echo v4 to v5.5.0"]
  end
```

## Skills

| Skill | What it covers | Supported versions |
| --- | --- | --- |
| [`golang`](skills/golang/SKILL.md) | Ordinary Go code, review, refactoring, tests, benchmarks and performance, concurrency, time and scheduling, caching, background jobs, networking, standard-library HTTP and streaming, auth and sessions, files, configuration, packages, API and architecture, modernization, linting | Go 1.27.x |
| [`golang-echo`](skills/golang-echo/SKILL.md) | Echo v5 services: architecture, routing, binding, responses and errors, JSON envelopes, pagination, templates, cookies, middleware, redirects, Auto TLS, Gzip, operations, tests | Go 1.27.x · Echo v5.5.x |
| [`golang-cobra`](skills/golang-cobra/SKILL.md) | Cobra CLIs: commands, flags and Viper, completion and docs, CLI UX, exit codes, tests | Go 1.27.x · Cobra v1.10.x |
| [`golang-jose`](skills/golang-jose/SKILL.md) | go-jose v4: JWS/JWT signing and verification, JWE encryption, JWK/JWKS parsing and rotation, JOSE hardening, tests | Go 1.27.x · go-jose v4.1.9+ |
| [`golang-migration`](skills/golang-migration/SKILL.md) | Stepwise Go minor upgrades in adjacent hops: baseline and inventory, release-note coverage ledgers, toolchain and modules, GODEBUG and deprecation changes, dependency readiness, verification, checkpoints | Go 1.27.x destination (hops pin `go1.26.12`, `go1.27.5`) |
| [`golang-echo-migration`](skills/golang-echo-migration/SKILL.md) | Echo v4 → v5.5.0 migration: Go 1.27.x precondition, v4 source-only inventory, module and imports, Context/Router/logging, binders, errors/responses/templates, middleware/security/trust, operations/tests, removals, checkpoints | Go 1.27.x + Echo v5.5.0 (requires Go 1.27.x) |

`golang-echo`, `golang-cobra`, and `golang-jose` need the `golang` skill installed alongside them. `golang-migration`
and `golang-echo-migration` are standalone workflows with no required companion:

- `golang-migration` upgrades Go in separate adjacent hops: `1.25.x → 1.26.x`, then `1.26.x → 1.27.x` (never a direct
  `1.25 → 1.27` jump).
- `golang-echo-migration` covers the adjacent Echo `v4 → v5.5.0` hop and expects the project on Go 1.27.x first. Run
  `golang-migration` first if needed, and never combine Go and Echo migrations.

Existing repository conventions win for untouched code; version floors apply to new work and changed lines.

Current skill shapes: `golang` has 34 topic entries with 21 hubs routing 86 leaf guides; `golang-echo` has 13 flat
references, `golang-cobra` 7, and `golang-jose` 2; `golang-migration` has 20 files across 2 hops (`go-1.25-to-1.26`,
`go-1.26-to-1.27`), and `golang-echo-migration` has 12 files across 1 hop (`echo-v4-to-v5`) plus the split leaf
`middleware-runtime-limits.md`.

## Install

Requires [Node.js](https://nodejs.org/) 22.20+ and an agent that supports the
[Agent Skills specification](https://agentskills.io), such as OpenCode, Claude Code, Codex, Cursor, or Gemini CLI. Run
these commands from your project root:

```bash
# List available skills without installing
npx skills add shiv-source/golang-skills --list

# Core Go skill
npx skills add shiv-source/golang-skills \
  --skill golang \
  -a claude-code

# Echo v5 with its required golang companion
npx skills add shiv-source/golang-skills \
  --skill golang \
  --skill golang-echo \
  -a claude-code

# Cobra with its required golang companion
npx skills add shiv-source/golang-skills \
  --skill golang \
  --skill golang-cobra \
  -a claude-code

# go-jose v4 with its required golang companion
npx skills add shiv-source/golang-skills \
  --skill golang \
  --skill golang-jose \
  -a claude-code

# Go migration (standalone; stepwise 1.25 -> 1.26 -> 1.27)
npx skills add shiv-source/golang-skills \
  --skill golang-migration \
  -a claude-code

# Echo migration (standalone; Echo v4 -> v5.5.0, requires Go 1.27.x)
npx skills add shiv-source/golang-skills \
  --skill golang-echo-migration \
  -a claude-code
```

The examples use `claude-code` as the agent. Pass `-a <agent>` with any agent supported by `npx skills`, such as
`opencode`, `codex`, or `cursor`; see the
[supported agents](https://github.com/vercel-labs/skills/blob/main/docs/agents.md). Omit `--skill` to pick skills
interactively, or omit `-a` to pick agents interactively. Add `-g` for a global install, `-y` for non-interactive
installs, or `--copy` when symlinks are unavailable.

### Try a skill without installing

```bash
npx skills use shiv-source/golang-skills@golang --agent claude-code
npx skills use shiv-source/golang-skills@golang-migration --agent claude-code
```

### Manage installed skills

```bash
npx skills list
npx skills check
npx skills update
```

## Usage

Ask your agent for a skill by name. It discovers skills from their `SKILL.md` descriptions and loads only the routed
guides needed for the task.

```text
Use golang to review this package for Go 1.27 idioms and concurrency safety.
Use golang-echo to add request validation and response envelopes to this Echo v5 service.
Use golang-cobra to add a --verbose persistent flag to this Cobra CLI.
Use golang-jose to verify JWTs and rotate JWKS keys in this go-jose v4 service.
Use golang-migration to upgrade this module from Go 1.25 to 1.26 as one verified hop.
Use golang-echo-migration to plan the Echo v4 to v5.5.0 upgrade; confirm Go 1.27.x first.
```

## How it works

- **`SKILL.md` is the decision layer.** It holds the hard rules, version gates, and a route table.
- **Guides load on demand.** A task reads one topic guide, or a topic hub plus one focused sibling, instead of loading
  the whole skill.
- **Package skills build on `golang`.** `golang` owns the Go language, standard library, and cross-cutting practices;
  third-party package guidance lives in `skills/golang-<package>/`, such as `golang-echo`, `golang-cobra`, and
  `golang-jose`, and points to `golang` for Go-level rules.
- **Migration skills are standalone workflows.** `golang-migration` and `golang-echo-migration` load one adjacent hop
  at a time, with per-hop coverage ledgers, checklists, and `Before and after` examples. They link to `golang` or
  `golang-echo` for depth instead of copying guidance.
- **Guidance is version-gated.** Go 1.27.x is the floor for current-target skills; for older Go versions, use stepwise
  `golang-migration` instead of a compatibility branch. Echo v5.5.x is current; Echo v4 projects use
  `golang-echo-migration` after upgrading to Go 1.27.x.

## Documentation

- [Documentation index](docs/index.md) — map of repository documents and design records
- [Contributing](CONTRIBUTING.md) — contribution workflow, conventions, and verification
- [Release guide](docs/release.md) — how versions are chosen and released
- [Repository tools](docs/tools.md) — TypeScript/Python automation and release commands
- [Automated skill upgrades](skill-upgrades/README.md) — scheduled version-lock updates and local dry runs
- [Skill architecture](docs/skill-architecture.md) — core, package, and migration-skill ownership and routing
- [Agent teams](docs/agent-teams.md) — Claude Code team roster, presets, and `.agents/` handoff pipeline
- [Markdown formatting standard](docs/design/markdown-formatting.md) — Prettier, markdownlint, and policy checks
- [Security policy](SECURITY.md) — trust model and reporting
- [AGENTS.md](AGENTS.md) — repository policy, hard rules, and compact Repo Map

## Status

Active. All six skills are maintained on `main` and install from this repository with the `skills` CLI.

## Contributing and security

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Skills are
instructions, not sandboxed code: review a skill before installing it, pin a commit when provenance matters, and keep
agent permissions least-privilege. Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## License

Licensed under the [MIT License](LICENSE).
