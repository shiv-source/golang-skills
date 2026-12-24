---
title: "golang skill v3: Go 1.27.x modernization and verified guidance"
kind: design
status: implemented
createdAt: 2026-12-25
updatedAt: 2026-12-25
tags:
  - design
  - golang
  - skills
  - go-1.27
description: "Modernize the golang skill for Go 1.27.x with official-source verified guidance, targeted paired bad/good examples for high-impact topics, related references, focused topic references (including naming, architecture, API, performance, auth, OS/files, networking, streaming), a compact catalog router, and refreshed catalog data."
depends_on:
  - design/golang-skill-v2.md
---

# golang skill v3: Go 1.27.x modernization and verified guidance

- **Owner:** repo maintainer
- **Research:** `.superpowers/research/golang/` (local, ignored)
- **Approved:** 2026-12-25
- **Last verified:** 2026-12-25

## Summary

- Keep `skills/golang/SKILL.md` as the top-level router with 33 focused
  top-level references (including the compact `modern-go.md` modernization router
  and `popular-libraries.md` catalog router), five `modernize/` topic files, and
  six package-catalog entries. `modern-go.md` routes to `modernize/`; no other
  nested reference tree or per-framework content, and no Go 1.26 compatibility or
  fallback support.
- Topic references follow a uniform contract: `Read this when`, `Version`,
  `Hard rules`, focused topic sections, `Checklist` or `Verify`,
  `Related references` (1–2 essential links), and `Sources`. `## Bad to good`
  with paired generic `// Bad` and `// Good` Go blocks is required only for
  high-impact references listed in `AGENTS.md` and retained for five useful
  references; other references omit it rather than forcing a template section.
- Fix Go 1.27.x drift found against official sources:
  - target the current 1.27.x patch without pinning an exact patch version;
  - current 1.27.x TLS PQC defaults, checksum-database ML-DSA, FIPS module v1.26.0,
    and security fixes;
  - `encoding/json/v2` behavior and deliberate v1/v2 policy;
  - Go 1.27 automatic HTTP/1 response-body draining (remove manual drain law);
  - `go fix` modernizers and `-diff`/help/targeted/multi-platform workflow;
  - `goroutineleak` profile scope and limitations;
  - `os.OpenInRoot`, `filepath.IsLocal`/`Localize`, and `os.Root` caveats;
  - `http.CrossOriginProtection` server ownership, `ResponseController`, HTTP/2
    priority behavior, and `httptest.NewTestServer`;
  - Go 1.27 language features: generic methods, promoted fields in struct
    literals, generalized function type inference.
- Add focused `interfaces.md` (interface design, method sets, embedding, type
  assertions, generics boundaries), `naming-conventions.md`, `architecture.md`,
  `api-design.md`, `performance.md`, `auth-and-sessions.md`, `os-and-files.md`,
  `networking.md`, `streaming-and-realtime.md`, `lint.md`, a compact
  `popular-libraries.md` catalog router (task → catalog file + standard-library
  checkpoints), and a routed `modernize/` tree (`modern-go.md` router + five
  topic files) while retaining the six detailed catalog files.
- Enforce one source of truth: naming lives in `naming-conventions.md`, dependency
  direction in `architecture.md`, public API/compatibility in `api-design.md`,
  file/process mechanics in `os-and-files.md`, auth/session policy in
  `auth-and-sessions.md`, optimization/PGO/GC in `performance.md`, raw sockets in
  `networking.md`, streaming/realtime in `streaming-and-realtime.md`,
  golangci-lint configuration/workflow in `lint.md`, and version/API/tooling
  modernization in `modernize/` through `modern-go.md`.
- Enforce one canonical reference order everywhere and 1–2 related links per
  topic reference.
- Keep budgets: `SKILL.md` 7,000–9,500 chars; top-level and `modernize/` topic
  references 3,500–9,000; routers (`modern-go.md`, `popular-libraries.md`) and
  catalog entries 1,500–3,500.

## Context and problem

The v2 skill had the right architecture but needed a full content verification
and contract pass. Research against the Go 1.27 release notes, point releases,
package docs, Go blog articles, and Go Code Review Comments found:

- PQC/FIPS/TLS changes shipped in current 1.27.x patches were absent; older
  patch-specific references were stale.
