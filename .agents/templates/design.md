# Design: <run-id>

| Field         | Value                                            |
| ------------- | ------------------------------------------------ |
| Run           | <run-id>                                         |
| Author        | skill-architect                                  |
| Stage         | design                                           |
| Status        | draft / proposed / approved / rejected           |
| User approval | pending / approved / changes_requested / stopped |
| Updated       | <ISO-8601>                                       |

Only `skill-architect` writes `Status` and `User approval`; the lead relays user decisions and records the matching
`Design approval` in `run.md` (`pending`, `approved`, `changes_requested`, or `stopped`). Approval is valid only when
`Status: approved`, `User approval: approved`, and `run.md` `Design approval: approved` agree, and it is recorded only
after an unambiguous user approval of a `proposed` design. See `.agents/README.md` for the full state table.

## Problem and goal

<What the run must solve and why, grounded in cited evidence or IDs.>

Keep the design decision-dense: cite findings and evidence by ID, link rather than restate supporting artifacts, and
leave command blocks, test lists, and single-writer detail to handoffs. Soft target ≤300 lines (≤400 for a heavy run
with a stated reason).

## Proposed approach

<Recommended approach and rejected alternatives with reasons, citing evidence by ID.>

## Boundaries and ownership

- Core versus package-skill boundary: <decision and rationale>
- Single source of truth: <which file owns each rule and who links to it>

### File ownership map

| Path or area | Owner        | Task      | Notes            |
| ------------ | ------------ | --------- | ---------------- |
| <path>       | <agent name> | <task ID> | <disjoint scope> |

## Task breakdown and dependencies

| ID  | Task   | Owner        | Depends on | Acceptance  |
| --- | ------ | ------------ | ---------- | ----------- |
| T1  | <task> | <agent name> | -          | <criterion> |

## Contract and version constraints

- <heading order, budgets, routing, bad/good policy, version floors, forbidden patterns>

## Risks, edge cases, and open questions

Each open question carries context in the user's terms, 2–4 concrete options with trade-offs, one recommendation,
blocking impact (`blocking` or `non-blocking`), and the answer recorded by the lead. Keep `Status: draft` while blocking
questions remain open; record non-blocking defaults as explicit assumptions.

| Question   | Context   | Options and trade-offs | Recommendation   | Blocking impact         | Answer              |
| ---------- | --------- | ---------------------- | ---------------- | ----------------------- | ------------------- |
| <question> | <context> | <options>              | <recommendation> | blocking / non-blocking | <pending or answer> |

- <risk or resolved question and who must settle it>
- Assumption: <non-blocking default and rationale>

## Acceptance checklist

- [ ] <criterion>
