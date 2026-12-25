# Evidence: <topic>

| Field     | Value                                              |
| --------- | -------------------------------------------------- |
| Run       | <run-id>                                           |
| Author    | <source-researcher; team-lead for frozen evidence> |
| Stage     | <design / build>                                   |
| Status    | draft / final                                      |
| Retrieved | <ISO-8601>                                         |

## Claims verified

| #   | Claim   | Status                           | Source              | Version / tag / SHA | Notes                          |
| --- | ------- | -------------------------------- | ------------------- | ------------------- | ------------------------------ |
| 1   | <claim> | verified / conflict / unverified | <URL or local path> | <version, tag, SHA> | <quoted or summarized passage> |

Status values: `verified`, `conflict`, `unverified`. Mark blocked or unconfirmed claims `unverified` with the reason;
keep the file ≤~100 lines and avoid duplicate prose. For frozen evidence, record each manifest, diff, content-hash, or
removed-content artifact with its generating command and observed result.

## Conflicts and gaps

- <conflicting sources or claims that could not be verified>

## Recommended wording and implications

- <how the author should phrase the claim, or what to avoid>

## Sources

- <source title> — <URL>, <version/tag/commit>, accessed <date>
- Frozen evidence (lead-owned): `evidence/changes-files.txt` (base and exclusions), `evidence/changes.diff` or
  `evidence/diff-<area>.patch`, `evidence/content-hashes.txt`, and `evidence/removed/<path>` where deletion coverage
  applies.
