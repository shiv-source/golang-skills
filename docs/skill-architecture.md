# Skill architecture

This repository keeps three kinds of guidance separate: current-target Go guidance, third-party package guidance, and
stepwise Go and Echo version migration. It also keeps published product skills separate from the agent assets used to
maintain this repository. Use this page to decide where a rule belongs and how each skill is laid out.

## Skill families

| Family                                                                                                                             | Location                   | Role                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Product skills (`golang`, `golang-echo`, `golang-cobra`, `golang-jose`, `golang-pgx`, `golang-migration`, `golang-echo-migration`) | `skills/`                  | Published to Go skill users. `golang` owns core guidance, package skills own third-party guidance, and migration skills own the versioned Go and Echo upgrade workflows. |
| Vendored agent skills (four upstream skills)                                                                                       | `.agents/skills/<name>/**` | Upstream-maintained, pinned in `skills-lock.json`, and kept unmodified. Provenance and updates: [.agents/skills/README.md](../.agents/skills/README.md).                 |
| Project skills (`golang-skills-maintainer`, `git-workflow`)                                                                        | `.agents/skills/<name>/`   | Authored here for maintainer and Git procedure. Not vendored, not in `skills-lock.json`, and not shipped to Go skill users.                                              |

Project skills are discovered through the `.claude/skills` symlink and are not assigned through agent `skills:`
frontmatter. `golang-skills-maintainer` owns the product skill authoring contract
([skill-authoring.md](../.agents/skills/golang-skills-maintainer/references/skill-authoring.md)), verification
([verification.md](../.agents/skills/golang-skills-maintainer/references/verification.md)), and repository operations
([repo-operations.md](../.agents/skills/golang-skills-maintainer/references/repo-operations.md)); `git-workflow` owns
repository Git procedure.

## Core, package, and workflow skills

### Core skill: `golang`

`skills/golang` is the core Go skill. It owns the Go 1.27 language, the standard library, and cross-cutting best
practices: errors, context, concurrency, security principles, testing, architecture, operations, and package-selection
policy.

### Package skills

Third-party package guidance lives in its own package skill under `skills/golang-<package>/`. Present package skills
are:

| Skill          | Package family            | Version floor     |
| -------------- | ------------------------- | ----------------- |
| `golang-echo`  | Echo v5                   | Echo v5.5.x       |
| `golang-cobra` | Cobra CLIs                | Cobra v1.10.x     |
| `golang-jose`  | go-jose v4                | `go-jose v4.1.9+` |
| `golang-pgx`   | pgx v5 (PostgreSQL 15–19) | `pgx v5.14.1+`    |

Package skills require the `golang` companion skill. `golang-pgx` covers pgx v5.14.1+ on PostgreSQL 15–19 and has no pgx
v4-to-v5 migration workflow; pgx v4 projects upgrade the dependency using upstream's v5 guide. Core `golang` routing and
catalog guidance points to `golang-pgx` for pgx-specific depth instead of copying package APIs.

Future package skills follow the same pattern. For example, gRPC and protobuf guidance belongs in `skills/golang-grpc/`,
Redis client guidance in `skills/golang-redis/`, and messaging-client guidance in a `skills/golang-<package>/` directory
for the adopted package. Core guides may describe package-agnostic patterns, but package APIs, middleware, version
tables, and package-specific examples belong in the package skill.

### Migration workflows

`skills/golang-migration` is a standalone versioned workflow skill for stepwise Go minor-version upgrades. It owns
version-to-version change inventories, removed and deprecated APIs, behavior and compatibility changes,
toolchain/module/delivery-pipeline actions, per-hop ordering, verification, and completion evidence. It owns only the
replacement guidance needed to complete an intermediate hop (for example a Go 1.26 destination), links to `golang` or
the relevant package skill for depth, and hands ongoing development to `golang` after the final supported hop when
`golang` is installed. It is not a package skill, does not require `golang`, and does not copy core or package guidance.
Package skills own third-party APIs and floors; migration checks dependency readiness and names packages without copying
package guidance; core `golang` owns current-target guidance and points to `golang-migration` for upgrades without
copying migration steps.

