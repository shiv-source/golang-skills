# Documentation index

Find the guide you need for the Go agent skills repository: how it is organized, how to contribute, and how the release
and automation processes work.

## Main documents

| Document                                              | What it covers                                                                          |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [README](../README.md)                                | What the repository is, the seven skills, install and usage commands, and license       |
| [CONTRIBUTING](../CONTRIBUTING.md)                    | Step-by-step contribution workflow, conventions, and verification commands              |
| [SECURITY](../SECURITY.md)                            | How to report a vulnerability, the trust model, and how automation handles credentials  |
| [Agent teams](agent-teams.md)                         | When and how to use Claude Code agent teams for larger changes                          |
| [Skill architecture](skill-architecture.md)           | Core, package, and migration-skill ownership, boundaries, and layouts                   |
| [Release guide](release.md)                           | How to choose a version, cut a tag, watch the Release workflow, and recover from errors |
| [Repository tools](tools.md)                          | TypeScript/Python tools, commands, and conventions                                      |
| [Project prompt examples](../examples/README.md)      | Copy-paste Go and Echo upgrade and quality-review prompts for user projects             |
| [Markdown formatting](design/markdown-formatting.md)  | Prettier, markdownlint, and policy checks for repository Markdown                       |
| [Skill upgrades](../skill-upgrades/README.md)         | Scheduled upgrades of pinned skill versions, the lock, and local dry runs               |
| [Skill upgrade runbook](../skill-upgrades/runbook.md) | Procedure the update workflow follows when upstream versions change                     |

## Maintainer prompts

Manual prompts for checking upstream drift, updating skills locally, and verifying changes. They are not used by CI.

| Prompt                                                                  | Use it for                                                               |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [Prompt guide](prompts/README.md)                                       | Workflow, rules, and index for the manual prompt library                 |
| [Release drift audit](prompts/audit-release-drift.md)                   | Read-only check for stale pins, upstream releases, and new release lines |
| [Update golang](prompts/update-golang.md)                               | Update core Go and tooling guidance within verified same-line releases   |
| [Update golang-migration](prompts/update-golang-migration.md)           | Update Go migration guidance within existing hops                        |
| [Update golang-echo](prompts/update-golang-echo.md)                     | Update Echo v5 guidance at current pins                                  |
| [Update golang-cobra](prompts/update-golang-cobra.md)                   | Update Cobra, pflag, and Viper guidance                                  |
| [Update golang-jose](prompts/update-golang-jose.md)                     | Update go-jose v4 and JWT/JOSE guidance                                  |
| [Update golang-pgx](prompts/update-golang-pgx.md)                       | Update pgx v5 and PostgreSQL 15–19 guidance                              |
| [Update golang-echo-migration](prompts/update-golang-echo-migration.md) | Update Echo v4-to-v5.5.0 migration guidance                              |
| [Update shared lock pins](prompts/update-shared-pins.md)                | Coordinated update of shared Go, Echo, and echo-jwt pins across skills   |
| [Verify upgrade](prompts/verify-upgrade.md)                             | Read-only review of a completed manual skill update                      |

## Repository policy

| Document                  | What it covers                                                                  |
| ------------------------- | ------------------------------------------------------------------------------- |
| [AGENTS.md](../AGENTS.md) | Always-on repository policy, hard rules, repository map, and Definition of Done |
| [LICENSE](../LICENSE)     | MIT License                                                                     |

## Maintaining this index

Update this index when a document under `docs/` or the prompt-examples library row (`examples/README.md`) is added,
moved, or retired; update [examples/README.md](../examples/README.md) for individual prompt changes. Design records live
in `docs/design/`. Follow [AGENTS.md](../AGENTS.md) for repository policy and the local project skills
([golang-skills-maintainer](../.agents/skills/golang-skills-maintainer/SKILL.md) for skill authoring, documentation, and
verification rules; [git-workflow](../.agents/skills/git-workflow/SKILL.md) for repository Git procedure).
