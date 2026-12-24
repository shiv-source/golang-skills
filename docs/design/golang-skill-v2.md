---
title: "golang skill v2: dedicated reference architecture"
kind: design
status: superseded
createdAt: 2026-11-25
updatedAt: 2026-12-25
tags:
  - design
  - golang
  - skills
description: "Split the Go 1.27.x skill into dedicated references with precise routing, token budgets, and verified official sources."
depends_on:
  - design/golang-skill.md
---

# golang skill v2: dedicated reference architecture

> Superseded by [golang skill v3](golang-skill-v3.md). The architecture and
> research below describe v2; v3 modernizes content and contract for Go 1.27.5.

- **Owner:** repo maintainer
- **Reviewers:** implementation review
- **Approved:** 2026-11-25
- **Last verified:** 2026-11-25

## Summary

- Replace the current multi-topic Go references with one dedicated reference
  per concern: errors, context, troubleshooting, concurrency, testing,
  benchmarking, security, design patterns, database, CLI, dependency injection,
  Echo, and observability.
- Keep `SKILL.md` as a compact task router. One primary reference per task; a
  second only for a named exception: a language detail, catalog selection, or a
  review.
- Optimize for on-demand loading: `SKILL.md` is the only always-loaded file. A
  task opens one primary reference, never the whole set, and never the catalog
  unless it is selecting a package.
- Third-party library guidance lives under `references/<library>/`; the initial
  trees are `cobra/` and `echo/`.
- Hold every reference to 3,500–9,000 characters, a tree router `index.md` to
  1,500–3,500, and `SKILL.md` to 7,000–9,500, so the loaded context matches the
  task.
- Target **Go 1.27.x only**. No legacy coding standards: a module below 1.27
  gets an upgrade recommendation, never a compatibility branch or a pre-1.27
  idiom.
- Verify every rule against `go.dev`, `pkg.go.dev` pinned to go1.27.x, the owning
  repository, and its changelog. Community sources are used for failure modes,
  then confirmed officially.

## Context and problem

Before this change, the skill shipped 15 topic references plus a six-file
catalog. Several of those references combined unrelated concerns:

| Original reference (split or narrowed) | Combined concerns |
| --- | --- |
| `errors-and-context.md` | Error values and context propagation |
| `testing-and-benchmarks.md` | Test design and performance measurement |
| `performance-and-security.md` | Optimization and security |
| `cli-and-config.md` | Cobra commands and configuration |
| `data-json-io.md` | JSON, files, streams, and SQL |
| `http-services.md` | Standard-library HTTP and Echo |
| `style-and-design.md` | Style, patterns, and dependency injection |

The routing cost is visible:

- `SKILL.md` is 9,489 characters against a 9,500 ceiling, so another route
  cannot be added without removing duplicated content.
- A task that needs one concern often loads a file whose other half is
  irrelevant. A context question loads error wrapping; a benchmark question
  loads test design.
- Several listed concerns have no dedicated home: troubleshooting, design
  patterns, dependency injection, database, and Echo.
- The review checklist combines errors and context in one row, which hides the
  second topic.
- Reference counts were stale: `README.md` said 14 references and
  [`golang-skill.md`](golang-skill.md) said fourteen, while the skill shipped 15.
  `README.md` now states 22 references, two library trees, and a package catalog.

Agents also reproduce stale guidance when the reference is imprecise. Two
examples found in this review:

- The current `%w` rule says to wrap the value when vet flags `*E`. Dropping the
  pointer can break `errors.Is` when the value contains a map or slice.
- The current `panic(nil)` line is ambiguous. Since Go 1.21, `panic(nil)` is a
  `*runtime.PanicNilError`, so `recover()` is non-nil.

## Goals

- One dedicated reference per concern, named for the task it serves.
- A route table that selects one primary file for ordinary work, plus at most
  one secondary for a cross-cutting review: the checklist plus at most one deep
  dive, and a second deep dive only when a finding demands it.
- Precise `## Read this when` triggers that do not overlap.
- A single owner for each rule; other files link instead of copying.
- Current Go 1.27.x behavior with API provenance where an API is newer than the
  language baseline.
- No pre-1.27 idiom is presented as acceptable; it appears only in a
  `do not write` table paired with the 1.27 replacement.
- Official sources first; community sources identify failure modes and are
  confirmed against the official docs, repository, or changelog before use.
- Every changed example compiles against Go 1.27.
- Keep the always-loaded router small and open references only on a matching
  trigger.

## Non-goals

- Rewriting all references in one change.
- Adding a framework beyond Echo v5 and Cobra.
- Recommending an abandoned dependency.
- Producing a general GoF pattern catalog.
- Providing older-Go compatibility guidance.
- Generating application code or scaffolding.

## Requirements