`skills/golang-echo-migration` is a standalone versioned workflow skill for Echo v4 → v5.5 upgrades. It owns Echo v4→v5
transition inventories, breaking/removed/deprecated API and behavior changes, v5.0–v5.5 hardening/API actions, per-hop
ordering, verification, and completion evidence. It links to `golang-echo` for current v5.5.0 API depth and `golang` for
Go-level rules, is not a package skill, does not require `golang-echo` or `golang`, and does not copy their guidance.
Its target stack is Go 1.27.x + Echo v5.5.0; the project must already be on Go 1.27.x (lower Go versions use
`golang-migration` stepwise first), and Go and Echo migrations are never combined. Both migration skills share one
versioned workflow family contract; per-skill configuration supplies hop regex/adjacency, required leaves, and target
stack in `tools/markdown_policy`. `golang-echo-migration` is exempt from package-skill checks and package budgets.
`golang-echo` points to `golang-echo-migration` for v4 upgrades without copying migration steps.

**Scoped migration exceptions.** `golang-migration` may write the declared destination version while performing a hop
and may show an older Go version only as source material, a removal/deprecation entry, or a paired replacement; it never
recommends an older version. `golang-echo-migration` may show Echo v4 only as source/removal/paired-before data, never
as a recommendation, and targets Go 1.27.x + Echo v5.5.0. Core `golang` remains the owner of current-target Go guidance
(1.27 today), and `golang-echo` owns current Echo v5.5.x API guidance; Go and Echo migration are never combined.

SSE and WebSocket integration stay out of `golang-echo`; generic realtime HTTP belongs to
`skills/golang/guides/streaming-and-realtime/streaming-and-realtime.md`.

## Ownership test

Put a rule in the core `golang` skill when it:

- applies to Go language semantics or the standard library; or
- is a package-agnostic design, safety, or operational rule that applies across implementations.

Put it in `skills/golang-<package>/` when it:

- depends on a third-party import path, API, or version; or
- documents that package's middleware, configuration, generated code, or migration path.

Put it in `skills/golang-migration/` when it:

- describes a change, removal, or compatibility/toolchain action between adjacent Go minors; or
- sequences, verifies, or records completion evidence for one Go hop.

Put it in `skills/golang-echo-migration/` when it:

- describes an Echo v4→v5 or later adjacent-major change, removal, or v5.0–v5.5 hardening/API action; or
- sequences, verifies, or records completion evidence for one Echo hop.

Current-target Go guidance stays in `golang`; package APIs, floors, and middleware stay in `skills/golang-<package>/`;
Go transition facts and hop sequencing stay in `golang-migration`; Echo transition facts and hop sequencing stay in
`golang-echo-migration`.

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
6. **Transition check.** Go adjacent-minor changes, removals, or Go hop sequencing/verification belong in
   `skills/golang-migration/`; Echo adjacent-major changes, removals, or Echo hop sequencing/verification belong in
   `skills/golang-echo-migration/`; current-target idiom stays in `golang`/`golang-echo`.

A core guide should still be useful without any package skill installed. A package skill should remain readable only
with the `golang` companion installed. `golang-migration` must remain readable without `golang` installed;
`golang-echo-migration` must remain readable without `golang-echo` or `golang` installed.

## Layout and routing

Core guides live at `guides/<topic>/<topic>.md`. A short route such as `context.md` in `skills/golang/SKILL.md` means
`guides/context/context.md`.

Routing keeps guidance out of context until a task needs it:

```mermaid
flowchart LR
  route["SKILL.md route table"] --> single["Single-topic guide<br/>guides/topic/topic.md"]
  route --> hub["Topic hub<br/>guides/topic/topic.md"]
  hub --> leaf["Focused leaf<br/>guides/topic/leaf.md"]
  route --> flat["Package reference<br/>references/name.md"]
  route --> hop["Current migration hop<br/>references/hops/hop/index.md"]
```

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

Both migration skills share the versioned workflow layout:

```text
skills/golang-migration/
  SKILL.md
  references/
    workflow.md
    hops/
      go-<from>-to-<to>/
        index.md
        coverage.md
        checklist.md
        language-and-compiler.md
        runtime-and-platform.md
        standard-library.md
        toolchain-and-modules.md
        security-and-compatibility.md
        deprecations-and-removals.md
skills/golang-echo-migration/
  SKILL.md
  references/
    workflow.md
    hops/
      echo-v<from>-to-v<to>/
        index.md
        coverage.md
        checklist.md
        module-routing-and-context.md
        requests-and-binding.md
        responses-errors-and-templates.md
        middleware-security-and-trust.md
        middleware-runtime-limits.md
        server-operations-and-testing.md
        deprecations-and-removals.md
```

Current layout: `golang-migration` has 20 files across 2 hops (`go-1.25-to-1.26`, `go-1.26-to-1.27`);
`golang-echo-migration` has 12 files across 1 hop (`echo-v4-to-v5`) plus the routed split leaf
`middleware-runtime-limits.md`.

Go hop directories are named `go-<from>-to-<to>` with adjacent one-minor pairs (`go-1.25-to-1.26`, `go-1.26-to-1.27`;
future `go-1.27-to-1.28`); Echo hop directories are named `echo-v<from>-to-v<to>` with adjacent major pairs
(`echo-v4-to-v5` first; future `echo-v5-to-v6`; no direct `echo-v4-to-v6`). Each hop name is unique; there is no
non-adjacent or duplicate pair and no direct cross-adjacent directory or route. `golang-migration` reads `go.mod`;
`golang-echo-migration` reads the project Echo version and checks the Go 1.27.x precondition (below it, delegating
stepwise to `golang-migration`). Each `SKILL.md` routes only `workflow.md` (the shared version-independent procedure)
and the single next adjacent hop `index.md` exactly once per hop, refuses combined hops, and re-enters for the next
version check after a hop completes. Each hop `index.md` is the hub: it routes every required artifact and leaf in its
own directory exactly once by precondition, required order, and repository inventory; oversized leaves split by theme
and stay routed from the hop index. Go hops keep the six coverage dimensions (language/compiler, runtime/platform,
standard library, toolchain/modules/build, security/compatibility/GODEBUG, deprecations/removals), and the Echo hop
keeps the six Echo leaves above plus any routed split leaf (currently `middleware-runtime-limits.md`). Shared
per-document headings, artifacts, budgets, and example rules live in
[skill-authoring.md](../.agents/skills/golang-skills-maintainer/references/skill-authoring.md); adding a hop follows
[repo-operations.md](../.agents/skills/golang-skills-maintainer/references/repo-operations.md).

## Adding a package skill

Run the boundary checks above before creating a new skill or leaf; do not add package-specific guidance to
`skills/golang` "temporarily".

1. Create `skills/golang-<package>/SKILL.md` and flat references under `references/`.
2. Give the skill a version floor and source-backed API guidance.
3. Route every reference from `SKILL.md` and state that it requires `golang`.
4. Keep Go-level rules in `golang`; link to them instead of copying them.
5. Add the skill to `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `skill-upgrades/README.md`, and this document, plus
   `golang-lock.json` and shared-source assignments (for example `go-1.27`), `.github` area labels and issue forms,
   commit scopes in `.agents/skills/git-workflow/references/branching-and-commits.md`,
   `docs/prompts/update-golang-<package>.md` and prompt-index entries, policy/schema tests, agent/verify contracts, and
   verification fixtures.
6. Update `README.md` context-cost counts when the encoding tool is available.

`golang-migration` and `golang-echo-migration` are workflow skills rather than package skills; adding a hop follows
[repo-operations.md](../.agents/skills/golang-skills-maintainer/references/repo-operations.md).

Always-on policy lives in [AGENTS.md](../AGENTS.md); Git workflow policy and procedure live in the
[git-workflow project skill](../.agents/skills/git-workflow/SKILL.md); the product skill and migration per-document
contracts, heading order, budgets, and examples live in
[skill-authoring.md](../.agents/skills/golang-skills-maintainer/references/skill-authoring.md); verification lives in
[verification.md](../.agents/skills/golang-skills-maintainer/references/verification.md); documentation, Repo Map, CI,
and agent-asset operations live in
[repo-operations.md](../.agents/skills/golang-skills-maintainer/references/repo-operations.md).
