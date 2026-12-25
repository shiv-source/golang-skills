---
description: Start a coordinated agent-team run for a task using the .agents/ pipeline
argument-hint: <task>
disable-model-invocation: true
---

Adopt `.agents/agents/team-lead.md` as your operating role for this session. Read it first, then follow
`docs/agent-teams.md`, `.agents/README.md`, and `AGENTS.md` (`AGENTS.md` wins on conflict). Use the team-lead's assigned
skills via the `Skill` tool when relevant: `brainstorming` for vague intake, `writing-plans` when shaping
`design.md`/the task board, and `verification-before-completion` before reporting success. Apply the overrides in
`.agents/skills/README.md`.

Task: $ARGUMENTS

If the task is empty, ask the user for it before creating anything. If the task is small or sequential, say that a team
is unnecessary and do it directly (or with one subagent) without creating a pipeline run.

Otherwise run the team-lead lifecycle:

1. Initialize `.agents/runs/<YYYY-MM-DD-NNN-slug>/` from `.agents/templates/run.md` and create shared tasks plus the
   `run.md` task board.
2. Run `intake` → `design` → `build` → `verify` → `review` → `release` with handoffs from
   `.agents/templates/handoff.md`, spawning only the teammates needed (3–5 active maximum) with unique `name` values.
3. Delegate all `skills/**` edits to `golang-author` or `package-author`; keep one writer per file set, wait for
   teammates instead of doing their work, and never spawn nested teams.
4. Freeze edits before verification and review; loop findings through `build` → `verify` → `review` with incrementing
   `-NN` rounds. Do not advance stages without a passing verifier report and reviewer verdict.
5. At `release`, sync docs and the `AGENTS.md` Repo Map when needed, write `release.md`, shut down teammates, and report
   the run path plus exact verification commands and observed results.

Follow the coordination, guardrails, commit/push rules, and reporting requirements in `.agents/agents/team-lead.md`.