| Requirement | Rule |
| --- | --- |
| Version gate | Go 1.27.x only; no legacy standards; below 1.27 is rejected with an upgrade recommendation |
| Routing | one primary file; a second only for a language detail, catalog selection, or review |
| Load budget | `SKILL.md` plus one primary; never the full reference set; catalog only for dependency selection |
| Eager loading | forbidden; a reference is opened only when its trigger matches |
| Budgets | `SKILL.md` 7,000–9,500; topic 3,500–9,000; Echo topic 3,500–7,500; tree router index 1,500–3,500; catalog 1,500–3,500 |
| Contract | `## Read this when`, `**Version:**`, `## Sources` in every reference |
| Evidence | official docs, repository, release tag, or changelog |
| Portability | each skill installs and resolves links alone |
| Library trees | third-party APIs live under `references/<library>/index.md` |
| Examples | compile with Go 1.27 or marked partial |
| Documentation | `README.md`, `docs/index.md`, and the design record stay current |

### Version policy (non-negotiable)

- **Supported:** Go 1.27.x only. No other version is supported.
- **No legacy coding standards.** Do not write, recommend, or preserve pre-1.27
  idioms as acceptable guidance.
- Pre-1.27 patterns may appear only in `modern-go.md` as a **do not write**
  table, paired with the Go 1.27 replacement. They are never presented as
  alternatives, fallbacks, or compatible examples.
- No `go` directive downgrade, version build-tag shim, dual implementation, or
  compatibility branch.
- A module below `go 1.27` is rejected with an upgrade recommendation and no
  generated code.
- API provenance for Go 1.24, 1.25, or 1.26 is informational only. It shows the
  API is available in 1.27; it does not authorize a lower target.
- The former quality gate rejected lower-version compatibility guidance; it is a manual check now.

## Research findings

Official documentation is authoritative. Community sources identify failure
modes; a community claim is accepted only after the official docs, repository,
or changelog confirm it.

| Topic | Official evidence | Community signal | Design consequence |
| --- | --- | --- | --- |
| Errors | Go 1.27 release notes, `pkg.go.dev/errors`, Go 1.13 errors blog | dev.to analysis of the Go 1.27 `%w` vet check; StackOverflow on non-comparable targets | Correct the pointer-value rule; document `AsType` provenance and `Join`/`Unwrap` behavior |
| Context | `pkg.go.dev/context`, Go context blog, contexts-and-structs blog | StackOverflow “What happens if I don't cancel a Context?”; GitHub `context.Cause` edge case | Dedicated propagation, cause, `WithoutCancel`, and `AfterFunc` rules |
| Troubleshooting | `go.dev/doc/diagnostics`, `pkg.go.dev/runtime/pprof`, GODEBUG docs | StackOverflow pprof and deadlock threads | Add a diagnosis order and profile-selection table |
| Observability | `log/slog`, OpenTelemetry Go, Prometheus, Go diagnostics | Google SRE practices | Add production logging, metrics, tracing, and health checks as a separate concern |
| Concurrency | Go memory model, `pkg.go.dev/sync`, `errgroup`, Go 1.27 release notes | StackOverflow concurrent-map and goroutine-return threads | Keep concurrency dedicated; add `WaitGroup.Go`, leak profile, `synctest` |
| Testing | `pkg.go.dev/testing`, Go 1.24/1.25/1.27 release notes | StackOverflow test-all, coverage, and cache threads | Split tests from measurement; add `synctest` and fuzzing |
| Benchmarking | `pkg.go.dev/testing`, profiling blog, PGO guide | StackOverflow `allocs/op` and benchmark-selection threads | Add `B.Loop`, `benchstat`, profiles, PGO, and measurement discipline |
| Security | Go security best practices, `go.dev/vuln`, Go 1.24/1.27 release notes | StackOverflow TLS and crypto-zeroing threads | Add a dedicated threat-boundary and dependency-security reference |
| Design patterns | Effective Go, Go Code Review Comments, Go Proverbs | Functional-options article | Document idiomatic Go, not a pattern catalog |
| Database | `go.dev/doc/database`, `pkg.go.dev/database/sql` | StackOverflow row-scan, IN-lookup, NULL/JSON threads | Extract SQL, pools, transactions, and migrations from data/JSON |
| CLI | Cobra docs, `pkg.go.dev/github.com/spf13/cobra`, Cobra repository | StackOverflow required flags, persistent vs local flags, CLI tests | Dedicated Cobra reference with `RunE` and `ExecuteContext` |
| Dependency injection | Effective Go, Wire repository, Fx repository | StackOverflow “best DI in Go” | Constructor injection by default; Wire is unmaintained; Fx is opt-in |
| Echo | Echo v5 docs, `pkg.go.dev/github.com/labstack/echo/v5`, Echo repository | GitHub issues and Echo guide | Extract Echo from stdlib HTTP; document v5 handler and lifecycle changes |

### Version provenance

