# Golang Skills

[![License: Apache 2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Skills: 3](https://img.shields.io/badge/skills-3-informational.svg)](#skill-catalog)
[![Agent Skills spec](https://img.shields.io/badge/spec-agent%20skills-6f42c1.svg)](https://agentskills.io)
![Node: 22.20+](https://img.shields.io/badge/node-%E2%89%A522.20-339933.svg)

Reusable, version-gated Go agent skills for AI coding assistants. This project
is the home of the `golang`, `golang-echo`, and `golang-cobra` skills, the
package catalog, and the design records behind them.

The skills are consumed directly from `skills/`, or installed into another
project with the [Vercel Labs `skills`
CLI](https://github.com/vercel-labs/skills). They follow the [Agent Skills
specification](https://agentskills.io), so the same `SKILL.md` works across
OpenCode, Claude Code, Codex, Cursor, Gemini CLI, and the other agents the CLI
supports.

## Contents

- [Overview](#overview)
- [Skill catalog](#skill-catalog)
- [Getting started](#getting-started)
- [Usage](#usage)
- [Repository layout](#repository-layout)
- [Development](#development)
- [Contributing](#contributing)
- [Security](#security)
- [Status](#status)
- [License](#license)

## Overview

Each skill is a small, always-loaded judgment layer (`SKILL.md`) plus focused
references that an agent loads only for the task at hand:

| Principle | What it means in practice |
| --- | --- |
| Current by default | Every skill is gated to Go 1.27.x; the module's `go` line is law |
| Context-efficient | `SKILL.md` carries the decision and the route; depth lives in references and loads on demand |
| Self-contained references | Skills own their references; `golang-echo` and `golang-cobra` require the `golang` skill as their declared companion |
| Evidence-led | Guidance comes from official documentation, releases, and measured results, not model memory |
| Production discipline | Security, error handling, concurrency safety, and verification are gates, not optional advice |

The repository contains three skills. `golang` ships 22 top-level references and
a six-file package catalog. `golang-echo` ships thirteen flat Echo-only references
routed directly from its `SKILL.md`; `golang-cobra` ships five flat topic
references routed the same way. Both framework skills require the core `golang`
skill installed alongside for Go-level rules.

## Skill catalog

| Skill | Primary use | Supported baseline | Depth |
| --- | --- | --- | --- |
| [`golang`](skills/golang/SKILL.md) | Ordinary Go code, review, refactoring, tests, benchmarks, standard-library HTTP, configuration, layout, package selection | Go 1.27.x | 22 references and a six-file package catalog |
| [`golang-echo`](skills/golang-echo/SKILL.md) | Echo v5 services: architecture, routing, binding, templates, cookies, responses/envelopes, pagination, errors, middleware, redirects, compression, Auto TLS, shutdown/proxies, tests | Go 1.27.x, Echo v5.5.x | Thirteen flat references; requires `golang` skill |
| [`golang-cobra`](skills/golang-cobra/SKILL.md) | Cobra CLIs: command architecture, flags/Viper config, completion/docs, CLI UX, exit codes, tests | Go 1.27.x, Cobra v1.10.x | Five flat references; requires `golang` skill |

### Capability highlights

**Go.** Starts from the module's `go` line, enforces `cmd/`/`internal/`/`pkg/`
layout, consumer-side interfaces, type and memory safety, and
standard-library-first choices. Defaults for new projects are Echo v5 for web,
Cobra for CLI, and Viper for configuration.

**Echo v5.** Dedicated Echo guidance for architecture/design patterns, handlers,
routing, DTO binding and validation, templates, cookies, responses and errors,
JSON response envelopes with page/offset pagination, middleware, redirects,
Gzip/decompression, Auto TLS, graceful shutdown, proxy trust, and Echo tests.
Each topic is lazy-loaded directly from `SKILL.md`; every reference has
related-reference links and paired generic bad/good Go examples. Go-level rules
are referenced from the companion `golang` skill.

**Cobra.** Dedicated Cobra guidance for factory/command architecture, local and
persistent flags, Viper configuration precedence, completion and generated docs,
CLI UX/output and exit codes, and in-memory command tests. Each topic is
lazy-loaded directly from `SKILL.md`; Go-level rules are referenced from the
companion `golang` skill.

## Getting started

### Prerequisites

- Node.js 22.20 or later.
- Git, GitHub CLI, or SSH authentication. The repository is private, so the CLI
  uses your existing credentials.
- A supported agent. The CLI detects OpenCode, Claude Code, Codex, Cursor,
  Gemini CLI, and others; see the [supported
  agents](https://github.com/vercel-labs/skills/blob/main/docs/agents.md).
- `golang-echo` and `golang-cobra` require the `golang` skill installed alongside them.

### Install into a project

Run this from the consuming project:

```bash
# List available skills without installing
npx skills add shiv-source/golang-skills --list

# Install the core Go skill for OpenCode
npx skills add shiv-source/golang-skills \
  --skill golang \
  -a opencode

# Install the Echo v5 skill with its required companion golang skill
npx skills add shiv-source/golang-skills \
  --skill golang \
  --skill golang-echo \
  -a opencode

# Install the Cobra skill with its required companion golang skill
npx skills add shiv-source/golang-skills \
  --skill golang \
  --skill golang-cobra \
  -a opencode
```

Add `-g` for a global install, `-y` for a non-interactive install, or `--copy`
when the filesystem does not support symlinks.

### Try before installing

```bash
npx skills use shiv-source/golang-skills@golang-echo --agent opencode
```

### Manage installed skills

```bash
npx skills list
npx skills check
npx skills update
```

### Manual linking

The CLI is preferred because it writes a lock file, links the selected agents,
and supports `list`, `check`, and `update`. For OpenCode or another agent that
reads `.agents/skills/`, a relative symlink also works from a checkout:

```bash
ln -s <path-to-skill> .agents/skills/<skill-name>
```

Other agents use their own skills directory; see the [supported
agents](https://github.com/vercel-labs/skills/blob/main/docs/agents.md).

## Usage

After installation, ask the agent to use a skill by name. The harness discovers
each skill from its `SKILL.md` description.

```text
Use the golang skill to review this package for Go 1.27 idioms and concurrency safety.
Use the golang-echo skill to add request validation and timeout handling to this Echo v5 service.
Use the golang-cobra skill to add a --verbose persistent flag to this Cobra CLI.
```

Each skill routes to one or two references for the current task. All framework
references are flat files routed directly from `SKILL.md`; there is no tree
`index.md`. Do not load the whole reference set; the route and the reference
contract are in each skill's `SKILL.md`.

## Repository layout

```text
skills/golang/SKILL.md                        # core Go judgment layer
skills/golang/references/                     # core depth, loaded on demand
skills/golang/references/catalog/             # six-file package catalog
skills/golang-echo/SKILL.md                   # Echo v5 judgment layer
skills/golang-echo/references/architecture.md # app structure, DI, boundaries, patterns
skills/golang-echo/references/routing.md      # router, context, groups, static, HEAD
skills/golang-echo/references/requests.md     # binding, DTOs, validation, uploads
skills/golang-echo/references/responses-and-errors.md # responses, errors, streams, Problem Details
skills/golang-echo/references/response-envelope.md # data/meta/error envelope, page/offset pagination
skills/golang-echo/references/templates.md    # Renderer, TemplateRenderer, c.Render
skills/golang-echo/references/cookies.md      # SetCookie, Cookie, Cookies, flags
skills/golang-echo/references/middleware.md   # order, Recover, CORS, CSRF, Secure, limits
skills/golang-echo/references/redirect.md     # redirect middleware, scheme trust, host validation
skills/golang-echo/references/auto-tls.md     # autocert, StartConfig TLS, custom server
skills/golang-echo/references/gzip.md         # Gzip/Decompress config, defaults, limits
skills/golang-echo/references/operations.md   # StartConfig, TLS, shutdown, proxies
skills/golang-echo/references/testing.md      # httptest, echotest, lifecycle, race
# golang-echo uses the companion skills/golang references for the Go floor
skills/golang-cobra/SKILL.md                  # Cobra judgment layer
skills/golang-cobra/references/commands.md    # architecture, tree, groups, exit codes
skills/golang-cobra/references/flags-and-config.md # pflag, deprecation, Viper, secrets
skills/golang-cobra/references/completion-and-docs.md # help, completion, cobra/doc
skills/golang-cobra/references/testing.md     # factory-based in-memory tests
skills/golang-cobra/references/cli-ux.md      # CLI grammar, output, streams, trust
# golang-cobra uses the companion skills/golang references for the Go floor
docs/index.md                                 # documentation index
docs/design/                                  # design records
.plans/                                       # local plans and evidence (ignored)
AGENTS.md                                     # contributor and agent instructions
```

The root `README.md` is the product overview. Design decisions live in
`docs/design/`; the [docs index](docs/index.md) is the entry point.

## Development

Read [AGENTS.md](AGENTS.md) before changing a skill. It defines the directory
and reference contracts, the Git workflow, and the verification commands.

Before handing off a change:

```bash
git diff --check
git status --short
```

Also manually check skill structure, `SKILL.md` frontmatter, reference contracts
and character budgets, relative links, standalone installation, Echo v5 API
rules, anchors, and Git hygiene. Go examples should compile with Go 1.27.
Reference files stay within their character budgets: 3,500–9,000 characters per
reference, 1,500–3,500 for a catalog entry, and 7,000–9,500 for `SKILL.md`.
Each Echo and Cobra reference is named directly in `SKILL.md`; both framework
skills reference the core `golang` skill's references by skill name instead of
carrying a local baseline. Every `golang-echo` reference also has paired generic bad/good Go code
under `## Bad to good` and a `## Related references` section (1–2 essential
boundary links) before `## Sources`.

`.plans/`, `.superpowers/`, and `.playwright-mcp/` are local scratch and are
never published.

## Contributing

1. Branch from `main`; do not use a worktree unless asked.
2. Read `AGENTS.md` and `skills/golang/SKILL.md` before editing.
3. Keep changes focused and use conventional commit subjects such as
   `feat(golang): ...`, `fix(golang): ...`, or `docs: ...`.
4. Add or update the design record when behavior changes.
5. Run the checks above and report the commands and observed results.
6. Never push, merge to `main`, or open a pull request without explicit approval.

## Security

Skills are instructions, not sandboxed code. Review a skill before installing
it, pin a commit when provenance matters, and keep agent permissions
least-privilege. Report vulnerabilities privately as described in
[SECURITY.md](SECURITY.md); do not open a public issue.

## Status

Active. Three skills are available, each with a design record and an installable
entry point:

- [`golang`](skills/golang/SKILL.md) — [design record](docs/design/golang-skill-v2.md)
- [`golang-echo`](skills/golang-echo/SKILL.md) — [design record](docs/design/echo-skill-v2.md)
- [`golang-cobra`](skills/golang-cobra/SKILL.md) — [design record](docs/design/cobra-skill-v2.md)

The implementation plans and test evidence are kept locally and are not
published.

## License

Licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for
attribution.
