---
name: git-workflow
description: Use when preparing branches, commits, pull requests, reviews, merges, or Git recovery in the golang-skills repository, including agent-team runs and automated refresh or skill-upgrade pull requests.
---

# Git Workflow

Git workflow policy and procedure for this repository. [AGENTS.md](../../../AGENTS.md) owns repository-wide policy and
Hard rules; checks live in [verification.md](../golang-skills-maintainer/references/verification.md); docs, CI, and
release rules live in [repo-operations.md](../golang-skills-maintainer/references/repo-operations.md); pipeline roles
live in [.agents/README.md](../../README.md).

## Hard rules

- Follow this skill for Git workflow and [AGENTS.md](../../../AGENTS.md) `## Hard rules` for repository-wide policy; if
  they conflict, `AGENTS.md` policy wins.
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

If the user has not explicitly asked for a Git mutation, stop after verification and report the diff and results.