These APIs are valid in Go 1.27. The table is provenance only: it does not
authorize a lower target or a compatibility branch. All guidance and examples
target Go 1.27.x.

| API | Introduced |
| --- | --- |
| `errors.AsType` | Go 1.26 |
| `B.Loop`, `T.Context`, `T.Chdir` | Go 1.24 |
| `sync.WaitGroup.Go` | Go 1.25 |
| `testing/synctest` | Go 1.24 experimental, Go 1.25 stable |
| `testing/synctest.Sleep` | Go 1.27 |
| `database/sql.ConvertAssign` | Go 1.27 |
| `net/http.Server.MaxHeaderValueCount` | Go 1.27 |
| `crypto/mldsa` | Go 1.27 |
| `panic(nil)` as `*runtime.PanicNilError` | Go 1.21 |
| Echo v5 | Released 2026-01-18; requires Go 1.25+ |

## Decision

Ship **22 top-level references plus two third-party library trees
(`references/cobra/`, `references/echo/`) and the six-file package catalog**.

### File map

| # | Reference | Owns | Primary trigger | Target |
| --- | --- | --- | --- | --- |
| 1 | `modern-go.md` | Go 1.27 features, version gate, pre-1.27 prohibition table, `go fix` | “Is this 1.27?” | 6–9K |
| 2 | `style-and-design.md` | Naming, functions, packages, constructors, zero values, comments | Ordinary Go code | 5–7K |
| 3 | `language-and-idioms.md` | Types, pointers, slices, maps, strings, generics, range | Language questions | 5–7K |
| 4 | `errors.md` | Values, wrapping, `Is`/`As`/`AsType`/`Join`, panic/recover, boundaries | Returning or inspecting an error | 4–6K |
| 5 | `context.md` | Propagation, cancellation, deadlines, causes, values, `WithoutCancel`, `AfterFunc` | Accepting or passing a context | 4–6K |
| 6 | `concurrency.md` | Goroutines, channels, `select`, locks, `WaitGroup.Go`, `errgroup`, leaks | Goroutines or shared state | 6–9K |
| 7 | `testing.md` | Table tests, cleanup, fuzzing, race/shuffle, coverage, `synctest`, `httptest` | Writing or fixing tests | 5–7K |
| 8 | `benchmarking.md` | `B.Loop`, `benchstat`, pprof, trace, PGO, allocation/latency | Benchmark or performance claim | 6–9K |
| 9 | `security.md` | Trust boundaries, input, SQL/path traversal, secrets, crypto, TLS, headers | Security review | 6–9K |
| 10 | `design-patterns.md` | Small interfaces, composition, options, middleware, strategy, worker pool | Choosing a design | 4–6K |
| 11 | `dependency-injection.md` | Constructor injection, consumer interfaces, wiring, Fx/Wire trade-offs | Wiring dependencies | 3.5–5K |
| 12 | `database.md` | `database/sql`, pools, transactions, cancellation, rows, migrations, drivers | SQL or database access | 6–9K |
| 13 | `data-json-io.md` | JSON v1/v2, `jsontext`, files, streams, `os.Root`, UUID | JSON, files, streams | 5–7K |
| 14 | `references/cobra/index.md` | Cobra tree, `RunE`, `ExecuteContext`, flags, args, exit codes, tests | Building a CLI | 5–7K |
| 15 | `configuration.md` | Viper precedence, typed config, env, validation, secrets | Loading configuration | 3.5–5K |
| 16 | `references/echo/` (index plus five topics) | Echo v5 routing, requests, responses and errors, middleware, operations | Echo application | index 1.5–3.5K + one topic 3.5–7.5K |
| 17 | `http-services.md` | Standard-library server, middleware, status, limits, shutdown | `net/http` service | 5–7K |
| 18 | `http-operations.md` | Client, auth, retries, pagination, proxies, outbound errors | HTTP client or integration | 5–7K |
| 19 | `troubleshooting.md` | Diagnosis order, pprof, trace, GODEBUG, deadlocks, leaks, hangs | Slow, stuck, or leaking system | 6–9K |
| 20 | `observability.md` | Structured logs, metrics, traces, health checks, correlation IDs | Production telemetry | 5–7K |
| 21 | `safety.md` | `any`, reflection, `unsafe`, cgo, bounds, aliasing, races | Unsafe or reflective code | 4–6K |
| 22 | `modules-and-tooling.md` | `go`/`toolchain`, workspaces, layout, build tags, cross-compilation | Module or tooling work | 5–7K |
| 23 | `ecosystem-packages.md` | Dependency policy, selection, defaults, catalog map | Choosing a dependency | 4–6K |
| 24 | `review-checklist.md` | Ordered review, severity, evidence format | Any review | 4–6K |
| — | `catalog/` | Six package lists | Package selection | 1.5–3.5K each |

