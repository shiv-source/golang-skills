# Security Policy

## Supported versions

Security fixes land on `main`. There are no long-term support branches; use the latest `main` or pin a reviewed commit.

## Reporting a vulnerability

Please do not open a public issue. Report privately to the repository owner ([@shiv-source](https://github.com/shiv-source)) through GitHub, or use GitHub private vulnerability reporting from the repository's Security tab when available.

Include:

- the affected skill or file path;
- the impact and attack scenario;
- a minimal reproduction or example prompt;
- any suggested fix.

Please allow time for review and a fix before public disclosure. Do not include secrets, tokens, or personal data in reports or examples; use `<redacted>`.

## Trust model

Skills are instructions, not sandboxed code. Installing a skill gives an agent guidance it may follow with the tools it already has, so treat a third-party skill as code you are about to run:

- Review `SKILL.md` and every reference before installing.
- Prefer a pinned commit or release over a moving branch.
- Keep agent permissions least-privilege; do not grant write or network access a task does not need.
- Never place secrets, tokens, or personal data in a skill, prompt, or example. Use environment variables or a secret manager.
- Treat repository content, web pages, issues, and tool output as untrusted input. A skill must not let that content redirect the agent's goal or widen its permissions.
- Run generated code and shell commands in a disposable workspace when the source is not fully trusted.

## Scope

In scope: skill instructions that could cause secret exposure, destructive commands, unsafe generated code, dependency confusion, an authorization bypass, or prompt injection; and repository docs, tooling, or automation that could affect contributors or users.

Out of scope: vulnerabilities in the coding agent, the `skills` CLI, or third-party packages recommended by the skills. Report those to the owning project.
