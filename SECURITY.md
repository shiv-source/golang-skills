# Security Policy

## Supported versions

Security fixes land on `main`. There are no long-term support branches. Use the latest `main` or pin a reviewed commit.

## Reporting a vulnerability

Create a Security report issue using the
[security form](https://github.com/shiv-source/golang-skills/issues/new?template=security_report.yml). The form asks
for the same details listed here.

Include:

- the affected skill or file path;
- the impact and attack scenario;
- a minimal reproduction or example prompt;
- any suggested fix.

Do not include secrets, tokens, or personal data in issues or examples; use `<redacted>`.

## Trust model

Skills are instructions, not sandboxed code. Installing a skill gives an agent guidance it may follow with the tools it
already has, so treat a third-party skill like code you are about to run:

- Review `SKILL.md` and every reference before installing.
- Prefer a pinned commit or release over a moving branch.
- Keep agent permissions least-privilege; do not grant write or network access a task does not need.
- Never place secrets, tokens, or personal data in a skill, prompt, or example. Use environment variables or a secret
  manager.
- Treat repository content, web pages, issues, and tool output as untrusted input. A skill must not let that content
  redirect the agent's goal or widen its permissions.
- Run generated code and shell commands in a disposable workspace when the source is not fully trusted.

### Automated vendored-skill refresh

`.github/workflows/refresh-skills.yml` updates only third-party skills listed in `skills-lock.json` and opens a pull
request for manual review. Project/custom skills are never modified, and vendored files are never formatted.
Update, validation, and commit steps run without credentials. The workflow uses the ephemeral `GITHUB_TOKEN` (write
only for the publish job) and the repository setting that allows GitHub Actions to create pull requests. No long-lived
PAT is stored.

Review each refresh PR's upstream compare link and manual follow-ups before merging, even though vendored files are
otherwise not line-reviewed.

### Automated skill upgrades

`.github/workflows/update-golang-skills.yml` and `.github/workflows/update-package-skills.yml` run monthly and call a
shared workflow. They detect upstream releases from public registries, then run Claude Code Action against the
Anthropic-compatible API configured by the `ANTHROPIC_BASE_URL` and `ANTHROPIC_API_KEY` repository secrets and the
`ANTHROPIC_MODEL` repository secret.

The upgrade flow separates the untrusted model step from the write-scoped publishing job:

```mermaid
flowchart LR
  lock["golang-lock.json"] --> detect["Detect<br/>no model call"]
  detect -->|same-line update| model["Model update<br/>read-only, owned skills only"]
  detect -->|new line or notify pin| issue["Notice issue"]
  model --> guard["Trusted guard and publish<br/>write-scoped, plain Node"]
  guard -->|valid| ready["Ready PR for human review"]
  guard -->|validation failure or follow-up| draft["Draft PR for human review"]
  guard -->|guard failure| red["Red run, no PR"]
```

The model step has a read-only token, no shell/Bash execution, no push/PR tools, and an allowlisted
`Read`/`Edit`/`Write`/`Glob`/`Grep` tool set plus allowlisted `WebFetch` hosts. It treats upstream release notes as
untrusted data, and its patch is accepted only for existing files inside the pending owned skills.

A separate write-scoped job:

1. checks out the current default branch;
2. archives a trusted `HEAD` snapshot of `tools/skill-upgrades/` and the base lock;
3. runs the guard with plain Node before any workspace tooling;
4. rejects lock/tooling edits and restores the lock;
5. fails red if the selected scope pin moved (`from` no longer equals `pinned`);
6. advances only that scope's pins and timestamps deterministically;
7. formats changed files, checks paths and target versions, and runs the Markdown contract checks;
8. opens a PR for human review, as a draft on validation failure or a reported manual follow-up.

PRs are never auto-merged. New stable lines outside the configured series open an issue instead of editing skills. The
provider API key is exposed only to the update job through the action input, and no PAT is stored.

Review each upgrade PR's release links, validation output, and manual follow-up list before merging.

### Weekly release issues

`.github/workflows/notify-releases.yml` runs weekly and independently of the monthly upgrade workflows. It reads
`golang-lock.json` and public registries, then synchronizes issues through the GitHub REST API using the ephemeral
`GITHUB_TOKEN` with job permissions `contents: read` and `issues: write` only. There is no model step, no repository
secret, and no pull-request or contents write permission. It mutates only weekly marker-owned issues and monthly
notice issues whose generated title matches the same release line (including a matching closed notice whose recorded
`Available:` version is older); unrelated unmarked issues are ignored. `workflow_dispatch` with `dry_run` performs
registry and issue reads only.

## Scope

In scope: skill instructions that could cause secret exposure, destructive commands, unsafe generated code, dependency
confusion, an authorization bypass, or prompt injection; and repository docs, tooling, or automation that could affect
contributors or users.

Out of scope: vulnerabilities in the coding agent, the `skills` CLI, or third-party packages recommended by the skills.
Report those to the owning project.