Rows 14 and 16 are the two library-tree entries. They count as trees, not among
the 22 top-level references, so the final shape is 22 top-level references, two
library trees, and six catalog files.

### Routing model

`SKILL.md` is the only router. The route table is the reference index; a
duplicate index section is removed to stay inside the token budget.

| Request | Read |
| --- | --- |
| Write ordinary Go | `style-and-design.md`, then `language-and-idioms.md` for a type detail |
| Review code | `review-checklist.md`, then at most one deep dive |
| Types, pointers, slices, maps, strings, generics | `language-and-idioms.md` |
| Return, wrap, inspect, or map an error | `errors.md` |
| Accept, pass, cancel, or time out a context | `context.md` |
| Goroutine, channel, lock, `WaitGroup`, `errgroup` | `concurrency.md` |
| Write or fix tests | `testing.md` |
| Benchmark, profile, or make a performance claim | `benchmarking.md` |
| Security review | `review-checklist.md`, then `security.md` |
| Sensitive code: auth, crypto, secrets, injection, TLS | `security.md` |
| Choose a design or pattern | `design-patterns.md` |
| Wire dependencies | `dependency-injection.md` |
| SQL, transactions, pools, migrations | `database.md` |
| JSON, files, streams, UUID | `data-json-io.md` |
| Build or change a Cobra CLI | `references/cobra/index.md` |
| Load or validate configuration | `configuration.md` |
| Build or review an Echo service | `references/echo/index.md` |
| Build a standard-library HTTP service | `http-services.md` |
| Build an HTTP client or outbound integration | `http-operations.md` |
| A hang, leak, deadlock, or slow path | `troubleshooting.md` |
| Production logs, metrics, traces, or health checks | `observability.md` |
| `any`, reflection, `unsafe`, cgo, binary input | `safety.md` |
| Module, layout, toolchain, build tags | `modules-and-tooling.md` |
| Choose a dependency | `ecosystem-packages.md`, then one catalog file |
| Review | `review-checklist.md`, then at most one deep dive from its list |
| Old code or unclear 1.27 idiom | `modern-go.md` |

Load one primary file. Add one secondary only when the task crosses a
boundary: a language detail after a style decision, a catalog file after the
dependency policy, or a deep dive after the checklist. For a review, load the
checklist plus at most one deep dive; a second deep dive only when a finding
requires it. Do not load the catalog unless selecting a package.

## Options and trade-offs

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| Keep 15 combined references | No migration; fewer files | Ambiguous routing; irrelevant depth; no home for five topics | Rejected |
| Split only errors/context | Smallest change; fixes the named example | Leaves testing/benchmarks, security, database, CLI, Echo, patterns, DI combined | Rejected |
| 22 top-level references plus two library trees | One topic per load; precise routes; clear ownership; library depth isolated | More entries and one-time migration | **Chosen** |
| Framework-oriented skill | Concrete Echo/Cobra recipes | Couples the skill to two frameworks and ages badly | Rejected |

## Architecture and data flow

```mermaid
flowchart LR
    request[Agent task] --> router["SKILL.md route table"]
    router -->|one topic| ref[Dedicated reference]
    router -->|cross-layer review| ref2[Second reference]
    ref --> rules[Hard rules and examples]
    ref2 --> rules
    rules --> verify[Verification and checklist]
    verify --> evidence[Compile, links, budgets]
```

The router is loaded once per task. A reference is opened only when its trigger
matches. Cross-links move an agent from one topic to another without repeating
the rule.

### Reference contract

Every topic reference carries, in order:

1. `# Title`.
2. `## Read this when` — specific triggers.
3. `**Version:**` — `Go 1.27.x` plus API provenance where relevant.
4. `## Hard rules` — the floor an agent must follow.
5. `## Bad to good` — at least one row in code-bearing references.
6. `## Checklist` or `## Verify` — review or command evidence.
7. `## Sources` — official docs, repository, and changelog first.

Every example compiles against Go 1.27 unless it is explicitly marked partial.
If a topic reference cannot reach 3,500 characters without padding, merge it
into its closest owner and update the route; do not pad. If it exceeds 9,000,
split it by sub-concern rather than dropping a required rule. These per-topic
floors do not apply to a router index, which is 1,500–3,500.

### SKILL.md composition

- Keep the version policy, route table, hard-rule floor, verification, and red
  flags.
- Remove `## Reference index`; the route table is the index.
- Move the full pre-1.27 prohibition table to `modern-go.md`; keep at most five
  high-risk rows in `SKILL.md`.
- Keep each hard rule to one line and link the owning reference for detail.
- Target 8,000–8,800 characters, leaving headroom for future routes.

### Third-party library trees

Third-party library guidance lives under `references/<library>/`, never inside a
core Go reference. The initial trees are:

