# Go Agent Skills

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Go: 1.27.x](https://img.shields.io/badge/Go-1.27.x-00ADD8.svg?logo=go&logoColor=white)](skills/golang/SKILL.md)
[![Skills: 6](https://img.shields.io/badge/skills-6-informational.svg)](#skills)
[![Agent Skills spec](https://img.shields.io/badge/spec-Agent%20Skills-6f42c1.svg)](https://agentskills.io)
[![Node.js 22.20+](https://img.shields.io/badge/node-%E2%89%A522.20-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)

Version-gated, production-minded Go skills for AI coding agents. Six product skills cover Go 1.27, Echo v5.5, Cobra v1.10, go-jose v4.1.9+, and stepwise Go and Echo migration workflows. Each skill combines a compact `SKILL.md` with focused routed guides/references that load on demand, so agents get current guidance without wasting context.

## Skills

| Skill | What it covers | Supported versions |
| --- | --- | --- |
| [`golang`](skills/golang/SKILL.md) | Ordinary Go code, review, refactoring, tests, benchmarks and performance, concurrency, time and scheduling, caching, background jobs, networking, standard-library HTTP and streaming, auth and sessions, files, configuration, packages, API and architecture, modernization, linting | Go 1.27.x |
| [`golang-echo`](skills/golang-echo/SKILL.md) | Echo v5 services: architecture, routing, binding, responses and errors, JSON envelopes, pagination, templates, cookies, middleware, redirects, Auto TLS, Gzip, operations, tests | Go 1.27.x · Echo v5.5.x |
| [`golang-cobra`](skills/golang-cobra/SKILL.md) | Cobra CLIs: commands, flags and Viper, completion and docs, CLI UX, exit codes, tests | Go 1.27.x · Cobra v1.10.x |
| [`golang-jose`](skills/golang-jose/SKILL.md) | go-jose v4: JWS/JWT signing and verification, JWE encryption, JWK/JWKS parsing and rotation, JOSE hardening, tests | Go 1.27.x · go-jose v4.1.9+ |
| [`golang-migration`](skills/golang-migration/SKILL.md) | Stepwise Go minor upgrades in strict adjacent hops: baseline and inventory, release-note coverage ledgers, toolchain/modules, GODEBUG and deprecation changes, dependency readiness, verification, and checkpoints | Go 1.27.x destination (hop pins `go1.26.12`, `go1.27.5`) |
| [`golang-echo-migration`](skills/golang-echo-migration/SKILL.md) | Echo v4 → v5.5.0 migration: Go 1.27.x precondition, v4 source-only inventory, module/import, Context/Router/logging, binders, errors/responses/templates, middleware/security/trust, operations/tests, removals, and checkpoints | Go 1.27.x + Echo v5.5.0 (requires Go 1.27.x) |

`golang-echo`, `golang-cobra`, and `golang-jose` require the `golang` skill installed alongside them. `golang-migration` and `golang-echo-migration` are standalone versioned workflow skills with no required companion: Go migration completes `1.25.x → 1.26.x` and then `1.26.x → 1.27.x` as separate adjacent hops (never a direct `1.25 → 1.27` jump), while Echo migration covers the adjacent `v4 → v5.5.0` hop and requires the project already on Go 1.27.x (use `golang-migration` stepwise first; never combine Go and Echo migrations). Existing repository conventions win for untouched code; version floors apply to new work and changed lines.

Current skill shapes: `golang` has 34 topic entries with 21 hubs routing 86 leaf guides; `golang-echo` has 13 flat references, `golang-cobra` 7, and `golang-jose` 2; `golang-migration` has 20 files across 2 hops (`go-1.25-to-1.26`, `go-1.26-to-1.27`), and `golang-echo-migration` has 12 files across 1 hop (`echo-v4-to-v5`) plus routed split leaf `middleware-runtime-limits.md`.

## Install

Requires [Node.js](https://nodejs.org/) 22.20+ and an agent that supports the [Agent Skills specification](https://agentskills.io), such as OpenCode, Claude Code, Codex, Cursor, or Gemini CLI. Run these commands from your project root:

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

The package skills install with the required `golang` companion; the two migration skills are standalone and need no companion. The examples use `claude-code` as the default agent. Pass `-a <agent>` with any agent name supported by `npx skills` — for example `opencode`, `codex`, or `cursor`; see the [supported agents](https://github.com/vercel-labs/skills/blob/main/docs/agents.md). Omit `--skill` to pick skills interactively, or omit `-a` to pick agents interactively. Add `-g` for a global install, `-y` for non-interactive installs, or `--copy` when symlinks are unavailable.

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

Ask your agent for a skill by name. It discovers skills from their `SKILL.md` descriptions and loads only the routed guides needed for the task.

```text
Use golang to review this package for Go 1.27 idioms and concurrency safety.
Use golang-echo to add request validation and response envelopes to this Echo v5 service.
Use golang-cobra to add a --verbose persistent flag to this Cobra CLI.
Use golang-jose to verify JWTs and rotate JWKS keys in this go-jose v4 service.
Use golang-migration to upgrade this module from Go 1.25 to 1.26 as one verified hop.
Use golang-echo-migration to plan the Echo v4 to v5.5.0 upgrade; confirm Go 1.27.x first.
```

## How it works

- **`SKILL.md` is the judgment layer.** It holds the hard rules, version gates, and a route table.
- **Guides load lazily.** A task reads one topic guide—or a topic hub plus one focused sibling—instead of loading the entire skill.
- **Package skills compose with `golang`.** `golang` owns the Go language, standard library, and cross-cutting best practices; third-party package guidance lives in `skills/golang-<package>/` skills such as `golang-echo`, `golang-cobra`, and `golang-jose`, and points to `golang` for Go-level rules.
- **Migration skills are standalone versioned workflows.** `golang-migration` and `golang-echo-migration` load one adjacent hop at a time, keep per-hop coverage ledgers, checklists, and `Before and after` examples, and link to `golang` or `golang-echo` for depth without copying their guidance. Go migration completes `1.25 → 1.26` then `1.26 → 1.27`; Echo migration covers `v4 → v5.5.0` after Go 1.27.x is already in place, and Go/Echo migrations are never combined.
- **Guidance is version-gated.** Go 1.27.x is the floor for current-target skills; below it, use stepwise `golang-migration` rather than a compatibility branch. Echo v5.5.x is current; Echo v4 projects use `golang-echo-migration` after upgrading to Go 1.27.x.

## Documentation

- [Documentation index](docs/index.md) — map of repository documents and design records
- [Repository tools](docs/tools.md) — TypeScript automation, trusted-snapshot boundaries, and local Python checks
- [Automated skill upgrades](skill-upgrades/README.md) — scheduled same-line lock, runbook, and local dry-run
  commands
- [Skill architecture](docs/skill-architecture.md) — core, package, and migration-skill ownership, hop layouts, and routing
- [Agent teams](docs/agent-teams.md) — Claude Code team roster, presets, and `.agents/` handoff pipeline
- [Markdown formatting standard](docs/design/markdown-formatting.md) — hybrid Prettier, markdownlint, and Python policy checks
- [Contributing](CONTRIBUTING.md) — workflow, conventions, and verification
- [Security policy](SECURITY.md) — trust model and reporting
- [AGENTS.md](AGENTS.md) — repository policy, hard rules, and compact Repo Map; skill authoring and verification details live in [`.agents/skills/golang-skills-maintainer/`](.agents/skills/golang-skills-maintainer/SKILL.md)

## Status

Active. All six skills are maintained on `main` and install from this repository with the `skills` CLI.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request; it covers branch, commit, and verification expectations.

## Security

Skills are instructions, not sandboxed code. Review a skill before installing it, pin a commit when provenance matters, and keep agent permissions least-privilege. Report vulnerabilities by creating a GitHub issue as described in [SECURITY.md](SECURITY.md).

## License

Licensed under the [MIT License](LICENSE).
