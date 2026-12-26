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

`.github/workflows/refresh-skills.yml` updates only third-party skills listed in `skills-lock.json` and opens a pull request for manual review; project/custom skills are never modified and vendored files are never formatted. Update, validation, and commit steps run without credentials. The long-lived `GITBUDDY_BOT_PAT_TOKEN` secret (fine-grained PAT owned by `gitbuddy-bot` with repository write access and least-privilege Contents, Pull requests, and Issues write permissions) is passed only to the pinned `peter-evans/create-pull-request` publish step. Rotate the PAT on a schedule. Review each refresh PR's upstream compare link and manual follow-ups before merging even though vendored files are otherwise not line-reviewed.

## Scope

In scope: skill instructions that could cause secret exposure, destructive commands, unsafe generated code, dependency confusion, an authorization bypass, or prompt injection; and repository docs, tooling, or automation that could affect contributors or users.

Out of scope: vulnerabilities in the coding agent, the `skills` CLI, or third-party packages recommended by the skills. Report those to the owning project.
