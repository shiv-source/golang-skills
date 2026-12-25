# Vendored agent skills

Project skills copied from [obra/superpowers](https://github.com/obra/superpowers) and assigned to the project agents in
`.agents/agents/*.md`.

## Provenance

- **Source:** <https://github.com/obra/superpowers>
- **Pinned commit:** `522986dabe61efd8bee711a6ffe30df679cf6195`
- **License:** MIT, Copyright (c) 2025 Jesse Vincent (see [LICENSE](LICENSE))
- **Install method:** `npx skills add` pinned to the commit above, with
  `--skill brainstorming --skill writing-plans --skill verification-before-completion --skill receiving-code-review -a claude-code -y --no-gitignore`
- **Lock file:** `skills-lock.json` at the repository root records each skill's source, commit, path, and content hash.

Canonical skill folders live in `.agents/skills/<name>/`. Claude Code discovers them through the `.claude/skills`
symlink, which resolves to `../.agents/skills`.

## Installed skills

| Skill                            | Assigned agents                                                                                                                | Use                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `brainstorming`                  | `team-lead`, `skill-architect`                                                                                                 | Clarify vague intake and explore design options before the design gate               |
| `writing-plans`                  | `team-lead`, `skill-architect`                                                                                                 | Structure design tasks and dependencies into `design.md` and the `run.md` task board |
| `verification-before-completion` | `team-lead`, `skill-architect`, `golang-author`, `package-author`, `source-researcher`, `repo-steward`, `verifier`, `reviewer` | Ground completion and evidence claims in observed commands and results               |
| `receiving-code-review`          | `golang-author`, `package-author`, `repo-steward`                                                                              | Process verifier/reviewer rework findings with rigor                                 |

## Repository overrides

These skills come from upstream and are kept **unmodified** so `npx skills check` and hashes stay clean. When a skill's
process differs from this repository, the repository wins:

- `AGENTS.md`, `.agents/README.md`, and the assigned handoff override skill guidance on output paths, permissions,
  verification, and Git rules.
- Where an upstream skill references `superpowers:<name>`, use the installed project skill `<name>` under
  `.agents/skills/` when present; ignore references to uninstalled execution skills (`subagent-driven-development`,
  `executing-plans`, `using-git-worktrees`) and use this repo's `build` → `verify` → `review` pipeline instead.
- Write design and plan artifacts under `.agents/runs/<run>/` (for example `design.md` and handoffs), never under
  `docs/superpowers/`.
- Where a skill tells you to ask your human partner, teammates send the question to `main` (the lead) with
  `SendMessage`; the lead owns user communication.
- Do not create worktrees, commit, push, merge, or open pull requests from a vendored skill; follow `AGENTS.md` Git
  rules and the lead's instructions.

## Updating

Vendored files are not edited by hand. To update, run `npx skills update` (or re-run the pinned `npx skills add` command
with a newer commit), verify `.claude/skills` still symlinks to `.agents/skills`, update the pinned commit here, and run
`npm run check:agents` plus `npx skills check`.

Authored Markdown in `.agents/` (including this README) is Prettier-checked by `npm run check:agents`; vendored skill
folders keep their upstream formatting.
