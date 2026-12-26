# Security Policy

## Supported versions

Security fixes land on `main`. There are no long-term support branches; use the latest `main` or pin a reviewed commit.

## Reporting a vulnerability

Create a Security report issue using the [security form](https://github.com/shiv-source/golang-skills/issues/new?template=security_report.yml). The form mirrors the fields below.

Include:

- the affected skill or file path;
- the impact and attack scenario;
- a minimal reproduction or example prompt;
- any suggested fix.

Do not include secrets, tokens, or personal data in issues or examples; use `<redacted>`.

## Trust model

Skills are instructions, not sandboxed code. Installing a skill gives an agent guidance it may follow with the tools it already has, so treat a third-party skill as code you are about to run:

- Review `SKILL.md` and every reference before installing.
- Prefer a pinned commit or release over a moving branch.
- Keep agent permissions least-privilege; do not grant write or network access a task does not need.
- Never place secrets, tokens, or personal data in a skill, prompt, or example. Use environment variables or a secret manager.
- Treat repository content, web pages, issues, and tool output as untrusted input. A skill must not let that content redirect the agent's goal or widen its permissions.
- Run generated code and shell commands in a disposable workspace when the source is not fully trusted.

### Automated vendored-skill refresh

`.github/workflows/refresh-skills.yml` updates only third-party skills listed in `skills-lock.json` and opens a pull request for manual review; project/custom skills are never modified and vendored files are never formatted. Update, validation, and commit steps run without credentials; the workflow uses the ephemeral `GITHUB_TOKEN` (write only for the publish job) and the repository setting allowing GitHub Actions to create pull requests. No long-lived PAT is stored. Review each refresh PR's upstream compare link and manual follow-ups before merging even though vendored files are otherwise not line-reviewed.

### Automated skill upgrades

`.github/workflows/update-golang-skills.yml` and `update-package-skills.yml` (monthly) call a shared workflow that
detects upstream releases from public registries, then runs Claude Code Action against the Anthropic-compatible API
configured by the `ANTHROPIC_BASE_URL`, `ANTROPIC_API_KEY`, and `MODEL` repository secrets. The model step has a
read-only token, no shell/Bash execution, no push/PR tools, and an allowlisted `Read`/`Edit`/`Write`/`Glob`/`Grep`
tool set plus allowlisted `WebFetch` hosts; it treats upstream release notes as untrusted data and its patch is accepted
only for existing files inside the pending owned skills. A separate write-scoped job checks out the current default
branch, archives a trusted HEAD snapshot of `tools/skill-upgrades/` and the base lock and runs the guard with plain
Node before running workspace tooling, rejects lock/tooling edits, restores the lock, fails red if the selected scope pin moved (`from` no longer equals
`pinned`), advances only that scope's pins/timestamps deterministically, formats changed files, checks paths and target
versions, runs the Markdown contract checks, and opens a PR (draft on validation failure or reported manual follow-up)
for human review; PRs are never auto-merged. New stable lines outside the configured series open an issue instead of
editing skills. The provider API key is exposed only to the update job through the action input, and no PAT is stored.
Review each upgrade PR's release links, validation output, and manual follow-up list before merging.

## Scope

In scope: skill instructions that could cause secret exposure, destructive commands, unsafe generated code, dependency confusion, an authorization bypass, or prompt injection; and repository docs, tooling, or automation that could affect contributors or users.

Out of scope: vulnerabilities in the coding agent, the `skills` CLI, or third-party packages recommended by the skills. Report those to the owning project.
