# Verification: <run-id> round <NN>

| Field    | Value                 |
| -------- | --------------------- |
| Run      | <run-id>              |
| Verifier | verifier              |
| Stage    | verify                |
| Verdict  | PASS / FAIL / BLOCKED |
| Date     | <ISO-8601>            |

Area: <optional, approved Heavy split reports only: <area>; primary verifier writes canonical synthesis>

## Scope and environment

- Changed paths: <paths or diff range; confirm frozen manifest, ownership map, and working tree agree>
- Owning-layer files read: <full owning-layer files and changed paths read for each change class>
- Tool versions observed: <go, node, python, golangci-lint versions>
- Fixtures available: <golang-v3, echo-v2, cobra-v2, jose-v1, pgx-v1, or missing>
- Smoke: <interactive pass, or `manual/unverified (pending)`; cite explicit user acceptance if waived, otherwise release
  stays blocked>
- Metrics (verifier-owned): <baseline file list and `wc -l -c`; run/design/handoffs/evidence/verify/tools/diff/command
  rows/spawn counts, labelled hard or report-only>

Keep the artifact ≤~100 lines with ≤~15 grouped command rows in the first round; evidence-rich exceptions state a
reason.

## Commands and observed results

| #   | Command     | Exit code | Observed result         |
| --- | ----------- | --------- | ----------------------- |
| 1   | `<command>` | <code>    | <summary or key output> |

Use one row per logical check with exit code and key observed result; full output only for failures or load-bearing
evidence; record test counts and new or failed test names instead of full verbose output, and group N/A checks. On
re-verify, delta rows cite prior rows; delta re-verification is allowed only for non-normative prose or metadata (never
commands, agents, templates, gate text, tools, or skill contracts). Behavioral changes or failures rerun full
change-class checks and compare recorded content hashes, never mtime.

## Failures

| Severity                     | File:line | Failure       | Evidence          |
| ---------------------------- | --------- | ------------- | ----------------- |
| <blocking / important / nit> | <path>    | <what failed> | <observed output> |

## Skipped checks

- <check> — <reason it was not run; record headless smoke as `manual/unverified (pending)`>

## Verdict

<PASS, FAIL, or BLOCKED with a one-paragraph reason. Never mark a check passed unless it was observed. On PASS, record
the content snapshot for strict delta re-verification: base/manifest hash plus a SHA-256 or `git hash-object` hash for
every intended tracked and untracked file with the exact command, so the lead can mirror it to
`evidence/content-hashes.txt`; for an approved Heavy split, the primary verifier synthesizes area reports.>
