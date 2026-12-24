# AGENTS.md

Operating contract for agents and contributors. When this file conflicts with a
skill's `SKILL.md`, the skill owns its domain; this file owns repository policy.

## Project Overview

Reusable agent skills for Go 1.27.x, maintained as their own repository so Go
guidance, modernization, framework skills, package catalog, and design records
can evolve independently.

| Skill | Owns | Shape |
| --- | --- | --- |
| `golang` | Ordinary Go 1.27 code, review, stdlib HTTP, configuration, packages, modernization, linting | 33 top-level references (including the `modern-go.md` and `popular-libraries.md` routers), five `modernize/` topic files, and six catalog files |
| `golang-echo` | Echo v5 services, architecture, routing, requests, response envelopes/pagination, templates, cookies, middleware, redirects/Auto TLS/Gzip, operations, tests | Thirteen flat references; requires `golang` skill |
| `golang-cobra` | Cobra CLIs, flags/Viper, completion/docs, CLI UX, tests | Five flat references; requires `golang` skill |

- **Owner:** `shiv-source`. **License:** Apache 2.0 (`LICENSE`, `NOTICE`).
- **Security:** read [SECURITY.md](SECURITY.md) before changing the trust model.
- The frontend and documentation skills live in the separate
  `shiv-source/agent-skills` repository.

## Repo Map

