# AGENTS.md

Operating contract for agents and contributors. When this file conflicts with a
skill's `SKILL.md`, the skill owns its domain; this file owns repository policy.

## Project Overview

Reusable agent skills for Go 1.27.x, maintained as their own repository so Go
guidance, modernization, framework skills, and package catalog can evolve
independently.

The core `golang` skill owns the Go language, standard library, and
cross-cutting best practices. Third-party package guidance lives in
`skills/golang-<package>/` skills; see
[docs/skill-architecture.md](docs/skill-architecture.md).

| Skill | Owns | Shape |
| --- | --- | --- |
| `golang` | Ordinary Go 1.27 code, review, stdlib HTTP, configuration, packages, modernization, linting | 36 topic entries under `guides/<topic>/<topic>.md` (20 hubs, including `modern-go.md` and `popular-libraries.md`) plus 78 routed sibling guides |
| `golang-echo` | Echo v5 services, architecture, routing, requests, response envelopes/pagination, templates, cookies, middleware, redirects/Auto TLS/Gzip, operations, tests | Thirteen flat references; requires `golang` skill |
| `golang-cobra` | Cobra CLIs, flags/Viper, completion/docs, CLI UX, tests | Five flat references; requires `golang` skill |

- **Owner:** `shiv-source`. **License:** MIT (`LICENSE`).
- **Security:** read [SECURITY.md](SECURITY.md) before changing the trust model.
- The frontend and documentation skills live in the separate
  `shiv-source/agent-skills` repository.

## Repo Map

```text
skills/golang/SKILL.md                    # Go 1.27 judgment layer and router
skills/golang/guides/<topic>/<topic>.md   # 36 topic entries; 20 hubs route 78 sibling guides
skills/golang/guides/modern-go/*.md       # modern-go.md hub + 5 modernization guides
skills/golang/guides/popular-libraries/*.md # popular-libraries.md hub + 6 catalog guides
# Split hubs: security (3), http-services (7), configuration (3), testing (7),
# auth-and-sessions (4), streaming-and-realtime (4), os-and-files (3), safety (4),
# observability (3), networking (3), troubleshooting (3), http-operations (4),
# concurrency (3), time (3), caching (3), background-jobs (2),
# language-and-idioms (4), modules-and-tooling (4)
skills/golang-echo/SKILL.md               # Echo v5 judgment layer and router
skills/golang-echo/references/*.md        # 13 flat Echo v5 references
skills/golang-cobra/SKILL.md              # Cobra judgment layer and router
skills/golang-cobra/references/*.md       # 5 flat Cobra references
README.md                                 # product overview
CONTRIBUTING.md                           # contribution workflow and verification
AGENTS.md                                 # agent and contributor contract
docs/index.md                             # documentation map and entry point
docs/agent-teams.md                       # Claude Code team roster, presets, and .agents/ pipeline playbook
docs/skill-architecture.md                # core/package ownership and routing model
docs/design/markdown-formatting.md        # Markdown formatting standard and rollout
.agents/README.md                         # agent-team pipeline contract, stages, handoffs, ownership
.agents/agents/*.md                       # project agent/teammate role definitions
.agents/commands/team.md                  # /team kickoff command
.agents/commands/team-discuss.md          # /team-discuss design-only discussion command
.agents/templates/*.md                    # run, handoff, design, evidence, verification, review, release templates
.agents/skills/README.md                  # vendored skill provenance, license, overrides, update flow
.agents/skills/LICENSE                    # upstream MIT license for vendored skills
.agents/skills/<name>/**                  # four vendored obra/superpowers skill folders (SKILL.md, helpers, scripts)
.claude/agents                            # symlink to ../.agents/agents
.claude/commands                          # symlink to ../.agents/commands
.claude/skills                            # symlink to ../.agents/skills
.claude/settings.json                     # project Claude Code settings (agent teams and task tools)
skills-lock.json                          # skills CLI lock (vendored source commit and content hashes)
package.json, package-lock.json           # pinned Prettier and markdownlint tooling
.npmrc                                    # exact dependency saves (save-exact=true)
.nvmrc                                    # Node 26.15 version for local tools and CI
.prettierrc.json, .prettierignore         # Markdown formatter configuration
.markdownlint-cli2.jsonc                  # Markdown lint configuration
tools/__init__.py                         # root package marker for repository Python tooling
tools/markdown_policy/*.py                # Markdown policy package (CLI, syntax, frontmatter, diagrams, links, budgets)
tools/check_agent_assets/*.py             # agent asset validator package (CLI, settings, agents, skills, lock, symlinks, templates, gitignore)
tools/markdown_policy/tests/             # policy checker tests
tools/check_agent_assets/tests/          # agent asset checker tests
.github/labeler.yml                       # PR auto-labeling path rules
.github/workflows/assign-pr.yml           # PR auto-assignment workflow
.github/workflows/label-pr.yml            # PR auto-labeling workflow
.github/workflows/markdown.yml            # Markdown formatting CI workflow
SECURITY.md                               # trust model and reporting
LICENSE                                   # MIT license
.agents/runs/, .plans/, .superpowers/     # ignored local scratch
```

