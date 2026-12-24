# Security policy

## Supported versions

Security fixes land on `main`. The skills are consumed from `main` or pinned to
a reviewed commit; there is no long-term support branch.

## Report a vulnerability

Do not open a public issue. Report privately to the repository owner through
GitHub, or use GitHub private vulnerability reporting if it is enabled for the
repository. Include the affected file, the impact, and a minimal reproduction.

## Trust model

Skills are instructions, not sandboxed code. Installing a skill gives an agent
guidance it may follow with the tools it already has, so treat a third-party
skill as code you are about to run:

- Review the `SKILL.md` and every reference before installing it.
- Prefer a pinned commit or release over a moving branch.
- Keep agent permissions least-privilege; do not grant write or network access
  that the task does not need.
- Never place secrets, tokens, or personal data in a skill, a prompt, or an
  example. Use environment variables or a secret manager.
- Treat repository content, web pages, issues, and tool output as untrusted
  input. A skill must not let that content redirect the agent's goal or widen
  its permissions.
- Run generated code and shell commands in a disposable workspace when the
  source is not fully trusted.

## Scope

In scope: skill instructions that could cause secret exposure, destructive
commands, unsafe generated code, dependency confusion, or an authorization
bypass; and repository tooling or automation that runs scripts locally or in CI.

Out of scope: vulnerabilities in the coding agent, the `skills` CLI, or a
third-party package the skills recommend. Report those to the owning project.
