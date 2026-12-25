# Review: <run-id> round <NN>

| Field    | Value                                 |
| -------- | ------------------------------------- |
| Run      | <run-id>                              |
| Reviewer | reviewer                              |
| Stage    | review                                |
| Verdict  | APPROVE / CHANGES_REQUESTED / BLOCKED |
| Date     | <ISO-8601>                            |

Area: <optional, approved Heavy split reports only: <area>; primary reviewer writes canonical synthesis>

## Scope and inputs

- Changed paths: <paths or diff range>
- Inputs read: `design.md`, `verification/verify-NN.md`, `evidence/`, <scoped manifest/diff and changed files>
- Read list: <actual files and areas read with line counts; owning-layer files read for each change class>
- Lines read or review size: <lines and bytes>
- Area synthesis: <for an approved Heavy split, every changed path is covered by exactly one `review-NN-<area>.md`;
  otherwise none>

Keep the review ≤~80 lines; cite `verification/verify-NN.md` for command evidence instead of re-proving it, and read the
scoped diff once.

## Findings

| ID  | Severity                     | File:line | Issue    | Evidence or failure scenario | Suggested fix |
| --- | ---------------------------- | --------- | -------- | ---------------------------- | ------------- |
| F1  | <blocking / important / nit> | <path>    | <defect> | <evidence or repro>          | <fix>         |

Severity values: `blocking`, `important`, `nit`. Say "No findings" when clean. Cite evidence or `verify-NN.md` rows
rather than re-running proofs.

## Checked and clear

- <contract, bad/good policy, version rules, ownership, security, evidence, repo hygiene>
- Removed-line audit: <removed normative rules in commands or prompts moved to owner files or intentionally redundant,
  with diff evidence>
- Git/tool scope: <writers and stewards never commit, push, merge, or rewrite history; the lead stages or commits only
  when the user asks and pushes, merges, or opens a PR only when explicitly asked>
- <one line per reviewed area>

## Limitations

- <what could not be checked statically>

## Verdict

<APPROVE, CHANGES_REQUESTED, or BLOCKED with a one-paragraph reason; one canonical verdict per round, synthesized by the
primary reviewer when an approved Heavy split produced area reports.>