```text
skills/golang/SKILL.md                        # core Go judgment layer and router
skills/golang/references/                     # core depth, loaded on demand
skills/golang/references/api-design.md        # public API, compatibility, deprecation
skills/golang/references/architecture.md      # boundaries, layers, ports/adapters
skills/golang/references/auth-and-sessions.md # authn/z, JWT/OIDC, sessions, CSRF/CORS
skills/golang/references/benchmarking.md      # B.Loop, benchstat, profiles, traces
skills/golang/references/concurrency.md       # goroutines, channels, sync, atomics, leaks
skills/golang/references/configuration.md     # typed config, precedence, validation, secrets
skills/golang/references/context.md           # propagation, cancellation, causes, values
skills/golang/references/data-json-io.md      # bounded I/O, JSON v1/v2, UUID
skills/golang/references/database.md          # SQL pool, queries, transactions, migrations
skills/golang/references/dependency-injection.md # constructor injection, composition root, fakes
skills/golang/references/design-patterns.md   # composition, options, middleware, worker pools
skills/golang/references/ecosystem-packages.md # dependency policy and selection
skills/golang/references/errors.md            # wrapping, Is/AsType/Join, panic/recover
skills/golang/references/http-operations.md   # HTTP client, retries, pagination, proxies
skills/golang/references/http-services.md     # ServeMux, timeouts, middleware, shutdown
skills/golang/references/interfaces.md        # interface design, method sets, embedding
skills/golang/references/language-and-idioms.md # types, slices, maps, strings, generics, range
skills/golang/references/modules-and-tooling.md # go/toolchain, layout, go fix, build/CI
skills/golang/references/lint.md              # golangci-lint v2 config and workflow
skills/golang/references/modern-go.md         # modernization router (1.5–3.5K)
skills/golang/references/modernize/           # five modernization topics routed by modern-go.md
skills/golang/references/modernize/go-1.27.md # Go 1.27 language/stdlib/runtime and risks
skills/golang/references/modernize/versions-1.21-1.26.md # version-by-version modernizations
skills/golang/references/modernize/deprecated-apis.md # deprecated APIs and replacements
skills/golang/references/modernize/tooling.md # go fix, modernize linter, stdversion, tools
skills/golang/references/modernize/workflow.md # scope, baselines, ignored suggestions, PRs
skills/golang/references/naming-conventions.md # package, identifier, receiver names
skills/golang/references/networking.md        # sockets, netip, DNS, dial timeouts
skills/golang/references/observability.md     # slog, metrics, traces, health, pprof
skills/golang/references/os-and-files.md      # paths, Root, atomic writes, processes
skills/golang/references/performance.md       # allocations, retention, PGO, GC tuning
skills/golang/references/popular-libraries.md # catalog router (1.5–3.5K)
skills/golang/references/review-checklist.md  # ordered review, deep dives, evidence
skills/golang/references/safety.md            # any/reflect/unsafe/cgo, bounds, aliasing
skills/golang/references/security.md          # trust boundaries, crypto, TLS/PQC, supply chain
skills/golang/references/streaming-and-realtime.md # SSE, WebSocket, streaming HTTP
skills/golang/references/style-and-design.md  # functions, constructors, comments, style
skills/golang/references/testing.md           # table tests, fuzzing, synctest, httptest
skills/golang/references/troubleshooting.md   # diagnosis, profiles, leaks, GODEBUG, Delve
skills/golang/references/catalog/             # package catalog routed by popular-libraries.md
skills/golang/references/catalog/cli-and-config.md
skills/golang/references/catalog/data-and-messaging.md
skills/golang/references/catalog/files-and-cloud.md
skills/golang/references/catalog/http-and-auth.md
skills/golang/references/catalog/language-and-runtime.md
skills/golang/references/catalog/observability-and-testing.md
skills/golang-echo/SKILL.md                   # Echo v5 judgment layer
skills/golang-echo/references/architecture.md # app structure, DI, patterns
skills/golang-echo/references/routing.md      # routing, context, groups, static
skills/golang-echo/references/requests.md     # binding, DTOs, validation, uploads
skills/golang-echo/references/responses-and-errors.md # responses, errors, streams
skills/golang-echo/references/response-envelope.md # data/meta/error envelope, pagination
skills/golang-echo/references/templates.md    # Renderer, TemplateRenderer, c.Render
skills/golang-echo/references/cookies.md      # SetCookie, Cookie, Cookies, flags
skills/golang-echo/references/middleware.md   # order, security, logging, limits
skills/golang-echo/references/redirect.md     # redirect middleware, scheme trust
skills/golang-echo/references/auto-tls.md     # autocert, TLS config, custom server
skills/golang-echo/references/gzip.md         # Gzip/Decompress config and limits
skills/golang-echo/references/operations.md   # StartConfig, TLS, shutdown, proxies
skills/golang-echo/references/testing.md      # httptest, echotest, lifecycle
# golang-echo uses the companion skills/golang references for the Go floor
skills/golang-cobra/SKILL.md                  # Cobra judgment layer
skills/golang-cobra/references/commands.md    # architecture, tree, groups, exit codes
skills/golang-cobra/references/flags-and-config.md # pflag, deprecation, Viper, secrets
skills/golang-cobra/references/completion-and-docs.md # help, completion, cobra/doc
skills/golang-cobra/references/testing.md     # factory-based in-memory tests
skills/golang-cobra/references/cli-ux.md      # CLI grammar, output, streams, trust
# golang-cobra uses the companion skills/golang references for the Go floor
docs/index.md                                 # documentation index
docs/design/golang-skill.md                   # superseded v1 Go skill design
docs/design/golang-skill-v2.md                # superseded v2 Go skill design
docs/design/golang-skill-v3.md                # current v3 Go 1.27 skill design
docs/design/echo-skill-tree.md                # superseded Echo tree design
docs/design/split-library-skills.md           # superseded split-library design
docs/design/cobra-skill-v2.md                 # Cobra skill v2 design
docs/design/echo-skill-v2.md                  # Echo skill v2 design
README.md                                     # product overview
CONTRIBUTING.md                               # contribution workflow and verification
AGENTS.md                                     # agent and contributor contract
SECURITY.md                                   # trust model and reporting
LICENSE, NOTICE                               # Apache 2.0 and attribution
.plans/                                       # local plans and evidence (ignored)
.superpowers/                                 # local research and SDD scratch (ignored)
```
`.plans/`, `.superpowers/`, and `.playwright-mcp/` are local scratch and must not
be committed.

Keep this `## Repo Map` synchronized with the files: when you add, move, or
retire a reference, skill directory, or tracked document, update the map in the
same change.

## Rules

### Skill contract

- Directory name and frontmatter `name` match; lowercase letters, digits, and
  hyphens only.
