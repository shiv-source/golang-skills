# Handoff: <task ID> — <from> → <to>

| Field      | Value                                                                             |
| ---------- | --------------------------------------------------------------------------------- |
| Run        | <run-id>                                                                          |
| Task       | <task ID>                                                                         |
| Stage      | intake / design / build / verify / review / release                               |
| Status     | ready / in_progress / blocked / done                                              |
| From       | <agent name>                                                                      |
| To         | <agent name>                                                                      |
| Owner      | <agent name>                                                                      |
| Created    | <ISO-8601>                                                                        |
| Updated    | <ISO-8601>                                                                        |
| Depends on | <task IDs or artifact paths>                                                      |
| Artifacts  | <paths under run directory; verify/review include frozen manifest and diff paths> |

## Goal and deliverable

<What must be achieved and what the receiver must return.>
Keep the goal to 1–3 lines and link design sections instead of restating design or `AGENTS.md`; soft target ≤80 lines
(≤120 for a new-behavior spec one writer needs), with a stated reason for evidence-rich exceptions; exact commands,
observed results, and failure evidence win.

## Inputs to read first

- <path> — <section/anchor or `full`> (≤8 items; no full-doc reads outside the role read matrix unless marked `full`)

Verify/review handoffs name the frozen manifest and diff paths.

## Scope

- Allowed writes:
  - <record exact repo paths or pipeline artifact paths>
- Out of scope (do not edit):
  - <paths>

One writer per file set; keep allowed and out-of-scope paths exact.

## Acceptance criteria

- [ ] <criterion>

Keep to 3–6 testable criteria; link design sections instead of copying them.

## Constraints and version floors

- <task-specific constraints; link owner files and AGENTS.md instead of copying the contract>

## Commands to run

- <command subset or reference, or "none"; exact commands only where required>

## Stop and escalate conditions

- <conditions; route blockers to main via SendMessage>

## Result

<!-- Writers fill this section; report-only specialists write their artifact and return a summary. -->

- Status: <todo>
- Files changed: <paths>
- Commands and observed results: <exact commands; one line per observed result, cite verification, full output only for
  failures>
- Open questions or blockers: <none>
- Next handoff: <path>
