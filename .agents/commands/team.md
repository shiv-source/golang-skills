---
description: Start a coordinated agent-team run for a task using the .agents/ pipeline
argument-hint: <task>
disable-model-invocation: true
---

Adopt `.agents/agents/team-lead.md`; follow it, `.agents/README.md` (full loops and gate state table), and `AGENTS.md`
(`AGENTS.md` wins; `.agents/skills/README.md` overrides). Use `brainstorming` only for vague or multi-option design
work, `writing-plans` for non-trivial multi-task breakdowns, and `verification-before-completion` before completion
claims. Only the lead talks to the user and invokes `AskUserQuestion`; teammates route questions to `main`.

Task: $ARGUMENTS

If empty, ask the user for the task; design-only requests go to `/team-discuss <idea>`.

1. **Reuse first.** If the task names a `.agents/runs/<run>/` or design path, verify `run.md`
   `Design approval: approved`, `design.md` `Status: approved` / `User approval: approved`, no pending changes or open
   questions, and matching scope; reopen at `build`. Reject stopped, missing, or mismatched fields, or new scope; no
   auto-discovery, never infer approval. New scope re-enters the gate; else resume a `pending`/`changes_requested` run
   or create a fresh run.
2. **Qualifying Small work only.** Skip the run/`design.md` only for ≤ ~2 files **and** no design decisions **and** no
   skill/validator/policy/gate impact; serial or single-writer alone does not qualify. Direct the user to a normal
   session or show the exact intended tracked change and confirm via `AskUserQuestion` pre-edit (the only no-run gate).
3. **Fresh runs.** Initialize `.agents/runs/<YYYY-MM-DD-NNN-slug>/` from `.agents/templates/run.md`
   (`Design approval: pending`, `Current stage: design`, `Status: in_progress`) with only design and optional evidence
   tasks (no build/verify/review/release tasks or build authors). Hand off to `skill-architect` for `design.md`; spawn
   `source-researcher` only for evidence claims. Then have the architect set `Status: proposed`,
   `User approval: pending`.
4. **Clarification and approval gate.** Ask with context in the user's terms, 2–4 options/trade-offs, one
   recommendation, and blocking impact; record answers in `run.md`. Never infer approval from the request, clarification
   answers, a draft, or an ambiguous/combined answer; only unambiguous approval of `proposed` counts. Record approval in
   both files (`Design approval: approved` in `run.md`; `Status: approved`, `User approval: approved` in `design.md`);
   `changes_requested`/`stopped` follow `.agents/README.md`. Only the lead writes `run.md`; `skill-architect` is sole
   `design.md` writer (keep/respawn through the gate); mismatch resets to `pending`/`draft`.
5. **No pre-approval work.** No build tasks, build authors, or tracked edits before explicit approval in both `run.md`
   and `design.md`. Then run `build` → `verify` → `review` → `release` with the handoff template, disjoint ownership,
   2–3 active (heavy ≤4), independent verify/review, and author-only `skills/**` edits; never nest teams.
6. **Mid-build scope change.** Freeze edits and re-gate; resume build only after fresh explicit approval.
7. **Release.** Sync docs/Repo Map, write `release.md`, shut down teammates, report exact commands and results.

Commit only when the user asks; push, merge, or open a PR only when explicitly asked; never rewrite published history.