- `description` starts with "Use when", is third person, names triggers only,
  and stays under 1024 characters.
- `SKILL.md` carries judgment and routing, not reference depth. Stay within
  7,000–9,500 characters.
- Every reference starts with `## Read this when`, has a `**Version:**` line,
  and ends with `## Sources`. Stay within 3,500–9,000 characters; `golang`
  catalog entries and routers (`modern-go.md`, `popular-libraries.md`) use
  1,500–3,500.
- Topic reference heading order is `## Read this when` → `**Version:**` →
  `## Hard rules` → topic sections → required/optional `## Bad to good` →
  `## Checklist` or `## Verify` → `## Related references` → `## Sources`.
  Routers use `Read this when` → `Version` → `Hard rules` → route table →
  `Related references` → `Sources`; catalogs use their compact table form.
- Every `golang` topic reference (except routers `modern-go.md` and
  `popular-libraries.md`) ends with `## Checklist` (or `## Verify`),
  `## Related references` (1–2 essential boundary links with reasons), and
  `## Sources`. `## Bad to good` with paired generic bad/good Go examples is
  required only for high-impact references where it prevents costly agent
  mistakes: `auth-and-sessions.md`, `concurrency.md`, `context.md`, `errors.md`,
  `http-operations.md`, `os-and-files.md`, `safety.md`, `security.md`, and
  `streaming-and-realtime.md`. Existing useful examples in `configuration.md`,
  `data-json-io.md`, `http-services.md`, `observability.md`, and `testing.md`
  may stay only while they teach a unique lesson; all other references omit
  `Bad to good`. Never add it to satisfy a template or duplicate prose/another
  reference. Examples stay domain-neutral and compile-checkable. Every
  `golang-echo` reference still needs `Bad to good`. `popular-libraries.md`
  routes to the catalog; `modern-go.md` routes to the five `modernize/*.md`
  topic files; `golang` catalog entries stay compact tables with related links
  and sources.
- Every top-level reference is reachable directly from `SKILL.md` (flat
  layout); `modernize/*.md` files route through `modern-go.md`, and `catalog/`
  through `popular-libraries.md`. A task loads one router + one topic (or one
  primary reference), three only for a cross-layer review.
- No other nested reference tree or `index.md` router; framework skills stay
  flat and direct.
- Relative links resolve; examples are short and compile-checkable; no `TODO`
  or placeholder content.
- One source of truth: put the rule in the file that owns it and link from
  elsewhere. If a reference is missing, apply the `SKILL.md` floor and say so.

### Change discipline

- Read `SKILL.md` and the routed references before editing.
- Preserve existing work and investigate unfamiliar files before changing or
  deleting them.
- Replace stale guidance; never append a second version alongside the old one.
- Never place secrets, tokens, personal data, or private URLs in a skill,
  example, or commit. Use `<redacted>` in examples.

### Go

`skills/golang` targets **Go 1.27.x only**, and no Go 1.26 compatibility is
supported.

- A module below 1.27 gets an upgrade recommendation, not a compatibility layer.
  Never add older-version fallbacks or silently bump the `go` line.
- No legacy coding standards: do not teach, recommend, or preserve pre-1.27
  idioms. Pre-1.27 patterns appear only as **do not write** examples paired with
  the Go 1.27 replacement.
- Defaults for new projects: Echo v5 for web, Cobra for CLI, Viper for
  configuration. Follow an existing repository choice; never add a second
  framework for the same job.
- Prefer the standard library. Otherwise choose a maintained, well-reputed
  package over reinventing a solved problem; do not add a dependency for a
  trivial helper.
- Use the latest stable release compatible with Go 1.27.x for a package being
  added or upgraded. Do not opportunistically upgrade unrelated dependencies.
- Keep detailed package lists in `skills/golang/references/catalog/`; keep the
  catalog router in `popular-libraries.md` and policy/defaults in
  `ecosystem-packages.md`.
- Keep modernization depth in `skills/golang/references/modernize/`; keep the
  router in `modern-go.md` and verify external-only claims against official Go
  docs before adding them.
