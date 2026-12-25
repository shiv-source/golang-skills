# Verification: <run-id> round <NN>

| Field    | Value                 |
| -------- | --------------------- |
| Run      | <run-id>              |
| Verifier | verifier              |
| Stage    | verify                |
| Verdict  | PASS / FAIL / BLOCKED |
| Date     | <ISO-8601>            |

## Scope and environment

- Changed paths: <paths or diff range>
- Tool versions observed: <go, node, python, golangci-lint versions>
- Fixtures available: <golang-v3, echo-v2, cobra-v2, or missing>

## Commands and observed results

| #   | Command     | Exit code | Observed result         |
| --- | ----------- | --------- | ----------------------- |
| 1   | `<command>` | <code>    | <summary or key output> |

## Failures

| Severity                     | File:line | Failure       | Evidence          |
| ---------------------------- | --------- | ------------- | ----------------- |
| <blocking / important / nit> | <path>    | <what failed> | <observed output> |

## Skipped checks

- <check> — <reason it was not run>

## Verdict

<PASS, FAIL, or BLOCKED with a one-paragraph reason. Never mark a check passed unless it was observed.>
