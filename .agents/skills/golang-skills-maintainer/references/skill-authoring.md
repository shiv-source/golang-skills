# Skill authoring

Owns product-skill contracts and Go content rules. Boundaries:
[docs/skill-architecture.md](../../../../docs/skill-architecture.md); policy: [AGENTS.md](../../../../AGENTS.md); gates:
[.agents/README.md](../../../../.agents/README.md), [docs/agent-teams.md](../../../../docs/agent-teams.md).

## Layout and routing

- Frontmatter: `name` matches directory (lowercase/digits/hyphens); `description` starts "Use when", third person,
  triggers only, under 1024 characters.
- `SKILL.md` routes every reference once, carrying judgment not depth. `golang` routes 34 entries (`topic.md` →
  `guides/<topic>/<topic>.md`): one primary guide plus one hub sibling, or three files only for cross-layer
  review/package selection (`ecosystem-packages.md` + `popular-libraries.md` + one catalog sibling). Package `SKILL.md`
  routes every `references/*.md` once.
- No `TODO`/placeholders; a missing reference uses the `SKILL.md` floor.

## `golang-migration` contract

H2 orders (plus `**Version:**`); `RP` = `Read this when` → `**Version:**` → `Hard rules`.

- Standalone (not a package skill; no `golang` requirement): `SKILL.md`; shared procedure `references/workflow.md`;
  `references/hops/go-<from>-to-<to>/` with `index.md`, `coverage.md`, `checklist.md`, and six leaves:
  `language-and-compiler.md`, `runtime-and-platform.md`, `standard-library.md`, `toolchain-and-modules.md`,
  `security-and-compatibility.md`, `deprecations-and-removals.md`. Hops are unique adjacent pairs `go-1.<N>-to-1.<N+1>`.
- Routing: `SKILL.md` reads `go.mod`, routes `workflow.md` and each `hops/go-<from>-to-<to>/index.md` once (relative to
  `references/`; no other targets), refuses combined hops, and never routes a cross-minor pair. Hop `index.md` routes
  every other `*.md` in its directory once and nothing outside it (hop-relative filenames), by precondition, order, and
  inventory. No cross-hop links; movement returns via `SKILL.md`.
- H2 orders: `SKILL.md`: `Version policy` → `Project check` → `Route the task` → `Hard rules` → `Verify` → `Red flags` →
  `Sources` (no `Related references`/examples). `index.md`: `RP` → `Route this hop` → `Related references` → `Sources`.
  Support docs/leaves: `RP` → topic(s) → [`Before and after` in code-bearing leaves] → `Checklist`|`Verify` →
  `Related references` → `Sources`; non-leaves never use paired examples.
- Coverage: `coverage.md` maps each source section/API change to action class
  (`required|recommended|optional|no-action`), owning leaf, verification method; no-action rows cite evidence; optional
  adoption never blocks; six dimensions always exist.
- Budgets (normalized): `SKILL.md` 3,500–7,000; support docs 1,500–7,000; hop `index.md` 1,500–4,000; hop leaves
  1,500–9,000; never pad or shorten safety rules/examples.

## Guide shapes and headings

- Guides: `guides/<topic>/<topic>.md`. Full guide (3,500–9,000): `Read this when` → `**Version:**` → `Hard rules` →
  topic → required/optional `Bad to good` → `Checklist` (then optional `Verify`) or `Verify` → `Related references` →
  `Sources`.
- Hub (1,500–3,500): `Read this when` → `**Version:**` → `Hard rules` → `Route this topic` → `Related references` →
  `Sources`; no `Bad to good`/`Checklist`; routes every sibling once. Leaf guides (1,500–9,000) follow the full
  contract.
- Catalogs (`guides/popular-libraries/*.md`, 1,500–3,500): `Read this when`, `Version`, `Related references`, `Sources`;
  hubs `modern-go.md`/`popular-libraries.md`; no nested trees.
- Package skills are mechanically validated by `tools/markdown_policy`. Package `SKILL.md`: `Version policy` →
  `Project check` → `Route the task` → `Hard rules` → `Top <package> mistakes to avoid` → `Workflow` → `Verify` →
  `Red flags` → `Sources` (no `Related references`). Refs: `Read this when` → `**Version:**` → `Hard rules` → topic →
  `Bad to good` (Cobra: `Common mistakes`) → `Checklist` or `Verify` → `Related references` → `Sources`.