```text
skills/golang/references/
  cobra/
    index.md
  echo/
    index.md
    middleware.md
    operations.md
    requests.md
    responses-and-errors.md
    routing.md
```

- The routed entry is `references/<library>/index.md`; it follows the reference
  contract. A sole index is 3,500–9,000; a router index with sibling topics is
  1,500–3,500. Echo topics are 3,500–7,500.
- **One routed entry per tree.** `SKILL.md` routes to `index.md` only. A subfile
  is opened from that entry, never directly from `SKILL.md`.
- Create a tree only when the library is a repository default or its expected
  content exceeds roughly 6,000 characters. Otherwise use one top-level
  `<library>.md`.
- If a tree's total content stays below roughly 6,000 characters after
  implementation, merge it back into a top-level file rather than keeping an
  empty directory. A sole index below 3,500 may also merge; a router index is
  1,500–3,500.
- Core language and tooling rules stay at the top level. A library tree owns only
  that library's APIs, idioms, and failure modes.
- `http-services.md` stays framework-neutral; the Echo tree
  (`references/echo/index.md` plus five topics) owns Echo.
- `configuration.md` stays framework-neutral; `references/cobra/index.md` owns
  Cobra.
- If a library index exceeds 9,000 characters, add sibling topic files and turn
  `index.md` into a 1,500–3,500 router. Update the route and the checks.
- Do not create one tree per dependency.

## Reference briefs

Each reference owns the listed content and must not absorb the neighbouring
concern. The last column is the boundary that keeps routing and tokens honest.

| Reference | Must cover | Must not cover |
| --- | --- | --- |
| `modern-go.md` | Go 1.27 features; version gate; pre-1.27 **do not write** table with 1.27 replacements; `go fix`; API provenance | Any pre-1.27 recommendation or compatibility branch |
| `style-and-design.md` | Naming; function shape; package boundaries; constructors; zero values; comments; dependency direction | Pattern catalogue or DI framework setup |
| `language-and-idioms.md` | Types; pointers; slices; maps; strings; generics; embedding; range; assertions | Project layout or style policy |
| `errors.md` | Error values; wrapping; `Is`/`As`/`AsType`/`Join`; custom errors; panic/recover; boundary mapping | Context propagation rules beyond a link |
| `context.md` | First parameter; nil/struct rules; cancel/deadline; causes; values; `WithoutCancel`; `AfterFunc`; propagation; tests | Error taxonomy beyond `Canceled`/`DeadlineExceeded` |
| `concurrency.md` | Ownership; channels/`select`; mutex/atomics; `WaitGroup.Go`; `errgroup`; leaks; race detector; `synctest` | Full test strategy or benchmark methodology |
| `testing.md` | Table tests; subtests; cleanup; fuzzing; race/shuffle; coverage; `synctest`; `httptest`; test doubles | Profiling, PGO, or benchmark statistics |
| `benchmarking.md` | `B.Loop`; `benchstat`; CPU/heap/block/mutex profiles; trace; PGO; allocation and latency measurement | Test design or production telemetry |
| `security.md` | Trust boundaries; input; SQL/path traversal; secrets; crypto/TLS; headers; `govulncheck`; fuzz/race/vet | Framework-specific middleware recipes |
| `design-patterns.md` | Small interfaces; composition; functional options; middleware; strategy; worker pool; anti-patterns | DI framework setup or package layout |
| `dependency-injection.md` | Constructor injection; consumer interfaces; explicit wiring; Fx trade-off; Wire status; test fakes | General pattern catalogue |
| `database.md` | `sql.DB` pool; `QueryContext`; transactions; rows; `sql.Conn`; migrations; drivers; `sqlc`; `ConvertAssign` | JSON/file/stream depth or HTTP handlers |
| `data-json-io.md` | JSON v1/v2; `jsontext`; files; streams; `os.Root`; UUID; input limits | SQL, transactions, or migrations |
| `references/cobra/index.md` | Cobra tree; `RunE`; `ExecuteContext`; flags; args; exit codes; output injection; tests; completion | Configuration precedence in depth |
| `configuration.md` | Typed config; precedence; env/file/flags; validation; secrets; optional Viper | Command tree or CLI output |
| `references/echo/` (index plus five topics) | Echo v5; routing; binding/validation; responses and errors; middleware; `StartConfig`; tests | Standard-library server basics or client design |
| `http-services.md` | `net/http` server; timeouts; `ServeMux`; middleware; limits; shutdown; `httptest` | Echo-specific APIs or outbound clients |
| `http-operations.md` | Client; transport; context; auth; retries; pagination; proxy; outbound errors | Server routing or production telemetry |
| `troubleshooting.md` | Diagnosis order; pprof; trace; `GODEBUG`; deadlock; leak; hang; commands; version inspection | Production telemetry design |
| `observability.md` | `log/slog`; metrics; traces; health checks; correlation IDs; alerts; pprof separation | Diagnosis playbook or benchmark statistics |
| `safety.md` | `any`; reflection; `unsafe`; cgo; bounds; aliasing; races | General style or package layout |
| `modules-and-tooling.md` | `go`/`toolchain`; workspaces; layout; build tags; cross-compilation; `go fix`/`vet` | Package selection policy |
| `ecosystem-packages.md` | Dependency policy; selection checklist; stdlib first; catalog map; abandoned packages | Language or style rules |
| `review-checklist.md` | Ordered checks; severity; evidence; route to the owning reference | New rules not owned elsewhere |

