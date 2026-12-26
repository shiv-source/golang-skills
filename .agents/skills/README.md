# Agent skills

`.agents/skills/` contains two kinds of skills: four **vendored upstream skills** pinned in `skills-lock.json`, and two
**project skills** authored in this repository. Claude Code discovers all of them through the `.claude/skills` symlink,
which resolves to `../.agents/skills`.

## Vendored skills

These four skills are copied from [obra/superpowers](https://github.com/obra/superpowers) and assigned to the project
agents in `.agents/agents/*.md`; provenance, license, overrides, and update steps below apply only to these vendored
files.

### Provenance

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

Vendored skill folders live in `.agents/skills/<name>/`; each holds the upstream `SKILL.md` plus any upstream helper or
script files shipped with that skill (for example, `brainstorming` includes helper docs and `scripts/`), all unmodified
and covered by the folder's computed hash. Claude Code discovers them through the `.claude/skills` symlink, which
resolves to `../.agents/skills`.

### Installed vendored skills

| Skill                            | Assigned agents                                                                                                                | Use                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `brainstorming`                  | `team-lead`, `skill-architect`                                                                                                 | Clarify vague intake and explore design options before the design gate               |
| `writing-plans`                  | `team-lead`, `skill-architect`                                                                                                 | Structure design tasks and dependencies into `design.md` and the `run.md` task board |
| `verification-before-completion` | `team-lead`, `skill-architect`, `golang-author`, `package-author`, `source-researcher`, `repo-steward`, `verifier`, `reviewer` | Ground completion and evidence claims in observed commands and results               |
| `receiving-code-review`          | `golang-author`, `package-author`, `repo-steward`                                                                              | Process verifier/reviewer rework findings with rigor                                 |

### Repository overrides

These skills come from upstream and are kept **unmodified** so `npx skills check` and hashes stay clean. When a skill's
process differs from this repository, the repository wins:

- `AGENTS.md`, `.agents/README.md`, the `git-workflow` project skill, and the assigned handoff override skill guidance
  on output paths, permissions, verification, and Git workflow.
- Where an upstream skill references `superpowers:<name>`, use the installed project skill `<name>` under
  `.agents/skills/` when present; ignore references to uninstalled execution skills (`subagent-driven-development`,
  `executing-plans`, `using-git-worktrees`) and use this repo's `build` → `verify` → `review` pipeline instead.
- Write design and plan artifacts under `.agents-runs/<run>/` (for example `design.md` and handoffs), never under
  `docs/superpowers/`.
- Where a skill tells you to ask your human partner, teammates send the question to `main` (the lead) with
  `SendMessage`; the lead owns user communication.
- Do not create worktrees, commit, push, merge, or open pull requests from a vendored skill; follow the `git-workflow`
  project skill and the lead's instructions.

### Updating

Vendored files are not edited by hand. Keep the lock-listed entries on one shared commit.

**Automated weekly refresh.** `.github/workflows/refresh-skills.yml` runs every Sunday at 02:00 UTC and on manual
`workflow_dispatch`, checking out the default branch. It stops without touching `chore/refresh-skills` while a pull
request from that branch is open, so manual edits on an open PR are preserved; it opens no PR when the update leaves the
working tree clean. Otherwise it runs the pinned CLI (`SKILLS_CLI_VERSION`, currently 1.12.2) without credentials, reads
the vendored skill names, sources, and shared commit from `skills-lock.json`, and runs `tools/refresh-skills/cli.ts` to
validate lock metadata and skill hashes, sync the pinned commit in this README and `docs/agent-teams.md`, and reject
changed paths outside the lock's skill folders; project and custom skills are never modified. Changes are staged and
re-verified before and after validation, so unexpected paths abort without a PR. Formatting is check-only (Prettier on
`docs/agent-teams.md`, this README, and `tools/**/*.ts`), and vendored skill folders are excluded from Prettier by
pattern in `.prettierignore`; the workflow never formats installed skills. Validation is TypeScript-based:
`npx tsx --test tools/refresh-skills/tests`, Prettier, markdownlint, `npx skills check`, `jq empty skills-lock.json`,
and `git diff --cached --check HEAD`; the workflow has no Python step. Guard or hash failures abort with a red run and
no PR. If a post-update validation check fails, the workflow still pushes a draft PR containing the failing output;
otherwise it creates a ready PR. Publish uses pinned `peter-evans/create-pull-request` with the default `github.token`
and the `github-actions[bot]` commit identity; no repository secret is required. The PR gets `deps`, `agents`, `docs`
labels and the repository-owner assignee when a user. Because PRs opened with `GITHUB_TOKEN` do not trigger
`pull_request` workflows, full repository checks do not run automatically on bot PRs; trigger `markdown.yml` manually on
the PR branch when reviewing. Repository prerequisite: **Settings → Actions → General → Workflow permissions → Allow
GitHub Actions to create and approve pull requests** must be enabled. The update, validation, and commit steps never
receive a token; `github.token` is used for the read-only owner lookup and publish. The workflow runs step 1 and the
automated parts of steps 3–4, while steps 2 and 5 remain manual review (the PR body lists changed files and validation
output).

1. Run `npx skills update -p -y` (observed flags: `-p` updates project skills only; `-y` skips the scope prompt), or
   re-run the verified add flow. Do not hand-edit vendored files.
2. Review `git diff skills-lock.json`, `git status --short`, and `npx skills list`; confirm the intended commit, hashes,
   and skill folders changed, and confirm `.claude/skills` is still a symlink to `../.agents/skills`.
3. Update the pinned commit in both `.agents/skills/README.md` and `docs/agent-teams.md` to the new shared commit in
   `skills-lock.json`. `npm run check:agents` fails until the lock and both docs agree.
4. Run `npx skills check`, `npm run check:agents`, and `jq empty skills-lock.json`; record the observed results.
5. If helper files or skills changed, update assignments and overrides in this README and the roster/tables in
   `docs/agent-teams.md`; keep all lock entries on one shared commit.

`npm run check:agents` validates the lock schema, shared commit, hashes, and both pinned SHA references.

Authored Markdown in `.agents/` (including this README and the project skills below) is Prettier-checked by
`npm run check:agents`; vendored skill folders keep their upstream formatting and are excluded by pattern in
`.prettierignore` (the README and project skills remain checked).

## Project skills

Two project skills are authored in this repository and maintained here:

- `golang-skills-maintainer` (`.agents/skills/golang-skills-maintainer/`) holds maintainer procedure for product skills,
  repository policy, verification, and repository operations:
  - [SKILL.md](golang-skills-maintainer/SKILL.md) — router and hard-rule guard.
  - [skill-authoring.md](golang-skills-maintainer/references/skill-authoring.md) — product skill contract and Go content
    rules.
  - [verification.md](golang-skills-maintainer/references/verification.md) — verification matrix, commands, fixtures,
    and smoke/waiver rules.
  - [repo-operations.md](golang-skills-maintainer/references/repo-operations.md) — docs, Repo Map, CI/tooling, agent
    assets, and release checks.
- `git-workflow` (`.agents/skills/git-workflow/`) holds repository Git procedure:
  - [SKILL.md](git-workflow/SKILL.md) — router and hard-rule guard.
  - [branching-and-commits.md](git-workflow/references/branching-and-commits.md) — branches, staging, commit messages,
    and pre-commit verification.
  - [pull-requests-and-review.md](git-workflow/references/pull-requests-and-review.md) — PRs, review, automated skill
    PRs, and merging.
  - [releasing.md](git-workflow/references/releasing.md) — tag-driven release procedure for golang-skills versions.
  - [safety-and-recovery.md](git-workflow/references/safety-and-recovery.md) — recovery, conflicts, rejected pushes, and
    secret/scratch leaks.

These project skills are **not vendored**: they are not in `skills-lock.json`, are never updated or checked by
`npx skills` update/install flows, and are not assigned through agent `skills:` frontmatter (role prompts point directly
at the relevant reference). `tools/check_agent_assets` allowlists them through `PROJECT_SKILLS`, validates their
frontmatter and required references, and enforces their raw-character ceilings.
