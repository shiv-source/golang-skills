# Skill authoring

Owns the product skill contract and Go content rules for `skills/**`. Core/package boundary checks live in
[docs/skill-architecture.md](../../../../docs/skill-architecture.md); always-on policy lives in
[AGENTS.md](../../../../AGENTS.md). Pipeline gates, roles, and handoffs live in
[.agents/README.md](../../../../.agents/README.md) and [docs/agent-teams.md](../../../../docs/agent-teams.md).

## Layout and routing

- Product skills live in `skills/golang` and `skills/golang-<package>/`. Package skills stay flat: `SKILL.md` plus
  `references/*.md` directly under `references/` (no nested directory or index), with every reference named in
  `SKILL.md`. They require the `golang` skill installed alongside and reference it by skill name, never sibling paths or
  a local baseline copy; none carries `go-baseline.md`.
- Echo lives in `skills/golang-echo` (Echo v5.5.x); Cobra lives in `skills/golang-cobra` (Cobra v1.10.x); future
  packages follow the same pattern. Core `golang` stays package-agnostic: split mixed guidance so the package-agnostic
  rule stays in core and the package skill is linked by name; core never teaches third-party import paths, API
  signatures, config fields, generator flags, or package version tables.
- SSE and WebSocket integration stay out of `golang-echo`; generic realtime HTTP belongs to
  `skills/golang/guides/streaming-and-realtime/streaming-and-realtime.md`.
- Skill frontmatter: directory name and `name` match with lowercase letters, digits, and hyphens only; `description`
  starts with "Use when", is third person, names triggers only, and stays under 1024 characters.
- `SKILL.md` carries judgment and routing, not reference depth. It routes all 33 `golang` entries by convention:
  `topic.md` means `guides/<topic>/<topic>.md`. A task loads one primary guide; if it is a hub, add one routed sibling
  in the same directory (two files). Three files are allowed only for a cross-layer review or package selection
  (`ecosystem-packages.md` + `popular-libraries.md` + one catalog sibling).
- Relative links resolve; examples are short and compile-checkable; no `TODO` or placeholder content.
- If a skill reference is missing, apply the `SKILL.md` floor and say so.

## Guide shapes and headings

- Topic entries live at `guides/<topic>/<topic>.md`. An entry without siblings is a full topic guide (3,500–9,000
  characters) with heading order `## Read this when` → `**Version:**` → `## Hard rules` → topic sections →
  required/optional `## Bad to good` → `## Checklist` (optionally followed by `## Verify`) or `## Verify` →
  `## Related references` → `## Sources`.
- An entry with sibling guides is a **hub** (1,500–3,500 characters) with heading order `## Read this when` →
  `**Version:**` → `## Hard rules` → `## Route this topic` → `## Related references` → `## Sources`; it has no
  `Bad to good` or `Checklist`, and its route table covers every sibling guide exactly once. Non-catalog **leaf guides**
  are 1,500–9,000 characters with the standard topic heading order/checklist contract.
- `golang` catalog guides (`guides/popular-libraries/*.md`) are compact tables (1,500–3,500 characters) with
  `Read this when`, `Version`, `Related references`, and `Sources`; they do not use the standard
  `Hard rules`/`Checklist` contract. `modern-go.md` and `popular-libraries.md` are hubs. Never add a second nested
  resource tree below a topic.
- Every guide ends with `## Related references` (1–2 essential relative paths with reasons) and `## Sources`; backticked
  relative paths and anchors resolve from the guide's own directory.
- Character budgets are normalized Markdown content counts: table padding/separator expansion, prose wrapping
  whitespace, and blockquote markers are excluded; fenced code and frontmatter remain raw. `tools/markdown_policy`
  enforces budgets and the `golang` layout contract above (routes, headings, related refs, `Bad to good` allowlist);
  update the checker and tests with this section.

## Bad to good and Common mistakes

- `## Bad to good` with paired generic bad/good Go examples is required only for high-impact guides:
  `auth-and-sessions/sessions-and-csrf.md`, `concurrency/goroutines-and-channels.md`, `context/context.md`,
  `errors/errors.md`, `http-operations/client-and-transport.md`, `os-and-files/file-io-and-atomicity.md`,
  `safety/type-and-reflection.md`, `security/trust-boundaries.md`, and `streaming-and-realtime/sse.md`. Existing useful
  examples in `configuration/typed-config.md`, `data-json-io/data-json-io.md`,
  `http-services/requests-and-responses.md`, `observability/logging-and-correlation.md`, and
  `testing/table-and-helpers.md` may stay only while they teach a unique lesson; all other guides omit `Bad to good`.
  Never add it to satisfy a template or duplicate prose/another guide.
- Examples stay domain-neutral and compile-checkable. Each pair uses the same scenario/signature, names every app-owned
  symbol in a `// Partial:` header (or compiles in the fixture), fixes every defect named in Bad without introducing a
  new violation, and shows critical checks in code—not only in comments.
- Every `golang-echo` reference needs paired `## Bad to good` Go examples; every `golang-cobra` reference uses a
  `## Common mistakes` table, not `## Bad to good`. Both companion skills end with `## Related references` and
  `## Sources`.

## Go content policy

- **Go 1.27.x only.** `skills/golang` targets Go 1.27.x only; no Go 1.26 compatibility is supported. A module below 1.27
  gets an upgrade recommendation, not a compatibility layer; never add older-version fallbacks or silently bump the `go`
  line.
- **No legacy standards.** Do not teach, recommend, or preserve pre-1.27 idioms. Pre-1.27 patterns appear only as **do
  not write** examples paired with the Go 1.27 replacement.
- **Versions and defaults.** New projects default to Echo v5 for web, Cobra for CLI, and Viper for configuration; follow
  an existing repository choice and never add a second framework for the same job. Use the latest stable release
  compatible with Go 1.27.x for a package being added or upgraded; do not opportunistically upgrade unrelated
  dependencies.
- **Selection and catalog.** Prefer the standard library; otherwise choose a maintained, well-reputed package over
  reinventing a solved problem; do not add a dependency for a trivial helper. Keep detailed package lists in
  `skills/golang/guides/popular-libraries/`; keep the hub in `popular-libraries.md` and policy/defaults in
  `ecosystem-packages.md`.
- **Modernization.** Keep modernization depth in `skills/golang/guides/modern-go/`; keep the hub in `modern-go.md` and
  verify external-only claims against official Go docs before adding them.
- **Lint v2.** Lint guidance targets golangci-lint v2 only: committed `.golangci.yml` with `version: "2"`;
  `default: standard` plus explicit high-signal linters; pinned binary; targeted exclusions/`//nolint` with reasons; no
  global disable of core linters. Details live in `guides/modules-and-tooling/lint.md`.

## Skill quality gates

- **Routing:** `SKILL.md` has a route table; every reference is routed; the router loads one or two files.
- **Version:** an explicit version floor and an outdated-to-current table; below the floor is an upgrade recommendation.
- **Contract:** frontmatter, reference headers, budgets, related references, bad/good code where required, and relative
  links are valid.
- **Safety:** security rules, least privilege, no secrets, and untrusted input treated as data.
- **Evidence:** claims cite a path, command, SHA, or version and its observed result.
- **Lifecycle:** owner, status, stale-guidance replacement, and updated repository contracts.
- **Portability:** skills resolve links alone; `golang-echo` and `golang-cobra` declare `golang` as their required
  companion skill and reference it by skill name.
