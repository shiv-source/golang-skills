# Go Agent Skills

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Go: 1.27.x](https://img.shields.io/badge/Go-1.27.x-00ADD8.svg?logo=go&logoColor=white)](skills/golang/SKILL.md)
[![Skills: 4](https://img.shields.io/badge/skills-4-informational.svg)](#skills)
[![Agent Skills spec](https://img.shields.io/badge/spec-Agent%20Skills-6f42c1.svg)](https://agentskills.io)
[![Node.js 22.20+](https://img.shields.io/badge/node-%E2%89%A522.20-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)

Version-gated, production-minded Go skills for AI coding agents. Each skill combines a compact `SKILL.md` with focused routed guides/references that load on demand, so agents get current guidance without wasting context.

## Skills

| Skill | What it covers | Supported versions |
| --- | --- | --- |
| [`golang`](skills/golang/SKILL.md) | Ordinary Go code, review, refactoring, tests, benchmarks and performance, concurrency, time and scheduling, caching, background jobs, networking, standard-library HTTP and streaming, auth and sessions, files, configuration, packages, API and architecture, modernization, linting | Go 1.27.x |
| [`golang-echo`](skills/golang-echo/SKILL.md) | Echo v5 services: architecture, routing, binding, responses and errors, JSON envelopes, pagination, templates, cookies, middleware, redirects, Auto TLS, Gzip, operations, tests | Go 1.27.x · Echo v5.5.x |
| [`golang-cobra`](skills/golang-cobra/SKILL.md) | Cobra CLIs: commands, flags and Viper, completion and docs, CLI UX, exit codes, tests | Go 1.27.x · Cobra v1.10.x |
| [`golang-jose`](skills/golang-jose/SKILL.md) | go-jose v4: JWS/JWT signing and verification, JWE encryption, JWK/JWKS parsing and rotation, JOSE hardening, tests | Go 1.27.x · go-jose v4.1.9+ |

`golang-echo`, `golang-cobra`, and `golang-jose` require the `golang` skill installed alongside them. Existing repository conventions win for untouched code; version floors apply to new work and changed lines.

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
```

The examples use `claude-code` as the default agent. Pass `-a <agent>` with any agent name supported by `npx skills` — for example `opencode`, `codex`, or `cursor`; see the [supported agents](https://github.com/vercel-labs/skills/blob/main/docs/agents.md). Omit `--skill` to pick skills interactively, or omit `-a` to pick agents interactively. Add `-g` for a global install, `-y` for non-interactive installs, or `--copy` when symlinks are unavailable.

### Try a skill without installing

```bash
npx skills use shiv-source/golang-skills@golang --agent claude-code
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
```

## How it works

- **`SKILL.md` is the judgment layer.** It holds the hard rules, version gates, and a route table.
- **Guides load lazily.** A task reads one topic guide—or a topic hub plus one focused sibling—instead of loading the entire skill.
- **Package skills compose with `golang`.** `golang` owns the Go language, standard library, and cross-cutting best practices; third-party package guidance lives in `skills/golang-<package>/` skills such as `golang-echo`, `golang-cobra`, and `golang-jose`, and points to `golang` for Go-level rules.
- **Guidance is version-gated.** Go 1.27.x is the floor; below that, the skills recommend an upgrade rather than a compatibility branch.

## Documentation

- [Documentation index](docs/index.md) — map of repository documents and design records
- [Skill architecture](docs/skill-architecture.md) — core and package-skill ownership, layout, and routing
- [Agent teams](docs/agent-teams.md) — Claude Code team roster, presets, and `.agents/` handoff pipeline
- [Markdown formatting standard](docs/design/markdown-formatting.md) — hybrid Prettier, markdownlint, and Python policy checks
- [Contributing](CONTRIBUTING.md) — workflow, conventions, and verification
- [Security policy](SECURITY.md) — trust model and reporting
- [AGENTS.md](AGENTS.md) — repository policy, hard rules, and compact Repo Map; skill authoring and verification details live in [`.agents/skills/golang-skills-maintainer/`](.agents/skills/golang-skills-maintainer/SKILL.md)

## Status

Active. All four skills are maintained on `main` and install from this repository with the `skills` CLI.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request; it covers branch, commit, and verification expectations.

## Security

Skills are instructions, not sandboxed code. Review a skill before installing it, pin a commit when provenance matters, and keep agent permissions least-privilege. Report vulnerabilities by creating a GitHub issue as described in [SECURITY.md](SECURITY.md).

## License

Licensed under the [MIT License](LICENSE).