- `http-operations.md` still told agents to drain response bodies for HTTP/1
  connection reuse; Go 1.27 does this automatically up to 50 ms or 256 KB.
- JSON v2 defaults, options, migration behavior, and `jsontext` depth were
  incomplete, and the v1/v2 default policy conflicted across references.
- `go fix`, `goroutineleak`, `os.Root`, `synctest`, and `http` guidance missed
  important Go 1.27 details.
- `Bad to good` sections were Markdown tables only; there were no paired code
  examples and no `Related references` sections on `golang` references.
- Reference order was not consistent between `SKILL.md`, the design table, and
  docs.

Full evidence is in `.superpowers/research/golang/` (`sources.md`,
`go1.27-changelog.md`, `best-practices.md`, `article-review.md`,
`gap-analysis.md`, `coverage-matrix.md`, `brainstorm.md`).

## Goals

- One dedicated owner per concern, with authoritative sources and no drift from
  Go 1.27.x.
- High-impact topic references have paired generic bad/good Go examples that an
  agent can apply directly and that compile in the ignored Go fixture; other
  references omit forced examples. Examples use
  Go naming conventions: MixedCaps, consistent initialisms (`URL`, `ID`,
  `HTTP`), short consistent receivers, no `Get` prefix or stutter, and
  lowercase unpunctuated error strings.
- Every reference has 1–2 essential related links and a uniform heading order.
- Every high-value Go 1.27 release-note section and core Go best-practice domain
  has an owner or an explicit non-goal (`coverage-matrix.md`).
- Preserve existing strengths: version gate, generated/vendor scope, ownership
  boundaries, database/HTTP/security/observability depth, official-first
  sources, no tracked gate script/CI.

## Non-goals

- Supporting Go 1.26 or any pre-1.27 module.
- Adding other nested reference trees or index files beyond the routed
  `modernize/` and `catalog/` trees, or framework APIs (Echo/Cobra have their own
  skills).
- Duplicating the exhaustive standard-library API reference or niche compiler
  package docs.
- Reintroducing a tracked verification script or CI workflow.

## Decisions

1. **Architecture:** 33 top-level references (including routers) + 5 `modernize/` topic files + 6 catalog entries; added `interfaces.md`, the nine focused references above, the compact `popular-libraries.md` catalog router, and the routed `modernize/` tree while keeping the six detailed catalog files.
2. **Topic contract:** `Read this when` → `Version` → `Hard rules` → topic
   sections → `Checklist`/`Verify` → `Related references` → `Sources`; `Bad to
   good` paired code blocks are required only for high-impact refs and optional
   only for the five useful refs listed in `AGENTS.md`, not a uniform template.
3. **Catalog contract:** `Read this when` → `Version`/Reviewed date → compact
   package tables → `Related references` → `Sources`; no artificial code
   examples. `popular-libraries.md` is the 1,500–3,500-char catalog router;
   the six catalog files stay the detailed lists and no package table is
   duplicated in the router.
4. **Canonical order:** `modern-go` stays first as the modernization router;
   `modernize/` files are routed through it and are not listed in `SKILL.md`.
   Order: `modern-go`, `style-and-design`, `naming-conventions`,
   `language-and-idioms`, `interfaces`, `design-patterns`, `architecture`,
   `api-design`, `dependency-injection`, `errors`, `context`, `concurrency`,
   `testing`, `benchmarking`, `performance`, `troubleshooting`, `security`,
   `auth-and-sessions`, `safety`, `os-and-files`, `data-json-io`, `database`,
   `configuration`, `networking`, `http-services`, `http-operations`,
   `streaming-and-realtime`, `observability`, `modules-and-tooling`, `lint`,
   `ecosystem-packages`, `popular-libraries`, `review-checklist`.
5. **JSON:** existing v1 code stays v1 until tested migration; for new Go 1.27
   code, prefer v2 when stricter defaults/options/`jsontext` fit. Document v2
   differences and compatibility options.
6. **Patch policy:** target Go 1.27.x without pinning an exact patch version;
   recommend the current 1.27.x patch for security/PQC/FIPS updates.
7. **Security:** include current 1.27.x TLS PQC defaults, `CurvePreferences` warning,
   GODEBUG policy knobs, checksum ML-DSA, FIPS v1.26.0, `tls.Config.Rand`
   deprecation/`cryptotest`, runtime/secret, MLDSA44 docs guidance.
