# Review: <run-id> round <NN>

| Field    | Value                                 |
| -------- | ------------------------------------- |
| Run      | <run-id>                              |
| Reviewer | reviewer                              |
| Stage    | review                                |
| Verdict  | APPROVE / CHANGES_REQUESTED / BLOCKED |
| Date     | <ISO-8601>                            |

## Scope and inputs

- Changed paths: <paths or diff range>
- Inputs read: `design.md`, `verification/verify-NN.md`, `evidence/`, <other artifacts>

## Findings

| ID  | Severity                     | File:line | Issue    | Evidence or failure scenario | Suggested fix |
| --- | ---------------------------- | --------- | -------- | ---------------------------- | ------------- |
| F1  | <blocking / important / nit> | <path>    | <defect> | <evidence or repro>          | <fix>         |

Severity values: `blocking`, `important`, `nit`. Say "No findings" when clean.

## Checked and clear

- <contract, bad/good policy, version rules, ownership, security, evidence, repo hygiene>

## Limitations

- <what could not be checked statically>

## Verdict

<APPROVE, CHANGES_REQUESTED, or BLOCKED with a one-paragraph reason.>
