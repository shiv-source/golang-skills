# Pipeline run: <YYYY-MM-DD-NNN-slug>

| Field         | Value                 |
| ------------- | --------------------- |
| Run ID        | <YYYY-MM-DD-NNN-slug> |
| Team lead     | team-lead             |
| Branch        | <branch>              |
| Current stage | intake                |
| Status        | in_progress           |
| Created       | <ISO-8601>            |
| Updated       | <ISO-8601>            |

## Goal and acceptance criteria

- Goal: <what this run must achieve>
- Acceptance criteria:
  - [ ] <criterion>

## Non-goals and out of scope

- <what must not change>

## Constraints and required reading

- Authoritative rules: `AGENTS.md`, `docs/skill-architecture.md`, `.agents/README.md`, `docs/agent-teams.md`.
- Version floors: <Go 1.27.x / Echo v5.5.x / Cobra v1.10.x as applicable>.
- Required reading for teammates: <paths / handoff / design / evidence>.

## Ownership map

| Path or area                | Owner        | Allowed writes | Task                |
| --------------------------- | ------------ | -------------- | ------------------- |
| <path>                      | <agent name> | write/edit     | <task ID>           |
| `.agents/runs/<run>/run.md` | team-lead    | write/edit     | board and run state |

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
- Evidence: `evidence/<topic>.md`
- Handoffs: `handoffs/`
- Verification: `verification/verify-01.md`
- Reviews: `reviews/review-01.md`
- Release: `release.md`

## Stage history

| Stage  | Entered | Exited | Gate or notes |
| ------ | ------- | ------ | ------------- |
| intake | <time>  | <time> | <notes>       |
