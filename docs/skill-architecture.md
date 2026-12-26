# Skill architecture

This repository separates general Go guidance from third-party package guidance, and distinguishes published product
skills from agent-repository skills.

## Skill families

| Family                                                                  | Location                                   | Status                                                                                                                                                                                  |
| ----------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product skills (`golang`, `golang-echo`, `golang-cobra`, `golang-jose`) | `skills/`                                  | Published to Go skill consumers; `golang` owns core guidance and package skills own third-party guidance                                                                                |
| Vendored agent skills (four upstream skills)                            | `.agents/skills/<name>/**`                 | Upstream-maintained, pinned in `skills-lock.json`, and kept unmodified; provenance, license, overrides, and update flow live in [.agents/skills/README.md](../.agents/skills/README.md) |
| Project skill (`golang-skills-maintainer`)                              | `.agents/skills/golang-skills-maintainer/` | Authored in this repository for maintainer procedure; not vendored, not in `skills-lock.json`, and not shipped to Go skill consumers                                                    |

The project skill is discovered through the `.claude/skills` symlink and is not assigned through agent `skills:`
frontmatter. Its references own the product skill authoring contract
([skill-authoring.md](../.agents/skills/golang-skills-maintainer/references/skill-authoring.md)), verification
([verification.md](../.agents/skills/golang-skills-maintainer/references/verification.md)), and repository operations
([repo-operations.md](../.agents/skills/golang-skills-maintainer/references/repo-operations.md)).

## Core and package skills

`skills/golang` is the core Go skill. It owns the Go 1.27 language, the standard library, and cross-cutting best
practices: errors, context, concurrency, security principles, testing, architecture, operations, and package-selection
policy.

Third-party package guidance lives in its own package skill under `skills/golang-<package>/`. Present package skills
are:

| Skill          | Package family | Version floor     |
| -------------- | -------------- | ----------------- |
| `golang-echo`  | Echo v5        | Echo v5.5.x       |
| `golang-cobra` | Cobra CLIs     | Cobra v1.10.x     |
| `golang-jose`  | go-jose v4     | `go-jose v4.1.9+` |

Future package skills follow the same pattern. For example, gRPC and protobuf guidance belongs in `skills/golang-grpc/`,
Redis client guidance in `skills/golang-redis/`, and messaging-client guidance in a `skills/golang-<package>/` directory
for the adopted package. Core guides may describe package-agnostic patterns, but package APIs, middleware, version
tables, and package-specific examples belong in the package skill.

## Ownership test

Put a rule in the core `golang` skill when it:

- applies to Go language semantics or the standard library; or
- is a package-agnostic design, safety, or operational rule that applies across implementations.

Put it in `skills/golang-<package>/` when it:

- depends on a third-party import path, API, or version; or
- documents that package's middleware, configuration, generated code, or migration path.

Core may name a package and route selection policy through `guides/ecosystem-packages/` and `guides/popular-libraries/`;
it must not grow a second copy of package-specific guidance.

## Boundary checks

Before merging any guide or rule, apply these checks:

1. **Dependency check.** If the rule names a third-party import path, API signature, config field, generated type, or
   version-specific behavior, it belongs in `skills/golang-<package>/`, not core. A core guide may point to the package
   skill or to a catalog row for selection.
2. **Pattern check.** If the rule is a provider-agnostic correctness, security, or operational practice, core owns it.
   Package skills link to that rule instead of copying it.
3. **Mixed material check.** Split mixed guidance: keep the reusable pattern in core and the package API in the package
   skill, with a one-line cross-link.
4. **Single-owner check.** Search for an existing owner before adding a rule. If a rule is already stated elsewhere,
   link it and remove the duplicate.
5. **Scope check.** Generator mechanics (`go generate`, tool pinning) are core; a specific generator's
   flags/templates/API belong in its package skill. Docker/CI mechanics are core delivery practice; a package's
   deployment recipes belong with that package.

A core guide should still be useful without any package skill installed. A package skill should remain readable only
with the `golang` companion installed.

## Layout and routing

Core guides live at `guides/<topic>/<topic>.md`. A short route such as `context.md` in `skills/golang/SKILL.md` means
`guides/context/context.md`.

A topic with one or more sibling guides is a hub. The hub stays at `guides/<topic>/<topic>.md`, and its sibling leaves
live in the same directory. The hub routes every leaf exactly once. A topic without siblings is a single full-topic
guide.

Package skills stay flat:

```text
skills/golang-<package>/
  SKILL.md
  references/*.md
```

Every reference is named in that package skill's `SKILL.md` route table. Package skills do not carry a copy of the Go
baseline; they require the `golang` skill and reference its rules by skill name, never by a sibling path.

## Adding a package skill

Run the boundary checks above before creating a new skill or leaf; do not add package-specific guidance to
`skills/golang` "temporarily".

1. Create `skills/golang-<package>/SKILL.md` and flat references under `references/`.
2. Give the skill a version floor and source-backed API guidance.
3. Route every reference from `SKILL.md` and state that it requires `golang`.
4. Keep Go-level rules in `golang`; link to them instead of copying them.
5. Add the skill to `README.md`, `AGENTS.md`, and this document.

Always-on policy and Git rules live in [AGENTS.md](../AGENTS.md); the product skill authoring contract, heading order,
budgets, and examples live in
[skill-authoring.md](../.agents/skills/golang-skills-maintainer/references/skill-authoring.md); verification lives in
[verification.md](../.agents/skills/golang-skills-maintainer/references/verification.md); documentation, Repo Map, CI,
and agent-asset operations live in
[repo-operations.md](../.agents/skills/golang-skills-maintainer/references/repo-operations.md).