`.agents/runs/`, `.plans/`, `.superpowers/`, and `.playwright-mcp/` are local
scratch and must not be committed.

Keep this `## Repo Map` synchronized with the files: when you add, move, or
retire a reference, skill directory, agent/pipeline asset, or tracked document,
update the map in the same change.

## Rules

### Skill contract

- Directory name and frontmatter `name` match; lowercase letters, digits, and
  hyphens only.
- `description` starts with "Use when", is third person, names triggers only,
  and stays under 1024 characters.
- `SKILL.md` carries judgment and routing, not reference depth. Stay within
  7,000–9,500 characters. Every `golang-<package>` reference under `references/`
  stays within 3,500–9,000 characters. Character budgets are normalized
  Markdown content counts: table padding/separator expansion, prose wrapping
  whitespace, and blockquote markers are excluded; fenced code and frontmatter
  remain raw. `tools/markdown_policy` enforces the normalized budgets.
- Topic entries live at `guides/<topic>/<topic>.md`. An entry without siblings
  is a full topic guide (3,500–9,000 chars) with heading order `## Read this
  when` → `**Version:**` → `## Hard rules` → topic sections → required/optional
  `## Bad to good` → `## Checklist` or `## Verify` → `## Related references` →
  `## Sources`.
- An entry with sibling guides is a **hub** (1,500–3,500 chars) with heading
  order `## Read this when` → `**Version:**` → `## Hard rules` → `## Route this
  topic` → `## Related references` → `## Sources`; it has no `Bad to good` or
  `Checklist`, and its route table covers every sibling guide exactly once.
  Non-catalog **leaf guides** are 1,500–9,000 chars with the standard topic
  heading order/checklist contract.
- `golang` catalog guides (`guides/popular-libraries/*.md`) are compact tables
  (1,500–3,500 chars) with `Read this when`, `Version`, `Related references`,
  and `Sources`; they do not use the standard `Hard rules`/`Checklist` topic
  contract. `modern-go.md` and `popular-libraries.md` are hubs. Never add a
  second nested resource tree below a topic.
- Every guide ends with `## Related references` (1–2 essential relative paths
  with reasons) and `## Sources`; backticked relative paths and anchors resolve
  from the guide's own directory. `## Bad to good` with paired generic bad/good
  Go examples is required only for high-impact guides:
  `auth-and-sessions/sessions-and-csrf.md`, `concurrency/goroutines-and-channels.md`,
  `context/context.md`, `errors/errors.md`,
  `http-operations/client-and-transport.md`, `os-and-files/file-io-and-atomicity.md`,
  `safety/type-and-reflection.md`, `security/trust-boundaries.md`, and
  `streaming-and-realtime/sse.md`. Existing useful examples in
  `configuration/typed-config.md`, `data-json-io/data-json-io.md`,
  `http-services/requests-and-responses.md`,
  `observability/logging-and-correlation.md`, and `testing/table-and-helpers.md`
  may stay only while they teach a unique lesson; all other guides omit
  `Bad to good`. Never add it to satisfy a template or
  duplicate prose/another guide. Examples stay domain-neutral and
  compile-checkable. Each pair uses the same scenario/signature, names every
  app-owned symbol in a `// Partial:` header (or compiles in the fixture),
  fixes every defect named in Bad without introducing a new violation, and
  shows critical checks in code—not only in comments. Every `golang-echo`
  reference needs paired `## Bad to
  good` Go examples; every `golang-cobra` reference uses a `## Common mistakes`
  table, not `## Bad to good`. Both companion skills end with `## Related
  references` and `## Sources`.
