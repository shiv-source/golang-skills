# Skill architecture

This repository separates general Go guidance from third-party package
guidance.

## Core and package skills

`skills/golang` is the core Go skill. It owns the Go 1.27 language, the standard
library, and cross-cutting best practices: errors, context, concurrency,
security principles, testing, architecture, operations, and package-selection
policy.

Third-party package guidance lives in its own package skill under
`skills/golang-<package>/`. Present package skills are:

| Skill | Package family | Version floor |
| --- | --- | --- |
| `golang-echo` | Echo v5 | Echo v5.5.x |
| `golang-cobra` | Cobra CLIs | Cobra v1.10.x |

Future package skills follow the same pattern. For example, gRPC and protobuf
guidance belongs in `skills/golang-grpc/`, Redis client guidance in
`skills/golang-redis/`, and messaging-client guidance in a
`skills/golang-<package>/` directory for the adopted package. Core guides may
describe package-agnostic patterns, but package APIs, middleware, version
tables, and package-specific examples belong in the package skill.

## Ownership test

Put a rule in the core `golang` skill when it:

- applies to Go language semantics or the standard library; or
- is a package-agnostic design, safety, or operational rule that applies across
  implementations.

Put it in `skills/golang-<package>/` when it:

- depends on a third-party import path, API, or version; or
- documents that package's middleware, configuration, generated code, or
  migration path.

Core may name a package and route selection policy through
`guides/ecosystem-packages/` and `guides/popular-libraries/`; it must not grow a
second copy of package-specific guidance.

## Layout and routing

Core guides live at `guides/<topic>/<topic>.md`. A short route such as
`context.md` in `skills/golang/SKILL.md` means
`guides/context/context.md`.

A topic with one or more sibling guides is a hub. The hub stays at
`guides/<topic>/<topic>.md`, and its sibling leaves live in the same directory.
The hub routes every leaf exactly once. A topic without siblings is a single
full-topic guide.

Package skills stay flat:

```text
skills/golang-<package>/
  SKILL.md
  references/*.md
```

Every reference is named in that package skill's `SKILL.md` route table. Package
skills do not carry a copy of the Go baseline; they require the `golang` skill
and reference its rules by skill name, never by a sibling path.

## Adding a package skill

1. Create `skills/golang-<package>/SKILL.md` and flat references under
   `references/`.
2. Give the skill a version floor and source-backed API guidance.
3. Route every reference from `SKILL.md` and state that it requires `golang`.
4. Keep Go-level rules in `golang`; link to them instead of copying them.
5. Add the skill to `README.md`, `AGENTS.md`, and this document.

The repository contract in [AGENTS.md](../AGENTS.md) governs heading order,
budgets, verification, and commit policy.
