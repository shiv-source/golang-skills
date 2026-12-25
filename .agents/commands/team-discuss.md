---
description: Discuss a new feature or design with the architect before implementation
argument-hint: <idea>
disable-model-invocation: true
---

Adopt `.agents/agents/team-lead.md` as facilitator for a design-only discussion; follow it, `.agents/README.md` (full
gate loops and state table), and `AGENTS.md` (`AGENTS.md` wins; `.agents/skills/README.md` overrides). Use
`brainstorming` only for vague or multi-option design work, `writing-plans` for non-trivial multi-task breakdowns, and
`verification-before-completion` before completion claims. Only the lead talks to the user and invokes
`AskUserQuestion`; teammates route questions to `main`.

Idea: $ARGUMENTS

If the idea is empty, ask the user for it before creating anything. If it is small or fully specified, say a design
discussion and pipeline run are unnecessary and create nothing unless the user explicitly asks to discuss it anyway.

1. **Initialize.** Create `.agents/runs/<YYYY-MM-DD-NNN-slug>/` from `.agents/templates/run.md` with
   `Design approval: pending`, `Current stage: design`, `Status: in_progress`, and `## User design gate`; create design
   and optional evidence tasks only, with no build, verify, review, or release tasks and no build authors. Spawn only
   `skill-architect` and, when claims need evidence, `source-researcher`.
2. **Draft and clarify.** Hand off to `skill-architect` for `design.md`; it is the sole writer of `design.md` (keep or
   respawn the architect through the gate). Consolidate open questions with context in the user's terms, 2–4 options and
   trade-offs, one recommendation, and blocking impact; ask once per round, record answers in `run.md`, relay them to
   the architect, and repeat until no blocking questions remain.
3. **Approval gate.** Present the proposal (problem/goal, approach and rejected alternatives, ownership, risks,
   verification plan) and ask approve, request changes, or stop. Never record `approved` without an unambiguous approval
   answer; treat ambiguous or combined answers as not approved. Record decisions in `run.md` and relay them to
   `skill-architect`; approval marks the run `Status: completed`, changes loop to `changes_requested`, and stop sets
   `stopped`. Only the lead writes `run.md`; a mismatch resets to `pending`/`draft`.
4. **Stop without build.** On approval, record stage history, shut down spawned teammates, report the run and design
   paths, and stop. `/team-discuss` is design-only: never create build tasks, spawn build authors, edit tracked files,
   commit, push, or open a PR. If the user asks to implement, direct them to `/team <task>` with the approved run path.

Follow `.agents/agents/team-lead.md` and `.agents/README.md` for full loops, transitions, and guardrails.
