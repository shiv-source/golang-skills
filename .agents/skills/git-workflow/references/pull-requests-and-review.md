# Pull requests and review

Read when opening or updating a pull request, requesting or responding to review, handling automated skill pull
requests, or merging. Git policy lives in [SKILL.md](../SKILL.md) and
[branching-and-commits.md](branching-and-commits.md); the contributor workflow lives in
[CONTRIBUTING.md](../../../../CONTRIBUTING.md); the template is
[`.github/pull_request_template.md`](../../../../.github/pull_request_template.md); checks live in
[verification.md](../../golang-skills-maintainer/references/verification.md); CI, label, and release behavior lives in
[repo-operations.md](../../golang-skills-maintainer/references/repo-operations.md). Security trust rules live in
[SECURITY.md](../../../../SECURITY.md).

## Hard rules

- Push, open, update, or merge a pull request only when the user explicitly asks. Never auto-merge, force-push, bypass
  branch protection, or rewrite published history.
- Never commit or open a PR from `main`; branch from latest `origin/main` first. Target `main` with one focused PR per
  task and record exact verification commands and observed results.
- Never include secrets, personal data, private URLs, or scratch output in a branch, PR body, or review comment; use
  `<redacted>`.
- Do not hand-edit vendored `.agents/skills/<name>/**` files or shortcut lock updates; owner-managed workflows and
  documented commands own them.

## Before opening a PR

1. Confirm the branch is not `main`, was created from latest `origin/main`, commits are focused and conventional, and
   the working tree is clean apart from ignored scratch (`git status --porcelain=v1`; check
   `git ls-files --others --exclude-standard`).
2. Run every check required by the change class in
   [verification.md](../../golang-skills-maintainer/references/verification.md) and the
   [Definition of Done](../../../../AGENTS.md). Include docs, Repo Map, link, budget, JSON, workflow, tooling, and
   Go/Echo fixture checks that apply; state manual or waived checks with the reason.
3. Review the final diff against its owners: no stale duplicated rules, no untracked non-ignored files, no scratch, no
   secrets, and no unintended vendored changes.
4. Push only when asked, without force: `git push -u origin <branch>`. Open the PR against `main` only when asked, for
   example `gh pr create --base main --head <branch>` using the repository template.

## PR description

Use the sections in [`.github/pull_request_template.md`](../../../../.github/pull_request_template.md):

- **Summary:** one to three bullets on what changed, why, and the linked issue (`Closes #123` when applicable).
- **What changed:** group changes by area when multi-area; name contract, generated, or lock changes explicitly. Area
  labels apply automatically for same-repository PRs; Dependabot PRs are handled manually.
- **Review guide:** suggested read order, the riskiest or contract-sensitive parts, and anything deliberately out of
  scope.
- **Verification:** exact commands and observed results from the repository root; remove inapplicable rows and mark
  manual checks as manual with the reason.
- **Risk and follow-ups:** known limitations, pre-existing issues, migration or rollback notes, and follow-up work.
- **Checklist:** confirm the Definition of Done, docs/Repo Map updates, verification evidence, and absence of secrets,
  scratch files, or vendored edits.

For security-sensitive changes (workflows, trusted snapshot execution, permissions, secrets, or published skills),
describe the trust boundary and the evidence that it is preserved.

## Review process

- **As reviewer:** check the implementation against the plan, owners, and Definition of Done, not just the diff. Read
  the changed code and its callers, verify behavior and error paths, check type/memory safety and tests for real
  behavior, and review security/trust implications. Record findings by severity with file and line, why it matters, and
  the concrete fix; acknowledge what is sound and give a clear merge verdict. Use the vendored `receiving-code-review`
  discipline for rework.
- **As author:** treat review feedback as technical input. Verify each claim against the code, ask when unclear, and
  push back with evidence if a suggestion conflicts with repository policy or breaks behavior. Fix Critical issues
  immediately and Important issues before proceeding; note Minor items for follow-up. Rerun the affected checks after
  each fix, keep replies specific, and resolve threads only when addressed.
- **Roles:** in agent-team runs, writers and `repo-steward` never commit, push, open PRs, or merge; the lead performs
  requested Git mutations and reports evidence. Reviewers are read-only.

## Automated pull requests

Two scheduled workflows open machine-authored PRs as `github-actions[bot]` using `github.token`. `pull_request`
workflows do not run automatically for these PRs, so trigger `markdown.yml` manually on the branch when full CI is
wanted. Never auto-merge them.

- **Vendored-skill refresh (`chore/refresh-skills`):** review the upstream compare links, the pinned commit in
  `skills-lock.json`, the pinned-commit lines in `.agents/skills/README.md` and `docs/agent-teams.md`, and the changed
  file list; complete step 5 of the `.agents/skills/README.md` update flow when upstream helpers or skills changed.
  Validation failures open a draft PR and the run stays green; vendored files stay unmodified upstream content.
- **Skill upgrades (`chore/upgrade-golang-skills`, `chore/upgrade-package-skills`):** review the release/compare links,
  changed files, Claude report, validation summary, and manual follow-up files that still contain old version strings.
  The publisher guards paths against the trusted `HEAD` snapshot, rejects lock/tooling edits, fails red when the
  selected scope pin moved, and drafts the PR on validation failure or `MANUAL_FOLLOW_UP:`. Review the release evidence
  before merging; never merge without it. Local dry-run guidance lives in
  [skill-upgrades/README.md](../../../../skill-upgrades/README.md).

## Merging

1. Merge only when the user explicitly asks, required checks pass (or the user accepts a documented waiver), and review
   feedback is resolved or explicitly deferred. In agent teams, only the lead merges, and only on request.
2. Resolve conflicts using [safety-and-recovery.md](safety-and-recovery.md); never discard someone else's intent to make
   checks green. Re-run affected checks after conflict resolution.
3. Use the repository's configured merge method and the user's stated preference; do not force-push `main`, bypass
   protections, or rewrite published history. Delete branches only when asked.
4. After merge, report the merge result and verification evidence; leave local scratch untouched and ignored.

## PR checklist

- [ ] User explicitly requested push, PR creation/update, or merge.
- [ ] Branch is focused, commits follow conventions, and the PR targets `main` using the template.
- [ ] Verification commands and observed results are exact; manual or waived checks state the reason.
- [ ] Review comments are addressed or deferred with reasons; trust-model evidence is included when relevant.
- [ ] No secrets, personal data, scratch files, or unintended vendored changes are included.
