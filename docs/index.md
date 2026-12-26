# Documentation index

Map of the repository documents for the Go skills. Use this index to find the skill architecture, design records, and
contributor contracts.

## Documents

| Document                                                      | Purpose                                                                                            |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [Skill architecture](skill-architecture.md)                   | Core, package, and migration-skill ownership, boundaries, hop layouts, routing, and adding a skill |
| [Repository tools](tools.md)                                  | TypeScript refresh/upgrade CLIs, Python policy tools, tsx execution, layout, and conventions       |
| [Markdown formatting standard](design/markdown-formatting.md) | Hybrid Prettier, markdownlint, and Python policy checks, formatting scope, budgets, verification   |
| [Agent teams](agent-teams.md)                                 | Claude Code team roster, team presets, `.agents/` handoff pipeline, verification, and guardrails   |

## Repository documents

| Document                              | Purpose                                                                       |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| [README](../README.md)                | Product overview, skills, installation, usage, and license                    |
| [AGENTS.md](../AGENTS.md)             | Repository policy, hard rules, compact repository map, and Definition of Done |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Contribution workflow, skill conventions, and verification                    |
| [SECURITY.md](../SECURITY.md)         | Trust model and vulnerability reporting                                       |
| [LICENSE](../LICENSE)                 | MIT License                                                                   |

## Maintaining this index

Update this index when a document under `docs/` is added, moved, or retired. Design records live in `docs/design/`;
follow [AGENTS.md](../AGENTS.md) for repository policy and the local project skills
([golang-skills-maintainer](../.agents/skills/golang-skills-maintainer/SKILL.md) for skill authoring, documentation, and
verification rules; [git-workflow](../.agents/skills/git-workflow/SKILL.md) for repository Git procedure).