- `SKILL.md` routes all 36 entries by convention: `topic.md` means
  `guides/<topic>/<topic>.md`. A task loads one primary guide; if it is a hub,
  add one routed sibling in the same directory (two files). Three files are
  allowed only for a cross-layer review or package selection
  (`ecosystem-packages.md` + `popular-libraries.md` + one catalog sibling).
- Framework skills stay flat and direct under `references/`. Relative links
  resolve; examples are short and compile-checkable; no `TODO` or placeholder
  content.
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
- Keep detailed package lists in `skills/golang/guides/popular-libraries/`; keep
  the hub in `popular-libraries.md` and policy/defaults in
  `ecosystem-packages.md`.
- Keep modernization depth in `skills/golang/guides/modern-go/`; keep the hub
  in `modern-go.md` and verify external-only claims against official Go docs
  before adding them.
- Lint guidance targets golangci-lint v2 only: committed `.golangci.yml` with
  `version: "2"`; `default: standard` plus explicit high-signal linters; pinned
  binary; targeted exclusions/`//nolint` with reasons; no global disable of core
  linters. Details live in `lint.md`.
- Keep third-party package guidance in a dedicated skill under
  `skills/golang-<package>/`: Echo in `skills/golang-echo`, Cobra in
  `skills/golang-cobra`, and future packages by the same pattern. Core
  `golang` content stays package-agnostic; see
  [docs/skill-architecture.md](docs/skill-architecture.md). Core guides must
  not teach third-party import paths, API signatures, config fields, generator
  flags, or package version tables; split the package-agnostic rule into core
  and link the package skill by name. Package skills keep
  references flat directly under their `references/` directory (no nested
  directory or index) and name every reference in `SKILL.md`. They require the
  `golang` skill installed alongside and reference it by skill name (never
  sibling paths or a local baseline copy); none carries `go-baseline.md`. SSE
  and WebSocket integration stay out of `golang-echo` (generic realtime HTTP
  belongs to
  `skills/golang/guides/streaming-and-realtime/streaming-and-realtime.md`).

### Docs and plans

- Documentation index: `docs/index.md`. Product overview: `README.md`.
  Contributor workflow: `CONTRIBUTING.md`. Agent/repository contract:
  `AGENTS.md`. Security: `SECURITY.md`. Agent-team playbook:
  `docs/agent-teams.md`. Skill-family ownership and layout:
  `docs/skill-architecture.md`. Markdown formatting standard and rollout:
  `docs/design/markdown-formatting.md`. Keep these files current and update
  `docs/index.md` when a document under `docs/` is added, moved, or retired.
- Local plans: `.plans/YYYY-MM-DD-NNN-<slug>.md`, git-ignored and never linked
  from tracked docs.
- Agent pipeline runs: `.agents/runs/YYYY-MM-DD-NNN-<slug>/`, git-ignored and
  never committed or linked from tracked docs.
- Replace stale content in place; do not leave a superseded copy behind.

### Agent teams

- Canonical agent assets live under `.agents/`: roles in `.agents/agents/`,
  commands in `.agents/commands/`, templates in `.agents/templates/`, vendored
  skills in `.agents/skills/`, and the stage/handoff contract in
  `.agents/README.md`. `.claude/agents`, `.claude/commands`, and
  `.claude/skills` are symlinks to the canonical directories;
  `.claude/settings.json` enables agent teams and task tools.
- Workflow, risk-tier presets, and guardrails live in
  [docs/agent-teams.md](docs/agent-teams.md); stage gates, artifact ownership,
  risk tiers, read scopes, lean artifact targets, prompt/command ceilings,
  frozen evidence/delta rules, and the verification matrix live in
  [.agents/README.md](.agents/README.md). Rules in this file remain
  authoritative; link to them instead of copying them into agents, commands, or
  templates.
- Risk tiers are Small/sequential, Light, Standard, and Heavy. Default to 2–3
  active teammates besides the lead (heavy exception ≤4), respect tier spawn
  caps (spawns include the design architect, optional researcher, split area
  agents, and stopped attempts), merge small same-layer tasks without sharing
  files, and keep verifier and reviewer independent and sequential unless an
  approved Heavy split adds area reports (`verify-NN-<area>.md`,
  `review-NN-<area>.md`) with one canonical synthesis verdict. Small/sequential
  is the only no-run path: ≤ ~2 files, no design decisions, and no
  skill/validator/policy/gate impact; serial or single-writer work alone does
  not qualify. Every fresh run-based tier includes `skill-architect`,
  `design.md`, and the user design gate.
