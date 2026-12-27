# Branching and commits

Read when starting a branch, staging changes, writing commit messages, or preparing a commit. Git policy lives in
[SKILL.md](../SKILL.md) and this reference; [AGENTS.md](../../../../AGENTS.md) `## Hard rules` still apply; contributor
steps live in [CONTRIBUTING.md](../../../../CONTRIBUTING.md); checks live in
[verification.md](../../golang-skills-maintainer/references/verification.md). This reference owns the day-to-day
procedure; link to owners instead of restating every rule.

## Hard rules

- Commit only when the user explicitly asks. Never commit on `main`; always create a new branch from latest
  `origin/main`. Do not use a worktree unless asked.
- Every commit uses a conventional subject and a non-empty body; the body explains why, summarizes the change, and
  records verification evidence or why a check is manual.
- Never rewrite published history. Never commit `.agents-runs/`, `.plans/`, `.superpowers/`, or `.playwright-mcp/`.
- Never commit secrets, tokens, personal data, private URLs, or edits under vendored `.agents/skills/<name>/**`; use
  `<redacted>` in docs, examples, and commit text.
- Preserve existing work: inspect the working tree before switching branches, staging, or discarding anything.

## Before creating a branch

1. Check state with `git status --porcelain=v1`, `git branch --show-current`, and `git log --oneline -5`. Confirm the
   current branch and whether uncommitted changes belong to the user's task. If you are on `main`, stop and create a
   branch before any commit; never commit on `main`, even for a one-line docs change.
2. If there are unrelated local changes, do not stash, switch with `--force`, or discard them; report the conflict and
   ask how to proceed.
3. Fetch the latest `origin/main` before branching (`git fetch origin main`), then create the branch directly from it:
   `git switch -c <prefix>/<slug> origin/main`. Do not branch from a stale local `main`; if the user names another base,
   use that explicitly and record why.
4. Use one focused branch per task. Existing branch names follow `feat/<slug>`, `fix/<slug>`, `docs/<slug>`,
   `refactor/<slug>`, and `chore/<slug>`; keep slugs short and lowercase with hyphens, and match the primary commit
   type. Examples in this repository include `feat/skill-upgrade-workflows`, `feat/typescript-tools`, and
   `chore/upgrade-golang-skills`.
5. Automated workflows own these branches: `chore/refresh-skills`, `chore/upgrade-golang-skills`, and
   `chore/upgrade-package-skills`. Their gates skip while an open pull request exists, so never create, reuse, or push
   to them by hand.

## Staging changes

- Confirm the branch is not `main` and was created from latest `origin/main` before staging anything.
- Review the whole diff before staging: `git status --short`, `git diff`, and `git diff --cached`. Stage explicit paths
  (`git add <path>...`); avoid `git add -A`/`git add .` unless the full change set has been reviewed.
- Confirm the staged set with `git diff --cached --stat` and `git diff --cached --check`, and list untracked files with
  `git ls-files --others --exclude-standard`.
- Never stage ignored scratch, tool output, or local environment files. Keep `node_modules/`, `__pycache__/`,
  `.agents-runs/`, `.plans/`, `.superpowers/`, and `.playwright-mcp/` untracked; do not use `git add -f` unless the user
  explicitly requests it and repository policy allows it.
- Do not hand-edit vendored `.agents/skills/<name>/**` files; the scheduled refresh workflow owns them. Local project
  skills (`.agents/skills/golang-skills-maintainer/` and `.agents/skills/git-workflow/`) are authored here.
- Treat `skills-lock.json`, `golang-lock.json`, and generated tool output as owner-managed state: change them only
  through their documented workflows/commands and include the matching validation evidence.
- When formatting or tooling rewrites files, restage the rewritten files and review `git diff --cached` again before
  committing.

## Commit messages

Use a conventional subject: `<type>(<scope>): <summary>` or `<type>: <summary>` for repository-wide changes.

- Types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`, `build`, `perf`.
- Scopes: `golang`, `golang-echo`, `golang-cobra`, `golang-jose`, `golang-pgx`, `golang-migration`,
  `golang-echo-migration`, or the owning area (`tools`, `agents`, `ci`, `docs`) when the change is not one product
  skill.
- Summary: lowercase, imperative, no trailing period, concise. Examples: `feat(golang): add ...`,
  `fix(golang-echo): correct ...`, `docs: update ...`, `refactor(golang-cobra): simplify ...`.
- Body: required for every commit; separate it from the subject with one blank line. Explain why (problem, contract,
  behavior, migration, or security impact), what changed, and record exact verification commands/results or state why a
  check is manual. Wrap near 72 columns and reference owners instead of duplicating rules.
- Template:

  ```text
  feat(golang): add bounded worker shutdown

  Why: workers could block beyond the request deadline during shutdown.
  What: add context cancellation and bounded draining in the worker guide.
  Verification: npm run check:md; npm run check:agents (passed).
  ```

- Keep commits focused and reviewable. Split unrelated layers (for example, skill content, docs contracts, and tooling
  changes) when each commit stands alone; never amend or rewrite published commits.

## Pre-commit verification

Run the change-class commands from the repository root and record the exact commands and observed results:

- Baseline: `git status --porcelain=v1`, `git diff --name-status main`, cached diff when staged, and
  `git ls-files --others --exclude-standard`; run `git diff --check main` and the untracked trailing-whitespace check
  from [verification.md](../../golang-skills-maintainer/references/verification.md).
- Markdown/docs: `npm run check:md`. Agent assets, `.claude/`, `docs/agent-teams.md`, `tools/**`, `package*.json`, or
  `tsconfig.json`: `npm run check:agents`, plus `jq empty .claude/settings.json skills-lock.json` for agent/JSON
  changes.
- Workflows: `npx prettier --check .github` and `actionlint .github/workflows/*.yml` when `.github/**` changes.
- Tooling/locks: tool tests and `typecheck` are included in `npm run check:agents`; run
  `npx tsx tools/skill-upgrades/cli.ts validate --lock golang-lock.json` when the lock changes.
- Go or Echo examples: run the matching fixture checks and report any missing toolchain or fixture as not run, not
  passed.
- Re-run the affected checks after the final edit, then confirm staged content matches what was verified.

## Commit checklist

- [ ] Branch is not `main`, is based on latest `origin/main` (or the user-named base), and is named for its change.
- [ ] Unrelated local changes were preserved, not stashed or discarded.
- [ ] Staged paths contain only intended files and no scratch, secrets, or vendored edits.
- [ ] Subject/body follow the conventional format and explain the why.
- [ ] Applicable change-class checks passed after the final edit; evidence is ready for the handoff or PR.