- Lint guidance targets golangci-lint v2 only: committed `.golangci.yml` with
  `version: "2"`; `default: standard` plus explicit high-signal linters; pinned
  binary; targeted exclusions/`//nolint` with reasons; no global disable of core
  linters. Details live in `lint.md`.
- Keep framework guidance in its dedicated skill: Echo in `skills/golang-echo`,
  Cobra in `skills/golang-cobra`. Both skills keep references flat directly
  under their `references/` directory (no nested directory or index) and name
  every reference in `SKILL.md`. Both require the `golang` skill installed
  alongside and reference it by skill name (never sibling paths or a local
  baseline copy); neither carries `go-baseline.md`. SSE and WebSocket
  integration stay out of `golang-echo` (generic realtime HTTP belongs to
  `skills/golang/references/streaming-and-realtime.md`).

### Docs and plans

- Product overview: `README.md`. Contributor workflow: `CONTRIBUTING.md`. Design
  records: `docs/design/<slug>.md`.
- Local plans: `.plans/YYYY-MM-DD-NNN-<slug>.md`, git-ignored and never linked
  from tracked docs.
- Update `docs/index.md` when a tracked document is added, moved, or retired.
- Replace stale content in place; do not leave a superseded copy behind.

## Skill Quality

A release-quality skill meets all seven gates:

| Gate | Requirement |
| --- | --- |
| Routing | `SKILL.md` has a route table; every reference is routed; the router loads one or two files |
| Version | An explicit version floor and an outdated-to-current table; below the floor is an upgrade recommendation |
| Contract | Frontmatter, reference headers, budgets, related references, bad/good code where required, and relative links are valid |
| Safety | Security rules, least privilege, no secrets, and untrusted input treated as data |
| Evidence | Claims cite a path, command, SHA, or version and its observed result |
| Lifecycle | A design record, owner, status, and replacement of stale guidance |
| Portability | Skills resolve links alone; `golang-echo` and `golang-cobra` declare `golang` as their required companion skill and reference it by skill name |

## Verification

There is no tracked gate script or CI workflow. Verify changes manually and with
the Go 1.27 fixture:

- Skill structure, `SKILL.md` frontmatter, reference contracts, heading order,
  character budgets, `## Related references`, and routing coverage.
- `## Bad to good` exists only on required or allowed high-impact references and
  is absent from routers, catalog entries, `modernize/` topics, and all other
  references.
- Modernization router/tree coverage: `modern-go.md` route table covers every
  `modernize/*.md` topic, each topic has its checklist/verify/related links and
  no forced bad/good section, and relative references resolve.
- Relative links and anchors resolve; each skill installs and links alone.
- No v4 Echo APIs outside the marked table in `SKILL.md`; no SSE/WebSocket
  content in `golang-echo`.
- Lint guidance stays on golangci-lint v2 config (`version: "2"`) and never
  adds a tracked gate script or CI workflow to this repo.
- Go examples compile with Go 1.27.x; run the fixture (`gofmt -l .`, `go vet
  ./...`, `go test -count=1 -race ./...`) and `git diff --check`.

A verification claim names the command and its observed result. If no command
exists, say the check was manual.

## Git

- Branch from `main`; do not use a worktree unless asked.
- Use conventional commit subjects: `feat(golang): ...`, `fix(golang): ...`,
  `docs: ...`, `refactor(golang): ...`.
- Keep commits focused. Do not commit `.plans/`, `.playwright-mcp/`, or
  `.superpowers/`.
- Never push, merge to `main`, or open a pull request unless explicitly asked.
- Never rewrite published history.

## Definition of Done

- [ ] Routes and references are consistent and on-demand.
- [ ] Frontmatter, heading order, reference contracts, budgets, links, and
      anchors are valid.
- [ ] `Bad to good` appears only where required or allowed; modernize router/tree
      contracts pass.
- [ ] Go examples compile where applicable.
- [ ] `README.md` and `docs/index.md` reflect the change.
- [ ] `## Repo Map` is synchronized with added, moved, or retired files.
- [ ] Verification commands and observed results are recorded.
- [ ] The working tree is clean apart from ignored scratch.
