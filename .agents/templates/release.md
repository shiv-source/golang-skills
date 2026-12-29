# Release: <run-id>

| Field        | Value                       |
| ------------ | --------------------------- |
| Run          | <run-id>                    |
| Lead         | team-lead                   |
| Stage        | release                     |
| Status       | ready / blocked             |
| Branch       | <branch>                    |
| Date         | <ISO-8601>                  |
| Verification | `verification/verify-NN.md` |
| Review       | `reviews/review-NN.md`      |
| Design       | `design.md`                 |

## Summary of changes

- <files changed and why; link design, verification, review, and area reports instead of re-enumerating them>

Keep the release ≤~60 lines; link artifacts instead of re-pasting logs.

## Docs and Repo Map sync

- [ ] `AGENTS.md` Repo Map updated for added, moved, or retired top-level assets
- [ ] `docs/index.md` updated for docs or prompt-examples library changes; `examples/README.md` updated for prompt
      changes
- [ ] README / CONTRIBUTING updated when behavior or scope changed
- [ ] `AGENTS.md` Definition of Done satisfied (contracts, verification, Repo Map, clean tree apart from ignored
      scratch)

## Validation evidence

- Final verification round: `verification/verify-NN.md` (<verdict>)
- Review round: `reviews/review-NN.md` (<verdict>)
- Area reports: <`verification/verify-NN-<area>.md` / `reviews/review-NN-<area>.md` only for an approved Heavy split, or
  none>
- Smoke: <interactive pass, or explicit user acceptance reference recorded in `run.md`/`release.md`;
  `manual/unverified (pending)` blocks release without a waiver>
- Commands and observed results: <summary of exact evidence>

## Commit and pull request

- Commit subject(s): <conventional subjects or "not committed — user did not ask">
- Pull request: <not opened unless explicitly asked, or link>
- Git scope: commit only when the user asks; push, merge, or open a PR only when explicitly asked.

## Teammates

- [ ] All teammates shut down or stopped
- Total spawns: <count including optional researcher, split area agents, and stopped attempts>
- Final artifact bytes: <`wc -c` total for run.md, design.md, handoffs, evidence, verify, review, and release>

## Residual risks and follow-ups

- <none>
