---
title: "Split Echo and Cobra into dedicated Go skills"
kind: design
status: implemented
createdAt: 2026-12-24
updatedAt: 2026-12-24
tags:
  - design
  - golang
  - skills
  - echo
  - cobra
description: "Split the Echo v5 and Cobra trees out of the golang skill into self-contained golang-echo and golang-cobra skills with reliable trigger descriptions."
depends_on:
  - design/golang-skill-v2.md
  - design/echo-skill-tree.md
---

# Split Echo and Cobra into dedicated Go skills

- **Owner:** repo maintainer
- **Reviewers:** design discussion and repository gate
- **Approved:** 2026-12-24
- **Last verified:** 2026-12-24 (former gate script; removed 2026-12-25)

## Summary

- Keep `golang` as the core skill for ordinary Go 1.27 code, standard-library
  HTTP, configuration, package selection, layout, and review.
- Move the Echo v5 tree into a new `golang-echo` skill whose description names
  Echo v5 triggers directly.
- Move the Cobra reference into a new `golang-cobra` skill whose description
  names Cobra CLI triggers directly.
- Give each split skill a self-contained `references/go-baseline.md` carrying
  the Go 1.27 floor, and trimmed hard rules in `SKILL.md`, so each installs
  alone without a sibling skill.
- Keep the Go package catalog and general references in `golang`.

> Update 2026-12-25: `golang-cobra` and `golang-echo` now require the companion
> `golang` skill and no longer carry `go-baseline.md`; see
> [Cobra skill v2](cobra-skill-v2.md) and [Echo skill v2](echo-skill-v2.md).

## Context and problem

One `golang` skill covered 22 top-level references, a six-file Echo tree, a
Cobra reference, and a six-file catalog. Its frontmatter description did not
name Echo or Cobra, so framework prompts competed with the generic Go triggers.
Its `SKILL.md` was also close to the 9,500-character budget, leaving little room
to grow framework workflows.

## Approaches considered

1. **Keep one skill and keep deepening the trees.** Lowest duplication and no
   routing conflict, but the description cannot reliably name every framework
   and the `SKILL.md` budget stays tight.
2. **Split by general Go topic** (`golang-testing`, `golang-concurrency`,
   `golang-http`). Rejected: these topics co-occur with nearly every task, so
   prompts match multiple skills and routing becomes ambiguous.
3. **Split by distinctive library name** (`golang-echo`, `golang-cobra`).
   Chosen: proper nouns are reliable tie-breakers and each library has a
   focused workflow, baseline, and review surface.

## Trigger design

Each description is third-person, starts with "Use when", names concrete user
triggers, and stays under 1,024 characters:

- `golang`: general Go code, review, tests, standard-library `net/http`,
  configuration, packages, module layout, and Go 1.27 upgrades. It avoids
  claiming Echo or Cobra as primary triggers.
- `golang-echo`: Echo v5 services, routing, binding, validation, responses and
  errors, SSE, middleware, CORS/CSRF, graceful shutdown, TLS, proxies, and Echo
  tests.
- `golang-cobra`: Cobra commands and subcommands, flags, positional args,
  `RunE`, help, completion, version, exit codes, Viper configuration, and Cobra
  tests.

`golang`'s route table now hands Echo and Cobra tasks to the dedicated skills,
while keeping framework defaults in the body rather than the description.

## Portability and duplication

The split skills cannot reference parent files from `golang` because each skill
must install alone. Both new skills therefore own a copy of
`references/go-baseline.md` covering version policy, errors, context,
concurrency, security, observability, HTTP server basics, configuration,
testing, troubleshooting, style, verification, and sources. The former repository
gate checked that every link inside each skill resolves standalone; manual link
checks continue. The tradeoff is
two copies of the baseline; the rule is to update both together.

## Consequences

- Echo and Cobra tasks load a focused framework `SKILL.md` and one topic rather
  than the full core Go judgment layer.
- Framework skills gain room to add project workflows and deeper guidance
  without crowding the core skill.
- Maintenance gains a second and third `SKILL.md` and the duplicated baseline.
- Future work: deepen the Echo and Cobra project workflows, add compiled API
  fixtures, and revisit shared baseline drift only if it becomes a repeated
  failure.

## Verification

the former gate script (removed 2026-12-25) checked three skills, route coverage,
reference budgets, tree pointers, the Echo contract and v5 scan, anchors, links,
and standalone installation for each skill.

## Sources

- [golang skill v2 design](golang-skill-v2.md)
- [Echo v5 library tree design](echo-skill-tree.md)
- [Agent Skills specification](https://agentskills.io)
