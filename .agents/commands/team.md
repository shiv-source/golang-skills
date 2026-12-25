---
description: Start a coordinated agent-team run for a task using the .agents/ pipeline
argument-hint: <task>
disable-model-invocation: true
---

Adopt `.agents/agents/team-lead.md` as your operating role for this session. Read it first, then follow
`docs/agent-teams.md`, `.agents/README.md`, and `AGENTS.md` (`AGENTS.md` wins on conflict). Use the team-lead's assigned
skills via the `Skill` tool when relevant: `brainstorming` for vague or new-feature intake, `writing-plans` when shaping
`design.md`/the task board, and `verification-before-completion` before reporting success. Apply the overrides in
`.agents/skills/README.md`. Only the lead talks to the user; teammates route questions to the lead through `main`.

Task: $ARGUMENTS

If the task is empty, ask the user for it before creating anything. If the user explicitly wants only a
pre-implementation design discussion, direct them to `/team-discuss <idea>` instead.

1. **Reuse detection before creating a run.** If `$ARGUMENTS` names a `.agents/runs/<run>/` or design path, or the user
   explicitly asks to reuse a prior `/team-discuss` result, inspect that run's `run.md` and `design.md` before
   initializing anything. Verify all of:
   - the run exists and `run.md` records `Design approval: approved`;
   - `design.md` records `Status: approved` and `User approval: approved`;
   - there are no pending change requests, unresolved blocking questions, or later user answers;
   - the requested task and scope match the approved design and acceptance criteria.

   If valid and unchanged, continue that run directory instead of creating a new one: update `run.md` `Current stage` to
   `build` and `Status` to `in_progress`, add the disjoint build/verify/review ownership map and tasks, note the
   verified reuse in `## User design gate`, and record the stage transition. The recorded `/team-discuss` approval is
   the explicit user approval for this exact scope; do not ask for a second gate.

   If approval exists but new scope, changed acceptance criteria, or unresolved questions appear, do not build: clarify
   with the user, relay the change to `skill-architect` to set `design.md` to `Status: proposed`,
   `User approval: pending`, reset `run.md` `Design approval: pending`, and run the gate below again before build.

   If any check fails — the run is unapproved or stopped, `run.md` or `design.md` is missing or lacks an approval field,
   or only a design path was supplied with no verifiable approved run — never infer approval. Resume the design gate in
   that run when its `Design approval` state is `pending` or `changes_requested`; otherwise initialize a fresh run, and
   ask the user before reopening a stopped run. Do not auto-discover runs; reuse requires an explicit named path, so
   initialize a fresh run when the user did not name one.

2. **Small or sequential work.** For small or sequential work not already handled by step 1, do not create a pipeline
   run. Say a team run is unnecessary and either direct the user to do the work in a normal session or, if the user
   wants you to handle it here, show the exact intended change and confirm via `AskUserQuestion` before editing. This
   lightweight confirmation is the only gate for no-run work and is not recorded in a `design.md`. Never edit tracked
   files before that confirmation.

3. **Fresh-run intake.** Initialize `.agents/runs/<YYYY-MM-DD-NNN-slug>/` from `.agents/templates/run.md` with
   `Design approval: pending`, `Current stage: design`, `Status: in_progress`, and `## User design gate`. Create only
   design and optional evidence tasks; create no build, verify, review, or release tasks and spawn no build authors.

4. **Design and clarification loop.** Use `brainstorming` for vague or new-feature intake; explore options and you may
   ask the user early via `AskUserQuestion`. Write a handoff from `.agents/templates/handoff.md` to `skill-architect`
   for a draft `design.md`; spawn `source-researcher` in parallel only when claims need evidence. `skill-architect`
   writes `design.md` with `Status: draft`, `User approval: pending`, and open questions carrying options, a
   recommendation, and blocking impact. Consolidate every open question into one user round when practical: ask via
   `AskUserQuestion` with context in the user's terms, 2–4 concrete options and trade-offs, one recommendation, and
   blocking impact. Record the questions, answers, and timestamp in `run.md` `## User design gate`, and relay the
   answers to `skill-architect`. Repeat until no blocking questions remain, then have the architect set `design.md` to
   `Status: proposed`, `User approval: pending`; `run.md` `Design approval` remains `pending`.

5. **User approval gate.** Present a concise proposal (problem/goal, recommended approach and rejected alternatives,
   file ownership, risks/unresolved assumptions, verification plan) and ask via `AskUserQuestion` whether to approve,
   request changes, or stop. Never treat the initial request, task text, clarification answers, a draft's presence, or
   an ambiguous or combined answer as approval; only an unambiguous approval answer to a `proposed` design counts.
   Record the decision and timestamp in `run.md` `## User design gate` and relay it to `skill-architect`:
   - **Approve:** `skill-architect` sets `Status: approved`, `User approval: approved`; record
     `Design approval: approved` in `run.md`. Only then unlock build (step 7).
   - **Request changes:** record `Design approval: changes_requested` and the requested changes; `skill-architect` sets
     `Status: draft`, `User approval: changes_requested`, revises, runs any needed clarification round, then sets
     `Status: proposed`, `User approval: pending`. Once the architect re-proposes, record `Design approval: pending` in
     `run.md` and re-present the proposal at this gate.
   - **Stop:** record `Design approval: stopped`, mark the run `Status: stopped`, and have `skill-architect` set
     `Status: rejected`, `User approval: stopped`; end the run without build.

   Treat ambiguous or combined answers (for example approval with an unresolved change) as not approved: ask a follow-up
   or record changes requested.

6. **State ownership and agreement.** Only the lead writes `run.md` (`Design approval`: `pending`, `changes_requested`,
   `approved`, `stopped`); only `skill-architect` writes `design.md` (`Status`: `draft`, `proposed`, `approved`,
   `rejected`; `User approval`: `pending`, `approved`, `changes_requested`, `stopped`). The lead relays user decisions
   and never edits `design.md`. Approval is valid only when both files agree; a mismatch is unapproved — reset `run.md`
   to `pending` and have the architect reset `design.md` to `draft`/`pending` before asking again. See
   `.agents/README.md` for the full state table.

7. **Approved build.** Only after `run.md` `Design approval: approved` and `design.md` `Status: approved` /
   `User approval: approved` are both recorded may you create build/verify/review tasks, expand the ownership map, spawn
   `golang-author`, `package-author`, `repo-steward` (as scoped), `verifier`, or `reviewer`, or allow tracked file
   edits. Then run `build` → `verify` → `review` → `release` with handoffs, spawning only the teammates needed (3–5
   active maximum) with unique `name` values. Delegate all `skills/**` edits to `golang-author` or `package-author`;
   keep one writer per file set, wait for teammates instead of doing their work, and never spawn nested teams.

8. **Mid-build scope change.** If a material scope or acceptance-criteria change emerges after approval, freeze edits,
   ask the user, have `skill-architect` revise and reset `design.md` to `Status: proposed`, `User approval: pending`,
   reset `run.md` `Design approval: pending`, and obtain fresh explicit approval before resuming build. Minor
   implementation choices within the approved design do not re-trigger the gate.

9. **Verify, review, and release.** Freeze edits before verification and review; loop findings through `build` →
   `verify` → `review` with incrementing `-NN` rounds. Do not advance stages without a passing verifier report and
   reviewer verdict. At `release`, sync docs and the `AGENTS.md` Repo Map when needed, write `release.md`, shut down
   teammates, and report the run path plus exact verification commands and observed results.

Follow the coordination, guardrails, commit/push rules, and reporting requirements in `.agents/agents/team-lead.md`.