8. **HTTP:** remove manual HTTP/1 drain advice; close body only. Server/client
   ownership: `CrossOriginProtection`, `ResponseController`, HTTP/2 priority,
   server limits in `http-services.md`; transport/client/TLS in
   `http-operations.md`.
9. **Design record:** this v3 record supersedes v2 architecture/records; v2 is
   marked superseded, keeping historical evidence.
10. **Split ownership:** naming moved out of `style-and-design.md`;
    measurement vs optimization split between `benchmarking.md` and
    `performance.md`; files/paths moved from `data-json-io.md` to
    `os-and-files.md`; auth/session policy moved from `security.md` and
    `http-operations.md` to `auth-and-sessions.md`; dependency direction moved
    from `style-and-design.md` to `architecture.md`; public API/compatibility
    rules consolidated in `api-design.md`; golangci-lint v2 config, linter
    selection, exclusions/nolint, and CI workflow consolidated in `lint.md`.
11. **Modernize tree:** `modern-go.md` is a 1,500–3,500-char router to five
    3,500–9,000-char topic files under `modernize/` (`go-1.27.md`,
    `versions-1.21-1.26.md`, `deprecated-apis.md`, `tooling.md`, `workflow.md`).
    External-only claims were verified against Go 1.27.x docs/source; conflicts
    (pinned golangci-lint binary, deliberate JSON v1/v2 policy, `math/rand` not
    deprecated as a package) follow official docs. No other nested tree.

## File map and ownership

