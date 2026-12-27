# Pipeline run: <YYYY-MM-DD-NNN-slug>

| Field           | Value                 |
| --------------- | --------------------- |
| Run ID          | <YYYY-MM-DD-NNN-slug> |
| Team lead       | team-lead             |
| Branch          | <branch>              |
| Design approval | pending               |
| Current stage   | intake                |
| Status          | in_progress           |
| Created         | <ISO-8601>            |
| Updated         | <ISO-8601>            |

## Goal and acceptance criteria

- Goal: <what this run must achieve>
- Acceptance criteria:
  - [ ] <criterion>

## Non-goals and out of scope

- <what must not change>

## Constraints and required reading

- Authoritative rules: `AGENTS.md`, `docs/skill-architecture.md`, `.agents/README.md`, `docs/agent-teams.md`.
- Version floors: <Go 1.27.x / Echo v5.5.x / Cobra v1.10.x / go-jose v4.1.9+ / pgx v5.14.1+ (PostgreSQL 15–19) as
  applicable>.
- Required reading for teammates: <paths / handoff / design / evidence>.

## User design gate

The lead writes `run.md` and records the gate here; `skill-architect` writes `design.md` (`Status` and `User approval`).
`Design approval` values: `pending`, `changes_requested`, `approved`, `stopped`. Approval is valid only when
`Design approval: approved`, `design.md` `Status: approved`, and `design.md` `User approval: approved` agree; a mismatch
is unapproved, so reset `Design approval` to `pending` and have the architect reset `design.md` to `draft`/`pending`
before asking again. See `.agents/README.md` for the full state table. Approval on `/team-discuss` sets
`Status: completed`; stop sets `Status: stopped`; `/team` reuse reopens `Current stage: build`, `Status: in_progress`.

### Clarification rounds

Record each consolidated question round (context, options/trade-offs, recommendation, blocking impact), the user's
answers, and timestamp.

| Round | Consolidated questions and options | User answers | Asked at   |
| ----- | ---------------------------------- | ------------ | ---------- |
| 1     | <question references>              | <answers>    | <ISO-8601> |

### Decision

- Status presented: <draft / proposed>
- Decision: <pending / approved / changes_requested / stopped>
- Decided at: <ISO-8601>
- Notes: <requested changes or stop reason>

### Change requests

- <timestamp, requested change, and resolution, or none>

### Reuse verification

- <none, or run/design paths verified, approval fields checked, scope match, and timestamp>

## Ownership map

| Path or area                | Owner        | Allowed writes | Task                |
| --------------------------- | ------------ | -------------- | ------------------- |
| <path>                      | <agent name> | write/edit     | <task ID>           |
| `.agents-runs/<run>/run.md` | team-lead    | write/edit     | board and run state |

Include every changed path or area, area report owners (`verification/verify-NN-<area>.md`,
`reviews/review-NN-<area>.md` only for an approved Heavy split), and `evidence/**`; one writer per file set.

## Task board

Mirror the shared `TaskList` and update at every task or stage transition.

| ID  | Task   | Owner        | Status  | Blocked by | Handoff             | Artifacts |
| --- | ------ | ------------ | ------- | ---------- | ------------------- | --------- |
| T1  | <task> | <agent name> | pending | -          | `handoffs/T1-...md` | -         |

Status values: `pending`, `in_progress`, `completed`. Blocked state is tracked in the Blockers section and via task
dependencies rather than as a separate TaskList status.

## Blockers and escalations

- <none>

## Artifact index

- Design: `design.md`
- Evidence: `evidence/<topic>.md`; frozen `evidence/changes-files.txt`, `evidence/changes.diff`
  (`evidence/diff-<area>.patch` if split), `evidence/content-hashes.txt`, and `evidence/removed/<path>`
- Handoffs: `handoffs/`
- Verification: `verification/verify-01.md` (`verify-01-<area>.md` only for an approved Heavy split)
- Reviews: `reviews/review-01.md` (`review-01-<area>.md` only for an approved Heavy split)
- Release: `release.md`

## Stage history

| Stage  | Entered | Exited | Gate or notes |
| ------ | ------- | ------ | ------------- |
| intake | <time>  | <time> | <notes>       |