## Interfaces and contracts

- **Entry point:** `skills/golang/SKILL.md`, discovered by its `description`.
- **Router:** one primary file, plus at most one secondary for a language
  detail, catalog selection, or review.
- **Deduplication:** a rule lives in its owner; other references link. The
  briefs table is the ownership map.
- **Version gate:** read `go.mod` first; below `go 1.27` is an upgrade
  recommendation, not a compatibility branch.
- **Reference paths:** relative to `skills/golang/`; no absolute paths.
- **Sources:** official first; community links are labeled and verified.
- **Budgets:** formerly enforced by the gate script (removed 2026-12-25); a
  file over budget remains a release blocker.
- **Review checklist:** renumbered to cover every dedicated reference; the table
  remains the only route list.
- **Documentation:** `README.md`, `docs/index.md`, and this record name the new
  file count and status.

Cross-reference ownership:

| Concern | Owner |
| --- | --- |
| Error values and wrapping | `errors.md` |
| Context propagation and cancellation | `context.md` |
| Production telemetry | `observability.md` |
| Diagnosis and profiling | `troubleshooting.md` |
| Measurement and PGO | `benchmarking.md` |
| Security rules | `security.md` |
| Echo APIs | `references/echo/` (index plus one topic) |
| Standard-library HTTP server | `http-services.md` |
| HTTP client and outbound calls | `http-operations.md` |
| SQL and migrations | `database.md` |
| JSON, files, and streams | `data-json-io.md` |
| Cobra commands | `references/cobra/index.md` |
| Configuration loading | `configuration.md` |
| Design patterns | `design-patterns.md` |
| Dependency wiring | `dependency-injection.md` |

## Token and routing efficiency

### Loading model

1. `SKILL.md` is always loaded. It carries the version policy, route table,
   hard-rule floor, verification, and red flags.
2. One request maps to one primary reference. The route table is the only index.
3. One secondary reference is allowed only for a named boundary crossing: a
   language detail after a style decision, catalog selection after the
   dependency policy, or a deep dive after the checklist. Never more than one
   unless a finding demands a second deep dive.
4. A library tree routes to `references/<library>/index.md` only. A subfile is
   opened from that index when the task names the sub-concern.
5. The catalog is loaded only when selecting a package.
6. No reference is loaded “just in case”, and no instruction says to read the
   whole reference set.

### Budget targets

| Artifact | Target | Hard limit |
| --- | --- | --- |
| `SKILL.md` | 8,000–8,800 characters | 9,500 |
| Tree router `index.md` | 1,500–3,500 | 3,500 |
| Typical topic reference | 4,000–6,000 | 9,000 |
| Large topic (database, benchmarking) | 6,000–8,500 | 9,000 |
| Echo topic | 3,500–7,500 | 7,500 |
| Review checklist | 4,000–5,000 | 9,000 |
| Catalog entry | 1,500–3,000 | 3,500 |
| Loaded per task | 12,000–20,000 | `SKILL.md` plus two references |

These are characters, not tokens; the tokenizer varies by model. The point is
relative cost: a task reads the router plus one focused file, not the whole
skill.

Expected examples:

| Task | Loaded | Approx. characters |
| --- | --- | --- |
| Fix error wrapping | `SKILL.md` + `errors.md` | 13,500 |
| Cancel a request | `SKILL.md` + `context.md` | 13,500 |
| Add an Echo handler | `SKILL.md` + `echo/index.md` + one topic | ≈15,500–19,530 |
| Review a security change | `SKILL.md` + `review-checklist.md` + `security.md`; an Echo review also loads `echo/index.md` + at most one finding-driven owner | ≈26,200; Echo exception ≈33,400–37,150 |
| Add a database query | `SKILL.md` + `database.md` | 14,500 |
| Full reference set | Never loaded | roughly 130,000+ |

### Route fixtures

