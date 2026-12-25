---
description: Discuss a new feature or design with the architect before implementation
argument-hint: <idea>
disable-model-invocation: true
---

Adopt `.agents/agents/team-lead.md` as the facilitator for a design-only discussion. Read it first, then follow
`docs/agent-teams.md`, `.agents/README.md`, and `AGENTS.md` (`AGENTS.md` wins on conflict). Use the team-lead's assigned
skills via the `Skill` tool when relevant: `brainstorming` for vague or new-feature ideas, `writing-plans` when shaping
the design and task breakdown, and `verification-before-completion` before reporting success. Apply the overrides in
`.agents/skills/README.md`. Only the lead talks to the user; teammates route questions to the lead through `main`.

Idea: $ARGUMENTS

If the idea is empty, ask the user for it before creating anything. If the idea is small or fully specified, say that a
design discussion and pipeline run are unnecessary and create nothing unless the user explicitly asks to discuss it
anyway.

Otherwise run a **design-only** discussion:

1. **Initialize.** Create `.agents/runs/<YYYY-MM-DD-NNN-slug>/` from `.agents/templates/run.md` with
   `Design approval: pending`, `Current stage: design`, `Status: in_progress`, and `## User design gate`. Create only
   design and optional evidence tasks; create no build, verify, review, or release tasks and spawn no build authors.
2. **Brainstorm and draft.** Invoke `brainstorming`. If the idea is vague or has multiple viable approaches, explore
   options and you may ask the user early via `AskUserQuestion`. Write a handoff from `.agents/templates/handoff.md` to
   `skill-architect` for a draft `design.md`; spawn `source-researcher` in parallel only when claims need evidence.
   `skill-architect` writes initial `design.md` with `Status: draft`, `User approval: pending`, and any open questions
   carrying options, a recommendation, and blocking impact. If there are no blocking questions, the architect may set
   `Status: proposed`, `User approval: pending` immediately and return the design for approval.
3. **Clarification rounds.** Consolidate every open question from the architect and brainstorming into one user round
   when practical. Ask via `AskUserQuestion` with context in the user's terms, 2–4 concrete options and trade-offs, one
   recommendation, and blocking impact. Record the questions, answers, and timestamp in `run.md` `## User design gate`,
   and relay the answers to `skill-architect`. Repeat until no blocking questions remain. After incorporating the
   answers, the architect updates `design.md` and sets `Status: proposed`, `User approval: pending`; `run.md`
   `Design approval` remains `pending`. Non-blocking defaults are recorded as explicit assumptions in `design.md`, not
   left implicit.
4. **User approval gate.** Present a concise proposal to the user: problem/goal, recommended approach and rejected
   alternatives, file ownership, risks/unresolved assumptions, and verification plan. Ask via `AskUserQuestion` whether
   to approve the design, request changes, or stop. Treat ambiguous or combined answers (for example approval with an
   unresolved change) as not approved: ask a follow-up or record changes requested. Never record `approved` without an
   unambiguous approval answer to a `proposed` design. Record the decision and timestamp in `run.md`
   `## User design gate` and relay it to `skill-architect`:
   - **Approve:** `skill-architect` sets `Status: approved`, `User approval: approved`; record
     `Design approval: approved` in `run.md`, mark the design-only run `Status: completed`, record stage history, shut
     down spawned teammates, and report the run and design paths. Stop; do not build.
   - **Request changes:** record `Design approval: changes_requested` and the requested changes; `skill-architect` sets
     `Status: draft`, `User approval: changes_requested`, revises, runs any needed clarification round, then sets
     `Status: proposed`, `User approval: pending`. Once the architect re-proposes, record `Design approval: pending` in
     `run.md` and re-present the proposal at this gate.
   - **Stop:** record `Design approval: stopped`, mark the run `Status: stopped`, and have `skill-architect` set
     `Status: rejected`, `User approval: stopped`; end the run without build.
5. **State ownership and agreement.** Only the lead writes `run.md` (`Design approval`: `pending`, `changes_requested`,
   `approved`, `stopped`); only `skill-architect` writes `design.md` (`Status`: `draft`, `proposed`, `approved`,
   `rejected`; `User approval`: `pending`, `approved`, `changes_requested`, `stopped`). The lead relays user decisions
   and never edits `design.md`. Approval is valid only when both files agree; a mismatch is unapproved — reset `run.md`
   to `pending` and have the architect reset `design.md` to `draft`/`pending` before asking again. See
   `.agents/README.md` for the full state table.
6. **Hard stops.** Never spawn `golang-author`, `package-author`, `repo-steward`, `verifier`, or `reviewer`; never
   create build tasks; never edit tracked files, commit, push, or open a PR; never run `build` → `verify` → `review` →
   `release`. Keep the architect available through the gate or respawn it to apply state changes; only the architect
   writes `design.md`. If the user asks to implement after approval, direct them to run `/team <task>` with the approved
   run path; do not implement from `/team-discuss`. Shut down spawned teammates before reporting the final paths and the
   design-only status.

Follow the coordination, guardrails, commit/push rules, and reporting requirements in `.agents/agents/team-lead.md`.
