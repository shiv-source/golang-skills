# Safety and recovery

Read when Git state is unexpected, a command could lose work, conflicts or rejected pushes appear, or a secret or
scratch file may have been staged or committed. Git policy lives in [SKILL.md](../SKILL.md);
[AGENTS.md](../../../../AGENTS.md) `## Hard rules` still apply; trust rules live in
[SECURITY.md](../../../../SECURITY.md); role and Git-rights boundaries live in [.agents/README.md](../../../README.md)
and [docs/agent-teams.md](../../../../docs/agent-teams.md).

## Hard boundaries

- Never commit on `main`; always create a new branch from latest `origin/main` before committing.
- Never run destructive or history-changing Git unless the user explicitly asks: no `git reset --hard`,
  `git clean -fdx`, `git checkout -- .`, blanket `git restore .`, `git push --force`/`--force-with-lease`, `git rebase`
  of shared history, `git commit --amend` of published commits, branch/tag deletion, or history rewrite.
- Preserve user and teammate work. Do not stash, drop, clean, or overwrite uncommitted changes to make a command
  succeed; stop and report instead.
- In agent teams, writers and `repo-steward` never mutate Git; `verifier` runs read-only checks; only the lead runs
  `git add`/`git commit`/push/merge/PR and only when the user explicitly asks.
- Use `git switch` for branches and explicit pathspecs; do not use worktrees unless asked. Never commit `.agents-runs/`,
  `.plans/`, `.superpowers/`, `.playwright-mcp/`, `node_modules/`, or `__pycache__/`.
- Never place secrets, tokens, personal data, or private URLs in a commit, branch name, PR, issue, or log; use
  `<redacted>`.

## State inspection first

Before any risky action, inspect and report:

```bash
git status --porcelain=v1
git branch --show-current
git log --oneline -5
git diff --name-status main
git diff --cached --name-status
git ls-files --others --exclude-standard
```

Check whether a merge, rebase, cherry-pick, or revert is in progress (`git status`), and whether HEAD is detached.
Read-only commands such as `git diff`, `git show`, `git log`, and `git reflog` are always safe; do not start a second
operation while one is unfinished.

## Recovery procedures

### Unstage or undo local edits

- Unstage without losing worktree changes: `git restore --staged <path>` (or `git restore --staged .` only after
  confirming the staged set).
- Discard only the user's own confirmed uncommitted changes, with explicit approval; prefer showing the diff and asking
  first. Never discard changes you did not create or cannot identify.

### Wrong branch or accidental commit on `main`

- If work was accidentally committed on `main` before pushing, create a branch at that commit to keep it
  (`git switch -c fix/<slug>`), then ask whether to move local `main` back to `origin/main`; if approved, run
  `git branch -f main origin/main` while on the new branch (never force-push). Never delete or reset commits to move
  work. Create new branches from latest `origin/main`, not from the polluted local `main`.
- If work was committed on another wrong local branch, create a branch at the current commit to keep it
  (`git switch -c fix/<slug>`), then return to the intended branch; do not delete or reset commits to move work.
- On a dirty tree that blocks switching, do not force the switch or stash unasked; report the files and ask.
- If the last commit is local, unpublished, and the user asks to change it, `git commit --amend` is allowed only after
  confirming it was never pushed. Never amend published commits.

### Revert published work

Use `git revert <sha>` to add a new commit that reverses a published commit; resolve conflicts normally and rerun
affected verification. Never rewrite published history (no reset, rebase, force-push, or history filter) unless the user
explicitly directs a coordinated rewrite.

### Recover lost commits or branches

`git reflog` is read-only and records recent HEAD movement. Recreate a branch at the desired commit
(`git switch -c <branch> <sha>`) after confirming the commit with `git show`. Do not prune reflog entries or run
`git gc` while recovering; ask for help before destructive cleanup.

### Merge, rebase, or cherry-pick conflicts

Stop, inspect `git status` and the conflicted files, and resolve by preserving both intents; never take `--ours` or
`--theirs` wholesale without reviewing the result. Run the affected checks after resolution, stage resolved paths, and
continue with `--continue` (or use `--abort`/`git revert --abort` only when it cannot lose unrelated changes). If a
rebase targets a shared branch, stop and ask before continuing.

### Push rejected (non-fast-forward)

Fetch and inspect the remote history; never force-push. If the branch is a private feature branch, rebase or merge
locally only when the user asks and no one else depends on it, resolve conflicts, rerun checks, and push normally. For
`main` or shared branches, stop and report the divergence.

### Secret, scratch, or generated file staged or committed

1. Stop before pushing. Do not paste the value into chat, an issue, or a PR; reference it with `<redacted>`.
2. If it is staged only, unstage the path and remove it from the commit plan.
3. If it is in an unpublished local commit and the user approves, remove it from the commit (amend/reset only before
   push); verify `git show --stat` and the staged diff no longer contain it.
4. If it was pushed or a real credential was exposed, treat the credential as compromised: tell the user to rotate it,
   and rewrite history only with explicit approval and coordination (for example `git filter-repo`/BFG on a fresh
   clone). Never rewrite shared history on your own.
5. Do not commit generated or scratch files to hide a dirty tree; add them to `.gitignore` only when repository policy
   requires it and the owner docs agree.

### Detached HEAD or interrupted operation

Create a branch at HEAD to preserve work (`git switch -c <recovery-branch>`), inspect `git status`, and complete or
abort the operation explicitly (`--continue`/`--abort`). Verify the working tree and branch before starting a new
operation.

## Safety checklist

- [ ] The user explicitly authorized any Git mutation or destructive/recovery command.
- [ ] State was inspected before acting, and unrelated local work is preserved.
- [ ] No confirmed secret, scratch file, vendored edit, or generated output is staged or committed.
- [ ] Published history is untouched; recovery uses revert or new branches where possible.
- [ ] After recovery, `git status --porcelain=v1` and the relevant verification checks are rerun and reported.
