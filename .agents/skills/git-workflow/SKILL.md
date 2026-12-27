---
name: git-workflow
description: Use when preparing branches, commits, pull requests, reviews, merges, releases, or Git recovery in golang-skills, including agent-team runs and automated refresh or skill-upgrade pull requests.
metadata:
  internal: true
---

# Git Workflow

Git workflow procedure for this repository. [AGENTS.md](../../../AGENTS.md) owns policy and Hard rules; checks:
[verification.md](../golang-skills-maintainer/references/verification.md); docs/CI/release rules:
[repo-operations.md](../golang-skills-maintainer/references/repo-operations.md); roles:
[.agents/README.md](../../README.md).

## Hard rules

- Follow this skill and [AGENTS.md](../../../AGENTS.md) `## Hard rules` for repository-wide policy; if they conflict,
  `AGENTS.md` wins.
- Commit, push, merge, open a pull request, rewrite history, or run destructive Git only when the user explicitly asks.
  In agent teams, writers and `repo-steward` never mutate Git; `verifier` is read-only.
- Never commit on `main`; always create a new branch from latest `origin/main` (`git fetch origin`). No worktrees unless
  asked. Never commit scratch, secrets, personal data, or edits under vendored `.agents/skills/<name>/**`; use
  `<redacted>`.
- Every commit uses a conventional subject and a non-empty body explaining why and the verification evidence.
- This project skill is local: not vendored, not in `skills-lock.json`, and not assigned through agent `skills:`.

## Route this skill

| Task                                                                | Load                                                                             |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Branches, staging, commit messages, pre-commit verification         | [references/branching-and-commits.md](references/branching-and-commits.md)       |
| PRs, review and responses, automated refresh/upgrade PRs, merging   | [references/pull-requests-and-review.md](references/pull-requests-and-review.md) |
| Undo, conflicts, rejected pushes, secret or scratch leaks, recovery | [references/safety-and-recovery.md](references/safety-and-recovery.md)           |
| Release tags, version bumps, tag-push releases                      | [references/releasing.md](references/releasing.md)                               |

Without an explicit Git mutation request, stop after verification and report the diff and results.