| Task | Primary | Allowed second | Must not load |
| --- | --- | --- | --- |
| Fix error wrapping | `errors.md` | — | `context.md`, `testing.md` |
| Cancel or time out a request | `context.md` | `errors.md` only when mapping cancellation | `concurrency.md` |
| Add a Cobra flag | `cobra/index.md` | `configuration.md` only for precedence | `http-services.md` |
| Add an Echo handler | `echo/index.md` + one topic | `security.md` only for a named boundary | `http-services.md`, `http-operations.md`, a second Echo topic |
| Fix a benchmark regression | `benchmarking.md` | — | `testing.md` unless test design changes |
| Add a unit test | `testing.md` | — | `benchmarking.md` |
| Add a database query | `database.md` | `context.md` for a `QueryContext`/cancellation task; `data-json-io.md` only for JSON | `http-services.md` |
| Review a security change | `review-checklist.md` | `security.md`; for Echo also `echo/index.md` + at most one finding-driven Echo owner | all other references |
| Diagnose a hang | `troubleshooting.md` | `concurrency.md` only for goroutine ownership | `benchmarking.md` |

For Echo, `echo/index.md` is a tree map: it is always followed by exactly one
topic file, which is navigation, not a counted second reference.

### Anti-patterns

- Reintroducing a `## Reference index` beside the route table.
- Loading the catalog with a topic reference.
- Loading both `testing.md` and `benchmarking.md` for a normal test.
- Loading both `echo/index.md` and `http-services.md` for an Echo task.
- Loading every standard “to be safe”.
- Routing directly to a library subfile from `SKILL.md`.
- Keeping duplicate hard rules in `SKILL.md` instead of linking the owner.
- Letting a reference grow past 9,000 characters instead of splitting it.

## Testing and evidence

Acceptance was historically a set of executable gates; current verification uses manual checks and fixtures:

| Gate | Command or fixture | Expected |
| --- | --- | --- |
| Structure | former gate script (removed 2026-12-25); manual checks now | 22 top-level references, two library trees, six catalog files |
| Library trees | same | `cobra/index.md` and `echo/index.md` exist, one routed entry each, and satisfy the reference contract |
| Contract | same | headers, version line, sources, budgets |
| Routing | same | every top-level reference appears in `SKILL.md`; a tree subfile appears in its tree index |
| Deduplication | manual plus `grep` | no rule body duplicated across owners |
| Route fixtures | 9 representative prompts | one primary, at most one secondary, no catalog unless selecting |
| Budget report | size script | `SKILL.md` 8,000–8,800; references 3,500–9,000; tree router index 1,500–3,500; catalog 1,500–3,500 |
| No eager load | manual review | no reference-index section; no read-everything instruction |
| Source quality | manual | official first; community links dated, attributed, verified |
| Links | same | every relative link resolves |
| Standalone install | same | `golang` resolves every link alone |
| Retired terms | same | no lower-version guidance or stale counts |
| Legacy standards | same | no pre-1.27 idiom, fallback, or compatibility branch |
| Prohibition scope | same | pre-1.27 terms only in `modern-go.md` do-not-write rows |
| Compile | temporary Go 1.27 module | changed examples compile |
| Error fixture | `errors.Is`/`AsType` pointer-value case | correct match, no vet failure |
| Context fixture | canceled parent and cause | `Canceled`, `DeadlineExceeded`, cause |
| Concurrency fixture | `WaitGroup.Go` and `errgroup` | cancellation and leak-free exit |
| Database fixture | canceled `QueryContext` | `context.Canceled`, pool closed |
| CLI fixture | `ExecuteContext` and `ExecuteC` | exit code, output, error |
| Echo fixture | HEAD 405, bind errors, committed response, middleware order, shutdown | status, body, and defaults |

The design was verified when the former gate passed and the fixtures compiled and
ran on Go 1.27; verification is now manual plus fixtures.

## Migration phases (executed)

All twelve phases shipped as of 2026-11-25; each ended with the former gate and a
focused commit. The final shape is 22 top-level references, two library trees
(`cobra/`, `echo/`), and six catalog files, with `SKILL.md` at roughly 8,500
characters. The phase list is the executed order of work; the retired filenames
it names (`errors-and-context.md`, `testing-and-benchmarks.md`,
`performance-and-security.md`, `cli-and-config.md`) no longer exist.

1. **Baseline.** Recorded current sizes and routes; ran the former gate; fixed stale
   counts in `README.md` and `golang-skill.md`.
2. **Errors and context.** Split; corrected the `%w` pointer rule and
   `panic(nil)`; updated checklist rows.
3. **Testing and benchmarks.** Split; moved measurement and profiling into
   `benchmarking.md`.
4. **Security and performance.** Split `performance-and-security.md`; moved
   measurement content to `benchmarking.md`.
5. **Database and data.** Moved SQL, pools, transactions, and migrations into
   `database.md`.
6. **Cobra and configuration.** Split `cli-and-config.md` into
   `references/cobra/index.md` and `configuration.md`.
7. **Echo and HTTP.** Moved Echo material into `references/echo/index.md`; the
   later Echo tree design split it into a router index and five v5-only topics.
   Kept the stdlib server and client files.
8. **Patterns and DI.** Moved patterns and injection out of
   `style-and-design.md`.
