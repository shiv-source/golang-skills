# Skill authoring

Owns product/migration contracts and Go content rules. Boundaries:
[docs/skill-architecture.md](../../../../docs/skill-architecture.md); policy [AGENTS.md](../../../../AGENTS.md); gates
[.agents/README.md](../../../../.agents/README.md), [docs/agent-teams.md](../../../../docs/agent-teams.md).

## Layout and routing

- Frontmatter: `name` matches directory (lowercase/digits/hyphens); `description` starts "Use when", third person,
  triggers only, <1024 chars.
- `SKILL.md` routes each reference once with judgment; package `SKILL.md` routes every `references/*.md` once. `golang`
  routes 34 entries (`topic.md` → `guides/<topic>/<topic>.md`): one primary + one hub sibling, or three files only for
  cross-layer review/package choice (`ecosystem-packages.md` + `popular-libraries.md` + one sibling).
- No `TODO`/placeholders; missing reference uses `SKILL.md` floor.

## Migration workflow skills

`golang-migration`/`golang-echo-migration` are standalone versioned workflows (not package skills; no
`golang`/`golang-echo`); per-skill config supplies hop regex/adjacency, required leaves, target stack. `RP` =
`Read this when` → `**Version:**` → `Hard rules`; H2 orders below.

- Shared: `SKILL.md`, `references/workflow.md`, `references/hops/<hop>/` (`index.md`, `coverage.md`, `checklist.md`,
  leaves). `SKILL.md` reads project versions (`go.mod`; Echo checks Go 1.27.x/delegates lower Go), routes `workflow.md`
  and each hop `index.md` once (relative to `references/`; no other targets), refuses combined/non-adjacent hops. Hop
  `index.md` routes every other hop `*.md` once and nothing outside (hop-relative filenames), by
  precondition/order/inventory; no cross-hop links (via `SKILL.md`).
- `golang-migration`: hop regex `go-1.<N>-to-1.<N+1>` (unique adjacent Go minor pairs); six Go leaves (architecture);
  target Go 1.27.x (`go1.26.12`, `go1.27.5`).
- `golang-echo-migration`: hop regex `echo-v<N>-to-v<N+1>` (unique adjacent Echo major pairs; first `echo-v4-to-v5`; no
  direct v4→v6); six Echo leaves (architecture); target Go 1.27.x + Echo v5.5.0 (After compiles on Go 1.27.5 + Echo
  v5.5.0), Go 1.27.x required upfront; v4 source/removal/paired-before only, never recommended.
- H2 orders: `SKILL.md`: `Version policy` → `Project check` → `Route the task` → `Hard rules` → `Verify` → `Red flags` →
  `Sources` (no `Related references`/examples); `index.md`: `RP` → `Route this hop` → `Related references` → `Sources`;
  support/leaves: `RP` → topic(s) → [code-bearing `Before and after`] → `Checklist`|`Verify` → `Related references` →
  `Sources`; non-leaves no pairs.
- Coverage: `coverage.md` maps each source section/API change to action class
  (`required|recommended|optional|no-action`), leaf, verification; no-action rows cite evidence; optional adoption
  non-blocking; six dimensions always exist.
- Budgets (shared, normalized): `SKILL.md` 3,500–7,000; support docs 1,500–7,000; hop `index.md` 1,500–4,000; hop leaves
  1,500–9,000; never pad/shorten safety/examples.

## Guide shapes and headings

- Guides: `guides/<topic>/<topic>.md`. Full guide (3,500–9,000): `Read this when` → `**Version:**` → `Hard rules` →
  topic → required/optional `Bad to good` → `Checklist` (optional `Verify`) or `Verify` → `Related references` →
  `Sources`. Hub (1,500–3,500): same prefix → `Route this topic` → `Related references` → `Sources`; no
  `Bad to good`/`Checklist`, routes each sibling once; leaf (1,500–9,000) uses full contract.
- Catalogs (`guides/popular-libraries/*.md`, 1,500–3,500): `Read this when`, `Version`, `Related references`, `Sources`;
  hubs `modern-go.md`/`popular-libraries.md`; no nested trees.
- Package `SKILL.md`: `Version policy` → `Project check` → `Route the task` → `Hard rules` →
  `Top <package> mistakes to avoid` → `Workflow` → `Verify` → `Red flags` → `Sources` (no `Related references`). Refs:
  `Read this when` → `**Version:**` → `Hard rules` → topic → `Bad to good` (Cobra: `Common mistakes`) → `Checklist` or
  `Verify` → `Related references` → `Sources`.
