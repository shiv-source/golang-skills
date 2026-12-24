# Golang Skills

[![License: Apache 2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Skills: 1](https://img.shields.io/badge/skills-1-informational.svg)](#skill-catalog)
[![Agent Skills spec](https://img.shields.io/badge/spec-agent%20skills-6f42c1.svg)](https://agentskills.io)
![Node: 22.20+](https://img.shields.io/badge/node-%E2%89%A522.20-339933.svg)

Reusable, version-gated Go agent skill for AI coding assistants. This project is
the home of the `golang` skill, its Echo v5 and Cobra library trees, its package
catalog, and the design records behind them.

The skill is consumed directly from `skills/`, or installed into another project
with the [Vercel Labs `skills`
CLI](https://github.com/vercel-labs/skills). It follows the [Agent Skills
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

The skill is a small, always-loaded judgment layer (`SKILL.md`) plus focused
references that an agent loads only for the task at hand:

| Principle | What it means in practice |
| --- | --- |
| Current by default | The skill is gated to Go 1.27.x; the module's `go` line is law |
| Context-efficient | `SKILL.md` carries the decision and the route; depth lives in references and loads on demand |
| Self-contained | The skill owns its references and installs without a sibling skill |
| Evidence-led | Guidance comes from official documentation, releases, and measured results, not model memory |
| Production discipline | Security, error handling, concurrency safety, and verification are gates, not optional advice |

The repository contains one skill. `golang` ships 22 top-level references, a
six-file Echo v5 tree, a Cobra tree, and a six-file package catalog.

## Skill catalog

| Skill | Primary use | Supported baseline | Depth |
| --- | --- | --- | --- |
| [`golang`](skills/golang/SKILL.md) | Go code, review, refactoring, tests, benchmarks, services, CLI/config, layout, package selection | Go 1.27.x | 22 references, a six-file Echo v5 tree, a Cobra tree, and a package catalog |

### Capability highlights

**Go.** Starts from the module's `go` line, enforces `cmd/`/`internal/`/`pkg/`
layout, consumer-side interfaces, type and memory safety, and
standard-library-first choices. Defaults for new projects are Echo v5 for web,
Cobra for CLI, and Viper for configuration.

## Getting started

### Prerequisites

- Node.js 22.20 or later.
- Git, GitHub CLI, or SSH authentication. The repository is private, so the CLI
  uses your existing credentials.
- A supported agent. The CLI detects OpenCode, Claude Code, Codex, Cursor,
  Gemini CLI, and others; see the [supported
  agents](https://github.com/vercel-labs/skills/blob/main/docs/agents.md).

### Install into a project

Run this from the consuming project:

```bash
# List available skills without installing
npx skills add shiv-source/golang-skills --list

# Install the Go skill for OpenCode
npx skills add shiv-source/golang-skills \
  --skill golang \
  -a opencode
```

Add `-g` for a global install, `-y` for a non-interactive install, or `--copy`
when the filesystem does not support symlinks.

### Try before installing

```bash
npx skills use shiv-source/golang-skills@golang --agent opencode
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

After installation, ask the agent to use the skill by name. The harness discovers
the skill from its `SKILL.md` description.

```text
Use the golang skill to review this service for Go 1.27 idioms and concurrency safety.
```

The skill routes to one or two references for the current task. A library tree
routes through its `index.md`: the task loads the index plus one topic, not the
whole tree. Do not load the whole reference set; the route and the reference
contract are in its `SKILL.md`.

## Repository layout

```text
skills/golang/SKILL.md                        # always-loaded judgment layer
skills/golang/references/                     # depth, loaded on demand
skills/golang/references/echo/                # index + five Echo v5 topics
skills/golang/references/cobra/               # Cobra tree
skills/golang/references/catalog/             # six-file package catalog
docs/index.md                                 # documentation index
docs/design/                                  # design records
scripts/verify-skills.sh                      # tracked quality gate
.plans/                                       # local plans and evidence (ignored)
AGENTS.md                                     # contributor and agent instructions
```

The root `README.md` is the product overview. Design decisions live in
`docs/design/`; the [docs index](docs/index.md) is the entry point.

## Development

Read [AGENTS.md](AGENTS.md) before changing the skill. It defines the directory
and reference contracts, the Git workflow, and the verification commands.

Before handing off a change:

```bash
bash scripts/verify-skills.sh
git status --short
```

The script checks skill structure, `SKILL.md` frontmatter, reference contracts
and character budgets, relative links, standalone installation, Echo v5 API
rules, anchors, and Git hygiene. Go examples should compile with Go 1.27.
Reference files stay within their character budgets: 3,500–9,000 characters per
reference, 1,500–3,500 for a library tree's router `index.md` or catalog entry,
3,500–7,500 for Echo tree topics, and 7,000–9,500 for `SKILL.md`. A tree subfile
is reachable from `SKILL.md` through its tree index.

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

Active. The `golang` skill is available with a design record and an installable
entry point:

- [`golang`](skills/golang/SKILL.md) — [design record](docs/design/golang-skill-v2.md)

The implementation plans and test evidence are kept locally and are not
published.

## License

Licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for
attribution.
