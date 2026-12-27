# Documentation index

Find the guide you need for the Go agent skills repository: how it is organized, how to contribute, and how the release
and automation processes work.

## Main documents

| Document                                              | What it covers                                                                          |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [README](../README.md)                                | What the repository is, the six skills, install and usage commands, and license         |
| [CONTRIBUTING](../CONTRIBUTING.md)                    | Step-by-step contribution workflow, conventions, and verification commands              |
| [SECURITY](../SECURITY.md)                            | How to report a vulnerability, the trust model, and how automation handles credentials  |
| [Agent teams](agent-teams.md)                         | When and how to use Claude Code agent teams for larger changes                          |
| [Skill architecture](skill-architecture.md)           | Core, package, and migration-skill ownership, boundaries, and layouts                   |
| [Release guide](release.md)                           | How to choose a version, cut a tag, watch the Release workflow, and recover from errors |
| [Repository tools](tools.md)                          | TypeScript/Python tools, commands, and conventions                                      |
| [Markdown formatting](design/markdown-formatting.md)  | Prettier, markdownlint, and policy checks for repository Markdown                       |
| [Skill upgrades](../skill-upgrades/README.md)         | Scheduled upgrades of pinned skill versions, the lock, and local dry runs               |
| [Skill upgrade runbook](../skill-upgrades/runbook.md) | Procedure the update workflow follows when upstream versions change                     |

## Repository policy

| Document                  | What it covers                                                                  |
| ------------------------- | ------------------------------------------------------------------------------- |
| [AGENTS.md](../AGENTS.md) | Always-on repository policy, hard rules, repository map, and Definition of Done |
| [LICENSE](../LICENSE)     | MIT License                                                                     |

## Maintaining this index

Update this index when a document under `docs/` is added, moved, or retired. Design records live in `docs/design/`.
Follow [AGENTS.md](../AGENTS.md) for repository policy and the local project skills
([golang-skills-maintainer](../.agents/skills/golang-skills-maintainer/SKILL.md) for skill authoring, documentation, and
verification rules; [git-workflow](../.agents/skills/git-workflow/SKILL.md) for repository Git procedure).
