---
name: golang-skills-maintainer
description: Use when maintaining this golang-skills repository, including product skill authoring, repository policy, verification, contributor docs, or tooling changes.
metadata:
  internal: true
---

# Golang Skills Maintainer

Maintainer procedure for this repository. [AGENTS.md](../../../AGENTS.md) remains the always-on policy contract; this
skill owns the procedure loaded on demand. Core/package boundaries live in
[docs/skill-architecture.md](../../../docs/skill-architecture.md); pipeline gates, roles, and handoffs live in
[.agents/README.md](../../../.agents/README.md) and [docs/agent-teams.md](../../../docs/agent-teams.md).

## Hard rules

- Follow [AGENTS.md](../../../AGENTS.md) policy and its `## Hard rules`; when it conflicts with a product skill's
  `SKILL.md`, the skill owns its domain and `AGENTS.md` owns repository policy.
- Read the owning reference or guide before editing; put each rule in its owning file and link instead of copying.
- Never place secrets, tokens, personal data, or private URLs in a skill, example, or commit; use `<redacted>`.
- This project skill is local: not vendored, not in `skills-lock.json`, and not assigned through agent `skills:`
  frontmatter.

## Route this skill

| Task                                                                                                            | Load                                                           |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Product skill content: `skills/**` structure, routing, guides, references, budgets, examples, Go rules, lint v2 | [references/skill-authoring.md](references/skill-authoring.md) |
| Verification matrix, commands, fixtures, smoke and waiver rules                                                 | [references/verification.md](references/verification.md)       |
| Docs/plans, Repo Map, Markdown/CI tooling, agent assets, release checks                                         | [references/repo-operations.md](references/repo-operations.md) |

Load one reference for the task; load a second only when the change spans content and verification or operations.