- `/team-discuss <idea>` is design-only: it produces a user-approved
  `design.md` and stops without tracked edits or build authors. `/team <task>`
  always requires user clarification and explicit design approval before any
  build task, build author, tracked-file edit, commit, or push; the initial
  request is never approval. `/team` may reuse a named approved `/team-discuss`
  run in place only after verifying both files, matching scope, and no pending
  changes or unresolved questions.
- Only `team-lead` talks to the user and invokes `AskUserQuestion`; teammates
  route questions to `main` for consolidation. The lead writes `run.md`;
  `skill-architect` is the sole `design.md` writer and is kept or respawned
  through the gate when state changes are needed. Exact gate states, writer
  ownership, clarification format (context in the user's terms, 2–4 options
  and trade-offs, one recommendation, blocking impact), mismatch reset,
  mid-build re-gate, reuse rejection (stopped, missing, mismatched, or new
  scope; no auto-discovery), and shutdown rules live in
  [.agents/README.md](.agents/README.md#user-design-gate); `/team-discuss`
  usage and troubleshooting live in
  [docs/agent-teams.md](docs/agent-teams.md#discussing-a-new-feature-before-building).
- Writers and `repo-steward` never commit, push, merge, rewrite history, or run
  destructive/history-mutating Git; `verifier` runs read-only checks only. The
  lead follows the Git rules below: `git add`/`git commit` only when the user
  explicitly asks, and push, merge, or PR only when explicitly asked.
- Frozen evidence uses a stated base and exclusions: `evidence/changes-files.txt`
  records `git status --porcelain=v1`, `git diff --name-status <base>` (plus
  cached), and untracked files; `evidence/changes.diff` includes scoped changes
  plus frozen untracked content (`git diff --no-index /dev/null <path>`).
  Deletion/rename changes include content hunks in the frozen diff unless
  demonstrably covered by paired replacement code and tests; omitting content
  requires per-path verifier coverage evidence and an inspectable
  `evidence/removed/<path>` artifact. Never use mtime as unchanged-tree proof;
  PASS content hashes (mirrored to `evidence/content-hashes.txt`) enable delta
  re-verification only for non-normative prose/metadata, and behavioral changes
  rerun full checks.
- Before commit, push, merge, or PR for pipeline/gate changes, interactive
  smoke must pass or the user must explicitly accept unverified smoke recorded
  in `run.md`/`release.md`; otherwise the release is blocked. Headless smoke
  is recorded as `manual/unverified (pending)`, never a pass.
- Vendored upstream skills live in `.agents/skills/`, pinned by
  `skills-lock.json` and assigned through agent `skills:` frontmatter.
  [.agents/skills/README.md](.agents/skills/README.md) owns provenance, the MIT
  license attribution, repository overrides, and the update flow. Validate
  lock and assignment wiring with `npm run check:agents` and `npx skills list` /
  `npx skills check`.
- Do not modify or review third-party vendored skills under
  `.agents/skills/<name>/**` (content, scripts, upstream fidelity, overrides,
  or security) in pull requests or audits; they are upstream-maintained and
  already well used. Review PR-authored files and integration metadata (lock
  entries, symlinks, and `skills:` wiring) instead.
- `.agents/runs/` holds per-run handoffs and artifacts and is local scratch
  like `.plans/`. Use the pipeline for team runs and design-only
  `/team-discuss` runs; qualifying Small/sequential `/team` work skips the run,
  but the lead still confirms intended tracked edits with the user before
  editing.
- Only Claude Code is wired now. Adding another tool's agent directory is
  future work and requires its own format and symlink compatibility check.

## Skill Quality

A release-quality skill meets all seven gates:

| Gate | Requirement |
| --- | --- |
| Routing | `SKILL.md` has a route table; every reference is routed; the router loads one or two files |
| Version | An explicit version floor and an outdated-to-current table; below the floor is an upgrade recommendation |
| Contract | Frontmatter, reference headers, budgets, related references, bad/good code where required, and relative links are valid |
| Safety | Security rules, least privilege, no secrets, and untrusted input treated as data |
| Evidence | Claims cite a path, command, SHA, or version and its observed result |
| Lifecycle | Owner, status, stale-guidance replacement, and updated repository contracts |
| Portability | Skills resolve links alone; `golang-echo` and `golang-cobra` declare `golang` as their required companion skill and reference it by skill name |

## Verification

`.github/workflows/markdown.yml` runs the Markdown checks on pushes and pull
requests. Go contract and Go fixture checks remain manual.

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run check:md
git diff --check main
```

`npm run check:md` runs Prettier, markdownlint, the Python policy checker, and
the policy unit tests in one command so local and CI checks cannot drift.
Compare against the stated base (`main` or the branch base commit) and check
untracked files from `git ls-files --others --exclude-standard` for trailing
whitespace; `main...HEAD` covers only committed history.

When changing `.agents/**`, `.claude/**`, `docs/agent-teams.md`, or
`tools/check_agent_assets/**`, also run `npm run check:agents` (Prettier on
authored `.agents` Markdown and `docs/agent-teams.md`,
`tools/check_agent_assets`, and its unit tests under
`tools/check_agent_assets/tests/`, including prompt/command ceiling boundary
and static gate-preservation tests), `jq empty .claude/settings.json`, and
`jq empty skills-lock.json`. Run `npx skills list` and `npx skills check`
(read-only; never mutating `add`, `update`, or non-dry-run `install`) where the
change-class verification matrix requires them (`.agents/`/`.claude/`/
`docs/agent-teams.md` or vendored skill/lock changes). Also record the scope
manifest (`git status --porcelain=v1`, `git diff --name-status <base>`, cached
diff, `git ls-files --others --exclude-standard`) and `jq empty` for JSON
changes. Smoke-test `/team`, `/team-discuss`, the user design gate
(clarification, approval, changes-requested, stop, reuse, mid-build re-gate,
and mismatch reset), named-agent delegation, and teammate spawning in an
interactive Claude Code session; task tools and teammate spawning do not run
headless, so record smoke as `manual/unverified (pending)`, never a pass. For
pipeline/gate changes, interactive smoke must pass or the user must explicitly
accept unverified smoke recorded in `run.md`/`release.md` before commit, push,
merge, or PR; otherwise release is blocked. List role definitions with
`ls .claude/agents/` or by asking Claude to list subagents; the `/agents`
wizard was removed. Change classes and frozen evidence rules live in
[.agents/README.md](.agents/README.md#verification-matrix) and
[.agents/README.md](.agents/README.md#frozen-evidence-and-delta-re-verification).

PR labels are applied by `.github/workflows/label-pr.yml` using path rules in
`.github/labeler.yml`, and PR authors are assigned by
`.github/workflows/assign-pr.yml`. Verify workflow changes by opening or
updating a same-repository PR and checking
`gh pr view --json labels,assignees`; fork and Dependabot PRs are skipped by
the `pull_request` guards and labeled and assigned manually.

Verify Go skill changes manually and with the Go 1.27 fixture:

- Skill structure, `SKILL.md` frontmatter triggers, hub/leaf guide contracts,
  heading order, character budgets, `## Related references` (1–2 relative
  links), and routing coverage for all three skills.
- `guides/` coverage: `SKILL.md` routes all 36 entries; each of the 20 hubs'
  `## Route this topic` tables covers every sibling guide (78 leaves total)
  exactly once; every sibling is reachable; leaf links/anchors resolve from
  their own directory.
- `## Bad to good` exists only on required/allowed high-impact `golang` guides
  and all `golang-echo` refs; Cobra uses `## Common mistakes`; it is absent from
  hubs, catalog guides, `modern-go` leaves, and all other guides.
- Modernization/catalog coverage: `guides/modern-go/modern-go.md` routes all
  five sibling guides and `guides/popular-libraries/popular-libraries.md` routes
  all six catalog siblings; each leaf is reachable and relative references
  resolve.
- Relative links and anchors resolve; each skill installs and links alone.
- No v4 Echo APIs outside the marked table in `SKILL.md`; no SSE/WebSocket
  content in `golang-echo`.
- Lint guidance stays on golangci-lint v2 config (`version: "2"`). Markdown
  formatting runs the tracked Prettier/markdownlint/Python checks in
  `.github/workflows/markdown.yml`.
- Framework contracts: every `golang-echo` and `golang-cobra` reference is
  routed from its `SKILL.md`, has 1–2 `## Related references` and `## Sources`;
  Echo keeps paired `## Bad to good`, Cobra uses `## Common mistakes`.
- Go examples compile under Go 1.27.x and are gofmt/lint-clean under the starter
  config. Run the core fixture (`gofmt -l .`, `go vet ./...`,
  `go test -count=1 -race ./...`, `golangci-lint run ./...`), the Echo/Cobra
  fixtures (`go test -mod=readonly ./...`), and `git diff --check main`.
- Agent team assets: `npm run check:agents` passes — `.claude/agents`,
  `.claude/commands`, and `.claude/skills` symlinks resolve; both required
  commands (`team.md`, `team-discuss.md`) have valid frontmatter and a
  non-empty body, adopt `.agents/agents/team-lead.md`, and set
  `disable-model-invocation: true`; each `.agents/agents/*.md` `name` matches
  its filename, frontmatter uses supported tool names and installed `skills:`
  entries, every specialist (every role except `team-lead`) lists
  `SendMessage` and the shared Task tools (`TaskCreate`, `TaskGet`, `TaskList`,
  `TaskUpdate`), report-only roles (`skill-architect`, `source-researcher`,
  `verifier`, `reviewer`) omit `Edit` and `NotebookEdit`, no agent lists
  `Bash` with `Grep`/`Glob`, and every `Agent(...)` handle names a defined
  agent; agent prompts and commands stay within raw-character ceilings
  (`agent-prompt-size` per-role plus default; `command-size` per required
  command plus default) with N/N+1 boundary tests; `.agents/templates/*.md`
  cover the required sections and tracked static gate-preservation tests assert
  unchanged state/approval values, gate-edge markers (approval-before-build,
  design-only `/team-discuss`, mid-build re-gate, reuse invalidation,
  clarification format, lead-only `AskUserQuestion`/route-to-main, architect
  keep/respawn and sole `design.md` writer, ownership), and unchanged
  `TEMPLATE_SECTIONS`; vendored `.agents/skills/<name>/**` files, `LICENSE`,
  `README.md`, and `skills-lock.json` validate, including the lock schema,
  shared commit, computed hashes, and matching pinned commit in
  `.agents/skills/README.md` and `docs/agent-teams.md`; `.claude/settings.json`
  contains exactly the required `env` keys/values; required scratch entries
  (`.agents/runs/`, `.plans/`, `.superpowers/`, `.playwright-mcp/`) stay
  ignored without unignore negations.
- Agent pipeline verification: verify the frozen manifest (stated base,
  exclusions, tracked/cached/untracked), scoped diff including frozen untracked
  content, deletion/rename hunks or coverage evidence plus
  `evidence/removed/<path>`, PASS content hashes, `jq`/`check:md`/`check:agents`
  per change class, smoke pass or explicit user waiver, and Repo Map/Definition
  of Done; rules live in
  [.agents/README.md](.agents/README.md#frozen-evidence-and-delta-re-verification)
  and [.agents/README.md](.agents/README.md#verification-matrix).

A verification claim names the command and its observed result. If no command
exists, say the check was manual.

## Git

- Branch from `main`; do not use a worktree unless asked.
- Use conventional commit subjects: `feat(golang): ...`, `fix(golang): ...`,
  `docs: ...`, `refactor(golang): ...`.
- Keep commits focused. Do not commit `.agents/runs/`, `.plans/`,
  `.playwright-mcp/`, or `.superpowers/`.
- Never push, merge to `main`, or open a pull request unless explicitly asked.
- Never rewrite published history.

## Definition of Done

- [ ] Routes and guides are consistent and on-demand.
- [ ] Frontmatter, heading order, hub/leaf contracts, budgets, links, and
      anchors are valid.
- [ ] `Bad to good` appears only where required or allowed; Cobra uses
      `Common mistakes`; guides hubs/leaves and framework contracts pass.
- [ ] Go examples compile where applicable.
- [ ] `README.md` and contributor contracts reflect the change.
- [ ] `## Repo Map` is synchronized with added, moved, or retired files.
- [ ] Verification commands and observed results are recorded.
- [ ] The working tree is clean apart from ignored scratch.
