# Handoff: <task ID> — <from> → <to>

| Field      | Value                                               |
| ---------- | --------------------------------------------------- |
| Run        | <run-id>                                            |
| Task       | <task ID>                                           |
| Stage      | intake / design / build / verify / review / release |
| Status     | ready / in_progress / blocked / done                |
| From       | <agent name>                                        |
| To         | <agent name>                                        |
| Owner      | <agent name>                                        |
| Created    | <ISO-8601>                                          |
| Updated    | <ISO-8601>                                          |
| Depends on | <task IDs or artifact paths>                        |
| Artifacts  | <paths under run directory>                         |

## Goal and deliverable

<What must be achieved and what the receiver must return.>

## Inputs to read first

- <handoff, run.md, design.md, evidence files, AGENTS.md sections>

## Scope

- Allowed writes:
  - <repo paths or pipeline artifact path>
- Out of scope (do not edit):
  - <paths>

## Acceptance criteria

- [ ] <criterion>

## Constraints and version floors

- <applicable rules; link to AGENTS.md instead of copying the contract>

## Commands to run

- <exact commands, or "none">

## Stop and escalate conditions

- <conditions>

## Result

<!-- Writers fill this section; report-only specialists write their artifact and return a summary. -->

- Status: <todo>
- Files changed: <paths>
- Commands and observed results: <exact commands and output>
- Open questions or blockers: <none>
- Next handoff: <path>
