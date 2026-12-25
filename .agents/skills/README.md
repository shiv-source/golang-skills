# Vendored agent skills

Project skills copied from [obra/superpowers](https://github.com/obra/superpowers) and assigned to the project agents in
`.agents/agents/*.md`.

## Provenance

- **Source:** <https://github.com/obra/superpowers>
- **Pinned commit:** `522986dabe61efd8bee711a6ffe30df679cf6195`
- **License:** MIT, Copyright (c) 2025 Jesse Vincent (see [LICENSE](LICENSE))
- **Restore from lock:** run `npx skills install --frozen-lockfile -a claude-code` (help-verified flags; preview with
  `npx skills install --dry-run --frozen-lockfile -a claude-code`). Restoring replays `skills-lock.json`, and
  `npx skills check` verifies the installed skills.
- **Initial add:** run
  `npx skills add obra/superpowers --skill brainstorming --skill writing-plans --skill verification-before-completion --skill receiving-code-review -a claude-code -y --no-gitignore`.
  In observed `npx skills` 1.12.2, `add` exposes no commit-pin flag; `skills-lock.json` pins the commit, so check it
  after any add or update.
- **Lock file:** `skills-lock.json` at the repository root is the source of truth and records each skill's source,
  commit, path, and content hash. `npm run check:agents` validates the lock schema (version and fields), the shared
  commit across all entries, the computed content hashes, and that the pinned commit is recorded in both this README and
  `docs/agent-teams.md`.

Canonical skill folders live in `.agents/skills/<name>/`; each holds the upstream `SKILL.md` plus any upstream helper or
script files shipped with that skill (for example, `brainstorming` includes helper docs and `scripts/`), all unmodified
and covered by the folder's computed hash. Claude Code discovers them through the `.claude/skills` symlink, which
resolves to `../.agents/skills`.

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

Vendored files are not edited by hand. Keep all four entries on one shared commit.

1. Run `npx skills update -p -y` (observed flags: `-p` updates project skills only; `-y` skips the scope prompt), or
   re-run the verified add flow. Do not hand-edit vendored files.
2. Review `git diff skills-lock.json`, `git status --short`, and `npx skills list`; confirm the intended commit, hashes,
   and skill folders changed, and confirm `.claude/skills` is still a symlink to `../.agents/skills`.
3. Update the pinned commit in both `.agents/skills/README.md` and `docs/agent-teams.md` to the new shared commit in
   `skills-lock.json`. `npm run check:agents` fails until the lock and both docs agree.
4. Run `npx skills check`, `npm run check:agents`, and `jq empty skills-lock.json`; record the observed results.
5. If helper files or skills changed, update assignments and overrides in this README and the roster/tables in
   `docs/agent-teams.md`; keep all four entries on one shared commit.

`npm run check:agents` validates the lock schema, shared commit, hashes, and both pinned SHA references.

Authored Markdown in `.agents/` (including this README) is Prettier-checked by `npm run check:agents`; vendored skill
folders under `.agents/skills/*/` keep their upstream formatting and are excluded by `.prettierignore`.