- References end with `Related references` (1–2 relative paths + reasons) + `Sources`; backticked paths/anchors resolve
  locally; product `SKILL.md` omits it. Normalized budgets collapse table padding/separators, wrapping, blockquote
  markers; code/frontmatter raw. `tools/markdown_policy` validates package/migration contracts, budgets, layout; sync
  tests.

## Bad to good, Common mistakes, and Before and after

- `Bad to good` pair generic bad/good Go examples required only for: `auth-and-sessions/sessions-and-csrf.md`,
  `concurrency/goroutines-and-channels.md`, `context/context.md`, `errors/errors.md`,
  `http-operations/client-and-transport.md`, `os-and-files/file-io-and-atomicity.md`, `safety/type-and-reflection.md`,
  `security/trust-boundaries.md`, and `streaming-and-realtime/sse.md`. Allowed for unique lessons:
  `configuration/typed-config.md`, `data-json-io/data-json-io.md`, `http-services/requests-and-responses.md`,
  `observability/logging-and-correlation.md`, and `testing/table-and-helpers.md`. Other core guides omit it (no
  templates/duplication).
- Examples are domain-neutral, compile-checkable; pairs share scenario/signature, `// Partial:` or fixture, fix every
  Bad defect without new violations, show critical checks in code.
- `golang-echo`/`golang-jose`/`golang-pgx` refs need paired `Bad to good`; `golang-cobra` uses `Common mistakes`;
  `golang-jose`/`golang-pgx` `SKILL.md` use `Top go-jose mistakes to avoid`/`Top pgx mistakes to avoid`.
- Paired `Before and after` only in hop topic leaves (never `Bad to good`/`Common mistakes`), immediately before
  `Checklist`/`Verify` in Go-fenced leaves. `Before` is source-only/removal/replacement data (never recommended);
  `After` compiles on the hop target stack (Go `go1.26.12`/`go1.27.5`; Echo Go 1.27.5 + Echo v5.5.0); pairs share
  scenario/signature (`// Partial:` or fixture). No-code leaves record no-action evidence.

## Go content policy

- **Go 1.27.x only; no Go 1.26 compatibility.** Below 1.27, recommend an upgrade, not a compatibility layer; never add
  fallbacks or silently bump `go`. Scoped exceptions: `golang-migration` writes its destination and shows older Go only
  as source/removal/replacement (never recommended), guidance in `golang`; `golang-echo-migration` shows v4 only as
  source/removal/paired-before, targets Go 1.27.x + Echo v5.5.0, delegates lower Go to `golang-migration`; never
  combine.
- **No legacy standards.** Show pre-1.27 idioms only as **do not write** pairs with the Go 1.27 replacement.
- **Versions/defaults.** Floors: Echo v5.5.x, Cobra v1.10.x, go-jose v4.1.9+, pgx v5.14.1+ (PostgreSQL 15–19); defaults
  Echo v5 (web), Cobra (CLI), Viper (config); follow existing choices; never a second framework; pgx v4 upgrades use
  upstream's v5 guide; latest stable Go 1.27.x-compatible releases, no opportunistic upgrades.
- **Selection/catalog.** Prefer stdlib, else maintained, well-reputed packages; no dependency for a trivial helper. See
  `skills/golang/guides/popular-libraries/` (`popular-libraries.md` hub; defaults `ecosystem-packages.md`).
- **Modernization.** Depth: `skills/golang/guides/modern-go/` (`modern-go.md` hub); verify external claims vs Go docs.
- **Lint v2.** golangci-lint v2 only: `.golangci.yml` `version: "2"`, `default: standard` + high-signal linters, pinned
  binary, reasoned exclusions/`//nolint`, no global core-linter disable (`guides/modules-and-tooling/lint.md`).

## Skill quality gates

- **Routing/version:** every reference/hop routed once; migrations load `workflow.md` + next adjacent hop; version
  floor/outdated table; below floor = upgrade.
- **Contract/safety/evidence:** valid frontmatter/headings/budgets/links/examples/related refs; least privilege, no
  secrets, untrusted input as data; claims cite path/command/SHA/version + result; owner/status/stale
  replacement/contracts current; portable links; package skills require `golang`; migration links only for depth.