| Reference | Owns | Key 1.27 changes |
| --- | --- | --- |
| `modern-go.md` | 1,500–3,500-char router to `modernize/`; version gate and scope hard rules | router only; no duplicate tables/code |
| `modernize/go-1.27.md` | Go 1.27 language/stdlib/runtime, PQC baseline, 1.27 old→new table, upgrade-risk checklist | generic methods, promoted keys, inference, URL/Values.Clone, big.Int.Divide, JSON v2, uuid, mldsa, goroutineleak, HTTP/1 drain |
| `modernize/versions-1.21-1.26.md` | Version-by-version modernizations for Go 1.21–1.26 | range over int, rand/v2, cuts/iterators, Root/omitzero, t.Context/b.Loop, WaitGroup.Go, errors.AsType/new(expr) |
| `modernize/deprecated-apis.md` | Deprecated/replaced packages and APIs with migration order | math/rand caveat, crypto/ecdh, reflect/runtime, cipher modes, stdlib crypto, UUID, TLS Rand |
| `modernize/tooling.md` | `go fix`, `modernize` linter, `stdversion`, `go doc`, `go mod tidy`, tool directives, dependency updates | Go 1.27 analyzer list, coverage differences, pinned golangci-lint caveat |
| `modernize/workflow.md` | Inline/full-scan modes, `.modernize` ignored suggestions, baselines, priority guide, PR staging | scope discipline and verification loop |
| `style-and-design.md` | Functions, constructors, comments, package-level style; links naming/architecture | gofmt alignment note, 1.27 examples, one source of truth pointers |
| `naming-conventions.md` | Package, identifier, initialism, receiver, getter, error, boolean, test naming | new focused reference; call-site naming rules |
| `language-and-idioms.md` | Types, pointers, slices, maps, strings, generics, range | generic methods, promoted literal keys, generalized function inference, pointer-to-local clarity |
| `interfaces.md` | Consumer interfaces, method sets/receivers, embedding, assertions/switches, generics boundaries | Go 1.27 generic-method/interface limits, consumer seams, checked assertions |
| `design-patterns.md` | Composition, options, middleware, strategy, worker pool | options/config validation, panic contract, generic-method boundary |
| `architecture.md` | Dependency direction, package boundaries, ports/adapters, modules/monorepos | new focused reference; Mermaid dependency graph |
| `api-design.md` | Public API, constructors/options, error contracts, compatibility, deprecation, generics boundaries | new focused reference; semver/major version rules |
| `dependency-injection.md` | Constructor injection, composition root, fakes, Fx/Wire | refresh verified dates/versions |
| `errors.md` | Wrapping, `%w` pointer rule, `Is`/`AsType`/`Join`, panic/recover, boundaries | Go 1.27 vet `%w` pointer rule |
| `context.md` | Propagation, cancellation, causes, values, `WithoutCancel`, `AfterFunc` | exception alignment, synctest testing note |
| `concurrency.md` | Goroutines, channels, sync, atomics, pools, leaks, diagnostics | WaitGroup.Go panic rule, goroutineleak scope/limitations, synctest.Sleep |
| `testing.md` | Table tests, helpers, fuzzing, time/concurrency, HTTP, golden, doubles | exact synctest.Test rules, SetGlobalRandom, NewTestServer, synctest.Sleep |
| `benchmarking.md` | B.Loop, benchstat, profiles, trace, measurement evidence | Go 1.27 measurement context, benchstat discipline; PGO/GC/allocations routed to `performance.md` |
| `performance.md` | Allocations, escape analysis, retention, pooling, data layout, GC tuning, PGO | new focused reference; measure-before/after discipline |
| `troubleshooting.md` | Diagnosis, triage, profiles, trace, leaks, GODEBUG, version, Delve | goroutineleak limitations, flight recorder, traceback labels, go tool trace loopback |
| `security.md` | Trust boundaries, input, paths, secrets, crypto, TLS, supply chain | PQC 1.27.x, FIPS v1.26.0, checksum ML-DSA, cryptotest, runtime/secret, JSON stricter defaults, Root/IsLocal; auth/session policy routed to `auth-and-sessions.md` |
| `auth-and-sessions.md` | Authn/authz, password hashing, JWT/OIDC/OAuth2, sessions, cookies, CSRF/CORS, key rotation | new focused reference; OWASP/RFC/library sources |
| `safety.md` | any/reflection/unsafe/cgo, bounds, aliasing, races, input limits | 1.27 awareness, pointer/local clarity |
| `os-and-files.md` | Files/paths, Root/OpenInRoot, permissions, atomic writes, env/signals, child processes | new focused reference; moved file/path/process rules from `data-json-io.md` |
| `data-json-io.md` | Bounded I/O, JSON v1/v2, time/money, UUID | v2 behavior/options/migration, streaming decoders, uuid; file/path work routed to `os-and-files.md` |
| `database.md` | Pool, queries, transactions, sql.Conn, drivers, migrations | keep, refresh fixture/examples |
| `configuration.md` | Typed config, precedence, Viper optional, validation/secrets/tests | verify versions, Go 1.27 examples |
| `networking.md` | net/netip, TCP/UDP/Unix sockets, DNS, dial/listen timeouts, keepalive, connection limits, socket lifecycle | new focused reference; context/deadline/bounded-accept rules |
| `http-services.md` | ServeMux, server limits, middleware, CrossOriginProtection, shutdown, tests | MaxHeaderValueCount, ResponseController, CrossOriginProtection, HTTP/2 priority, NewTestServer, 499/504 |
| `http-operations.md` | Client/transport, retries, pagination, proxy, TLS; links auth/streaming | remove drain law, auto-drain, TLS PQC, URL.Clone, SSRF; auth moved to `auth-and-sessions.md` |
| `streaming-and-realtime.md` | SSE, WebSocket, chunked/streaming HTTP, flush/deadlines, backpressure, heartbeats, reconnect, tests | new focused reference; ResponseController and origin/auth limits |
| `observability.md` | slog, correlation, metrics, traces, health, alerts, pprof | verify versions, logger/redaction, Go 1.27 details |
| `modules-and-tooling.md` | go/toolchain, layout, go fix/vet/fmt/build/doc/deps/CI/generate | current 1.27.x patch, go fix workflow, go doc -ex, gofmt, require merge |
| `lint.md` | golangci-lint v2 config, linter selection, exclusions/nolint, CI workflow, baseline/ratchet | new focused reference; v2 `version: "2"` config, pinned version, no `default: all` |
| `ecosystem-packages.md` | Dependency policy, selection, defaults, prefer/avoid | refresh reviewed date, v2 JSON/uuid/mldsa notes |
| `popular-libraries.md` | Catalog router index (task → catalog file), standard-library checkpoints | 1,500–3,500 chars; no duplicate package tables |
| `review-checklist.md` | Ordered review, deep dives, evidence, false positives | 29 checks covering every owner including lint, new references, and popular libraries |
| `catalog/*.md` | Six package selection lists | refresh reviewed date and version caveats |

## Interfaces and contracts

