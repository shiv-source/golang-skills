## Summary

<!-- 1–3 bullets: what changed and why. Link the issue, e.g. "Closes #123". -->

## What changed

<!--
Group by area; a small table works well for multi-area PRs:

| Area | Files | What to know |
| --- | --- | --- |

Area labels apply automatically for same-repository PRs; Dependabot PRs are skipped and labeled manually.
-->

## Review guide

<!--
Suggested read order (commit groups or hashes for multi-commit branches), the riskiest or most contract-sensitive
parts, and anything deliberately out of scope.
-->

## Verification

<!--
Exact commands and observed results from the repo root; delete rows that do not apply.
- Agent assets: `npm run check:agents` when `.agents/**`, `.claude/**`, `docs/agent-teams.md`, `tools/**`,
  `package*.json`, or `tsconfig.json` change.
- JSON: `jq empty` when agent assets, scaffold, or JSON change.
- GitHub templates: `npx prettier --check .github` when `.github/**` changes.
- Whitespace: `git diff --check main` plus the untracked trailing-whitespace check in the full matrix.
- Go fixtures: fixture commands when Go/Echo examples change.
Mark manual checks "manual" with the reason. Full matrix:
`.agents/skills/golang-skills-maintainer/references/verification.md`.
-->

| Check            | Command                                                                                           | Result |
| ---------------- | ------------------------------------------------------------------------------------------------- | ------ |
| Markdown         | `npm run check:md`                                                                                |        |
| Agent assets     | `npm run check:agents`                                                                            |        |
| JSON             | `jq empty .claude/settings.json skills-lock.json golang-lock.json schema/golang-lock.schema.json` |        |
| GitHub templates | `npx prettier --check .github`                                                                    |        |
| Whitespace       | `git diff --check main`                                                                           |        |
| Go fixtures      |                                                                                                   |        |

## Risk and follow-ups

<!-- What could break, known nits, pre-existing issues, or follow-up work left out of scope. -->

## Checklist

- [ ] `AGENTS.md` Definition of Done met for the changed areas.
- [ ] Docs, Repo Map, frontmatter, headings, and budgets updated where required.
- [ ] Verification names exact commands and observed results; manual or waived checks state the reason.
- [ ] No secrets, personal data, scratch files, or edits under vendored `.agents/skills/<name>/**`.