- References end with `Related references` (1–2 relative paths with reasons) + `Sources`; backticked paths/anchors
  resolve locally; product `SKILL.md` omits `Related references`. Normalized budgets collapse table padding/separators,
  wrapping whitespace, and blockquote markers; code/frontmatter raw. `tools/markdown_policy` enforces package/migration
  budgets/layout; keep checker/tests synced.

## Bad to good, Common mistakes, and Before and after

- `Bad to good` paired generic bad/good Go examples are required only for: `auth-and-sessions/sessions-and-csrf.md`,
  `concurrency/goroutines-and-channels.md`, `context/context.md`, `errors/errors.md`,
  `http-operations/client-and-transport.md`, `os-and-files/file-io-and-atomicity.md`, `safety/type-and-reflection.md`,
  `security/trust-boundaries.md`, and `streaming-and-realtime/sse.md`. Allowed for unique lessons:
  `configuration/typed-config.md`, `data-json-io/data-json-io.md`, `http-services/requests-and-responses.md`,
  `observability/logging-and-correlation.md`, and `testing/table-and-helpers.md`. Other core guides omit it; never add
  for templates/duplication.
- Examples are domain-neutral, compile-checkable; pairs share scenario/signature, use `// Partial:` or fixture
  compilation, fix every Bad defect without new violations, and show critical checks in code, not comments.
- `golang-echo`/`golang-jose` refs need paired `Bad to good` examples; `golang-cobra` refs use `Common mistakes`;
  `golang-jose` `SKILL.md` has `Top go-jose mistakes to avoid`.
- `golang-migration` uses paired `Before and after` only in hop topic leaves (never `Bad to good`/`Common mistakes`);
  Go-fenced leaves put a paired section immediately before `Checklist`/`Verify`. `Before` is
  source-only/removal/replacement data (never recommended); `After` is the destination replacement, compiles on the
  hop's destination toolchain (`go1.26.12` for `go-1.25-to-1.26`, `go1.27.5` for `go-1.26-to-1.27`); pairs share
  scenario/signature (`// Partial:` or fixture). No-code leaves record no-action evidence.

## Go content policy

- **Go 1.27.x only; no Go 1.26 compatibility.** Modules below 1.27 get an upgrade recommendation, not a compatibility
  layer; never add fallbacks or silently bump the `go` line. Scoped exception: `golang-migration` writes its destination
  version and shows older versions only as source/removal/replacement data (never recommended); current-target guidance
  stays in `golang`.
- **No legacy standards.** Show pre-1.27 idioms only as **do not write** pairs with the Go 1.27 replacement.
- **Versions/defaults.** Floors: Echo v5.5.x, Cobra v1.10.x, go-jose v4.1.9+; defaults: Echo v5 (web), Cobra (CLI),
  Viper (config); follow existing choices; never a second framework for one job. Use latest stable Go 1.27.x-compatible
  releases; never opportunistically upgrade unrelated deps.
- **Selection/catalog.** Prefer stdlib; else maintained, well-reputed packages over reinventing; never a dependency for
  a trivial helper. Lists: `skills/golang/guides/popular-libraries/` (hub `popular-libraries.md`; defaults
  `ecosystem-packages.md`).
- **Modernization.** Depth: `skills/golang/guides/modern-go/` (`modern-go.md` hub); verify external claims against
  official Go docs.
- **Lint v2.** golangci-lint v2 only: `.golangci.yml` `version: "2"`, `default: standard` + high-signal linters, pinned
  binary, reasoned exclusions/`//nolint`, no global disable of core linters (`guides/modules-and-tooling/lint.md`).

## Skill quality gates

- **Routing/version:** every reference/hop routed once; migration loads `workflow.md` + next adjacent hop only; version
  floor + outdated-to-current table; below floor = upgrade.
- **Contract/safety/evidence:** valid frontmatter, headers, budgets, related references, examples, links; least
  privilege, no secrets, untrusted input as data; claims cite path/command/SHA/version + result; owner/status/stale
  replacement/contracts current; links resolve alone; package skills require `golang`; migration links only for depth.