- **Entry point:** `skills/golang/SKILL.md`; description triggers ordinary Go,
  review, tests, stdlib HTTP, config, modules, package selection, safety.
- **Compatibility:** Go 1.27.x only; below 1.27 is an upgrade recommendation.
- **Loaded per task:** `SKILL.md` + one primary reference; modernization loads
  `modern-go.md` + one `modernize/` file. One secondary only for a named
  boundary, catalog routing/selection, or review deep dive.
- **Examples:** generic, domain-neutral names; paired `// Bad`/`// Good` only
  where required/useful; compile-checkable in `.plans/fixtures/golang-v3/` where
  not marked partial.
- **Verification:** no tracked gate script/CI; local manual Python checks plus
  Go fixture `gofmt`, `go vet`, `go test -count=1 -race ./...`.

## Testing and evidence

- Research dossier: `.superpowers/research/golang/`.
- Ignored fixture: `.plans/fixtures/golang-v3/` with `go.mod` at `go 1.27`;
  verified on Go 1.27.x. Tests cover language, errors, context,
  concurrency, synctest, JSON v1/v2 options/streaming, UUID, `os.Root`/
  `OpenInRoot`, HTTP server/client, streaming/ResponseController, networking
  (`netip`/timeouts), auth/session helpers, API/architecture examples, security/
  PQC/TLS symbols, interfaces, modernize examples (`range` over int, rand/v2,
  CutPrefix/CutLast, SplitSeq, TypeFor, cmp.Or, maps/url clones, `big.Int.Divide`,
  unique/weak), and representative reference examples.
  The documented golangci-lint v2 starter config passes
  `golangci-lint config verify`; `golangci-lint run` executes against the
  fixture and reports expected findings in its intentionally simple code.
- Fixture verification commands and observed results on Go 1.27.x:
  `gofmt -l .` → no output (clean); `go vet ./...` → pass; `go test -count=1
  -race ./...` → pass (`ok example.com/golangv3`). Environment/toolchain
  details are recorded in the ignored `.plans/evidence-golang-v3.md`.
- Manual checks: SKILL budget 7,000–9,500; top-level/`modernize/` references
  3,500–9,000; routers/catalogs 1,500–3,500; modernize router covers all five
  tree files in order; canonical order; required headings; 1–2 Related refs;
  paired `// Bad`/`// Good` fences only on required/allowed high-impact refs;
  relative links/anchors; no Go 1.26 compat guidance; no retired gate script
  references.
- Fresh independent review against the research dossier; fix Critical/Important
  findings; rerun checks; commit focused changes.
- Third-wave additions (`naming-conventions.md`, `architecture.md`,
  `api-design.md`, `performance.md`, `auth-and-sessions.md`, `os-and-files.md`,
  `networking.md`, `streaming-and-realtime.md`) tightened ownership splits and
  updated the router, review checklist, AGENTS/CONTRIBUTING contracts, and fixture.
- Added `lint.md` for golangci-lint v2 configuration and best practices, updated
  the canonical order/router/checklist, and verified the starter config with
  `golangci-lint config verify`.
- Split modernization into `modern-go.md` router + `modernize/` tree, verified
  external-only claims against Go 1.27.x docs/source, added fixture coverage, and
  updated contracts/docs/ignored evidence.

## Risks

| Risk | Mitigation |
| --- | --- |
| Content drift from official Go | Source table per ref; coverage matrix; independent review |
| Budget overflow after adding code examples | Tighten duplicate prose; split only if a real sub-concern; never pad |
| Overlapping ownership | File map one owner per rule; Related refs link instead of copy |
| JSON v1/v2 confusion | Explicit decision and migration rule; examples of both behavior differences |
| PQC/FIPS facts age quickly | Cite current 1.27.x patch guidance + official blog; version line and sources |
| Catalog versions rot | Refresh reviewed date; verify third-party versions; caveat always verify |
| Lint tool/config drift | Pin golangci-lint v2, require `config verify`, reuse starter config, review `migrate` output |
| Modernize tree/router drift | Keep five-file route table in `modern-go.md`; one contract per topic; check budgets/links/gofmt |
| External modernize claims rot | Verify against official Go docs/source; record accepted/rejected claims; link owners instead of copying |
| Agents load all references | Route table + one primary rule; no eager-load instructions |