9. **Troubleshooting.** Added the diagnostics reference.
10. **Router.** Rewrote `SKILL.md`; removed the duplicate index; trimmed to
    budget.
11. **Docs and evidence.** Updated the review checklist, README count,
    `docs/index.md`, and this record; added the fixtures.
12. **Final gate (historical).** Ran links, budgets, routing, compile, and fixtures.

## Risks

| Risk | Mitigation |
| --- | --- |
| 22 top-level references and two trees create ambiguity | One trigger per file; route table reviewed against each `## Read this when` |
| Library-tree sprawl | 6,000-character total-content threshold, one routed entry, no tree per dependency |
| Agents load everything | Route fixtures, load budget, no duplicate index, red-flag review |
| Reference bloat returns | Budget report and the merge/split rule |
| Duplication across files | One owner per rule; link from the rest |
| `SKILL.md` over budget | Remove the duplicate index; move the outdated table; keep manual checks current |
| Maintenance load | Small owned files; design record maps every file |
| Community sources age or mislead | Official sources first; community links verified and optional |
| Echo/Cobra version drift | Version line and release links; re-check before editing |
| Migration disrupts reviews | One phase per commit; verification after each |
| Legacy guidance leaks in | Pre-1.27 patterns only in the prohibition table; verifier rejects lower-version targets |
| Stale documentation | README, docs index, and design record updated in the final phase |

## Resolved decisions

The implementation settled every open question; none remain open.

1. **Configuration:** `configuration.md` stays separate from
   `references/cobra/index.md`, because services also load configuration.
2. **HTTP naming:** the files stay `http-services.md` and `http-operations.md`;
   no `http-server.md`/`http-client.md` rename.
3. **Benchmark scope:** one `benchmarking.md` covers measurement, profiling, and
   PGO; it did not exceed 9,000 characters, so no `profiling.md` was split out.
4. **Sources:** `## Sources` is official-first: official docs, the owning
   repository, and changelog come first. No `## Further reading` section was
   added; a labeled community reference appears only where it supplied the
   failure mode (for example the DI StackOverflow thread, the functional-options
   article, Awesome Go, and the Google SRE material). Community claims were
   confirmed against official documentation before use.
5. **Observability:** `observability.md` stays separate from
   `troubleshooting.md`; telemetry design and diagnosis are different tasks.

## References

Official:

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.24 release notes](https://go.dev/doc/go1.24)
- [Go 1.25 release notes](https://go.dev/doc/go1.25)
- [Go 1.21 release notes](https://go.dev/doc/go1.21)
- [`errors` package](https://pkg.go.dev/errors)
- [`context` package](https://pkg.go.dev/context)
- [Working with Errors in Go 1.13](https://go.dev/blog/go1.13-errors)
- [Go Concurrency Patterns: Context](https://go.dev/blog/context)
- [Contexts and structs](https://go.dev/blog/context-and-structs)
- [Diagnostics](https://go.dev/doc/diagnostics)
- [Security best practices](https://go.dev/doc/security/best-practices)
- [Accessing relational databases](https://go.dev/doc/database/)
- [Profile-guided optimization](https://go.dev/doc/pgo)
- [The Go Memory Model](https://go.dev/ref/mem)
- [Effective Go](https://go.dev/doc/effective_go)
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [Go Proverbs](https://go-proverbs.github.io/)
- [Cobra documentation](https://cobra.dev/docs/)
- [Cobra package](https://pkg.go.dev/github.com/spf13/cobra)
- [Echo guide](https://echo.labstack.com/guide/quickstart/)
- [Echo v5 package](https://pkg.go.dev/github.com/labstack/echo/v5)
- [Uber Fx](https://github.com/uber-go/fx)
- [Google Wire](https://github.com/google/wire)

Operations:

- [`log/slog`](https://pkg.go.dev/log/slog)
- [OpenTelemetry Go](https://opentelemetry.io/docs/languages/go/)
- [Prometheus documentation](https://prometheus.io/docs/)
- [Google SRE book](https://sre.google/sre-book/)

Community:

- [Go 1.27 `%w` vet analysis](https://dev.to/nithinbharathwaj/w-wants-operand-of-error-type-go-127s-new-vet-check-26af)
- [What happens if I don't cancel a Context?](https://stackoverflow.com/questions/44393995/what-happens-if-i-dont-cancel-a-context)
- [Context confusion regarding cancellation](https://stackoverflow.com/questions/52799280/context-confusion-regarding-cancellation)
- [Best dependency injection in Go](https://stackoverflow.com/questions/46141898/what-is-the-best-way-to-have-dependency-injection-in-golang)
- [errors.AsType modernizer](https://github.com/golang/go/issues/75692)
- [context.Cause edge case](https://github.com/golang/go/issues/73258)
- [context.Cause proposal](https://github.com/golang/go/issues/63759)
