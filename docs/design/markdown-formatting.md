# Markdown formatting standard

- **Owner:** repo maintainer
- **Reviewers:** repository maintainers
- **Status:** implemented
- **Approved:** 2026-12-25
- **Last verified:** 2026-12-29

## Summary

Adopt one Markdown standard for `skills/**/*.md`, `docs/**/*.md`, and `examples/**/*.md` using a hybrid toolchain:
Prettier formats Markdown, markdownlint validates standard structure, and a small Python policy checker enforces
repository-specific rules. Normalize the scoped files in phases. Use Mermaid for conceptual diagrams; keep `text` fences
only for directory trees, templates, and literal command output.

## Problem

The repository enforces skill structure, routing, links, anchors, and budgets, but has no documented Markdown formatting
standard or automated formatting check. A baseline scan of the 136 files then present found 88 raw lines over 100
characters across 38 files, one double blank-line block, and three `text` fences: two directory trees and one conceptual
ASCII flow diagram in `skills/golang-echo/references/architecture.md`. The existing Mermaid diagram in
`skills/golang/guides/architecture/architecture.md` shows the intended style, but nothing prevents drift.

## Approaches

Chosen: **a hybrid toolchain** — Prettier for general Markdown formatting, markdownlint for standard structural rules,
and a Python policy checker for repository-specific rules (Mermaid-over-ASCII, `SKILL.md` frontmatter shape,
links/anchors, and normalized budgets).

Rejected:

- **Prettier + markdownlint only:** accurate on standard Markdown syntax, but cannot reliably own repository rules such
  as Mermaid-over-ASCII or exact skill-document contracts.
- **Python-only checker:** dependency-free and customizable, but a custom parser is less accurate on nested lists,
  tables, fences, links, and other Markdown syntax than mature AST-based tools.
- **Manual cleanup only:** improves the current files but does not prevent drift.
- **Mermaid CLI validation:** useful for diagram syntax, but intentionally not added; Mermaid syntax and rendering
  remain a manual review step.

## Decision

- This design record defines the repository Markdown standard and rollout. It is the single source of truth for
  formatting rules.
- **Prettier** owns formatting: whitespace, wrapping, headings, lists, tables, emphasis, links, and fences. Config sets
  `proseWrap: always`, `printWidth: 120`, and `embeddedLanguageFormatting: "off"` so frontmatter and embedded code
  examples are preserved.
- **markdownlint** owns standard lint rules: heading levels, single H1, list indentation, fence languages, table shape,
  blank lines, trailing whitespace, and trailing-newline mechanics. Config explicitly sets `MD003` to `atx`, `MD004` to
  `dash`, `MD010` `code_blocks: false`, `MD029` to `one_or_ordered`, and disables `MD013` because Prettier owns
  wrapping. Existing MD038 cases are rewritten rather than globally disabled.
- `tools/markdown_policy` owns repository policy only: heuristic Mermaid-over-ASCII checks on `text` fences (box-drawing
  characters, arrows, and ASCII boxes) with an explicit `<!-- markdown-policy: allow-text -->` annotation for
  intentional templates/literal output, `SKILL.md` frontmatter shape (plain, quoted, and block-scalar YAML subsets),
  relative link/image and duplicate-heading anchor validation, and normalized character budgets for `SKILL.md`, `golang`
  guides, and all `golang-<package>` references. It is Python 3 standard library only, unit-tested with temporary
  fixtures, exits 1 on findings, and exits 2 on missing or empty inputs.
- Because Prettier pads and aligns tables, character budgets are measured on normalized Markdown content: table cell
  padding and separator expansion, prose wrapping whitespace outside fences, and blockquote markers are collapsed or
  excluded, while fenced code/frontmatter retain raw content. The normalized count is implemented and tested in
  `tools/markdown_policy`; the definition lives in
  [skill-authoring.md](../../.agents/skills/golang-skills-maintainer/references/skill-authoring.md).
- `package.json` and `package-lock.json` own the exact installed tool versions; `.npmrc` sets `save-exact=true` so
  future dependency installs stay exact. `.nvmrc` pins the Node toolchain version for local tooling and the workflow
  reads it through `node-version-file`; package.json preserves the documented minimum Node version. `.gitignore` adds
  `node_modules/` and `__pycache__/`. `.github/workflows/markdown.yml` runs the Markdown checks on pushes and pull
  requests, pins actions to verified commit SHAs, and uses a base-aware whitespace check.
- **Agent assets:** authored `.agents` Markdown (agent definitions, commands, templates, the pipeline README,
  `.agents/skills/README.md`, and the local project skills under `.agents/skills/`) is Prettier-formatted and validated
  by `tools/check_agent_assets` through `npm run check:agents` (with `format:agents` as the write command), which CI
  runs alongside `check:md`. Vendored upstream skill folders under `.agents/skills/` keep their upstream formatting and
  are excluded by pattern (`.agents/skills/*/**`, with negations for `.agents/skills/README.md` and the local project
  skills) in `.prettierignore`; `.agents/skills/README.md` and the local project skills remain authored and checked by
  `npm run check:agents`, which also validates their allowlist entries, frontmatter, required references, and
  `AGENTS.md`/project-skill size ceilings, and `.agents-runs/` scratch is also ignored by `.prettierignore`. Agent
  assets stay outside markdownlint and `tools/markdown_policy` because agent/command definitions carry YAML frontmatter
  for tool roles and template placeholders are intentional; `.agents/README.md` owns their conventions.
- Formatting is enforced by checks and deterministic formatting, not by rewriting prose semantics. Any
  generated/formatting diff is reviewed for content intent.

## Standard

### Scope

Apply these rules to every Markdown file under `skills/**/*.md`, `docs/**/*.md`, and `examples/**/*.md`. Root docs
(`README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md`) are outside this rollout but may adopt the rules later.
Prompt-body files directly under `examples/` (all except `examples/README.md`) intentionally begin with prompt prose and
are exempt from MD041 via `.markdownlint-cli2.jsonc`; they still follow formatting, list, link, and fence rules.
Authored agent Markdown under `.agents/`, including the local project skills under `.agents/skills/`, is outside this
document-Markdown standard except for Prettier formatting, which `npm run check:agents` checks; vendored skill folders
under `.agents/skills/` keep upstream formatting and are excluded by pattern in `.prettierignore`, which also excludes
`.agents-runs/` scratch. `.agents/README.md` owns agent conventions.

Existing skill contracts for headings, route tables, character budgets, and required sections take precedence.
Formatting must not change a rule's meaning.

### Files and frontmatter

- Use UTF-8, one final newline, no trailing whitespace, and no tabs outside fenced code.
- Separate blocks with one blank line; do not leave double blank lines.
- Within this scope, YAML frontmatter appears only on `SKILL.md` files (`name` and `description`). References, guides,
  and design docs do not carry frontmatter.
- Frontmatter is checked structurally (plain, quoted, or folded/literal block-scalar scalars; keys `name` then
  `description`), not as arbitrary prose.

### Headings

- Use ATX headings (`#`, `##`, `###`), never setext headings or bold text as a heading.
- Each file has one H1 (except the prompt-body files exempted in [Scope](#scope)) and does not skip heading levels.
- Preserve existing heading capitalization; do not rename headings solely for case. No trailing punctuation, and a blank
  line before and after every heading.
- Preserve contract headings such as `## Read this when`, `**Version:**`, `## Hard rules`, `## Checklist`,
  `## Related references`, and `## Sources`.

### Prose wrapping

- Prettier owns wrapping with `proseWrap: always` at `printWidth: 120`; never split an inline code span or a link
  manually.
- Lines may exceed 120 only where Prettier cannot break an atomic token, such as a link destination or inline code.
  Tables, fenced code, and frontmatter are exempt.
- Do not hard-wrap short headings, table rows, or frontmatter scalars.

### Lists

- Use `-` for unordered lists and `1.` for ordered lists.
- Prettier owns continuation indentation and aligns ordered items under their marker; do not hand-align list
  continuations.
- Put one blank line before and after a list when it follows or precedes a paragraph, heading, table, or fence.
- Use `- [ ]` for open checklist items and `- [x]` for completed items.
- Keep list items structurally parallel; do not mix checkbox, bold-label, and prose styles without a reason.

### Tables

- Every table has one header row and one separator row.
- Use leading and trailing pipes and a consistent column count on every row. Prettier owns cell padding and alignment;
  markdownlint validates table shape.
- Do not put blank lines inside a table. Keep one row per line even when a cell is long.
- Table prose is exempt from the 120-column wrapping rule.

### Code fences

- Every opening fence has a language tag and a matching closing fence.
- Put one blank line before and after a fence.
- Use the actual language: `go`, `bash`, `json`, `yaml`, `text`, `mermaid`, `dockerfile`, or the language being
  illustrated.
- Use `text` only for directory trees, templates, and literal command output. Do not use `text` for architecture, flow,
  state, or sequence diagrams.

### Diagrams

- **Use Mermaid over ASCII/box-art diagrams.** Use Mermaid when a diagram is needed for a flow, architecture, state, or
  sequence. Do not draw those diagrams with ASCII art, box drawing, or arrows.
- Give every diagram a short caption or a preceding sentence that explains what it shows. Use one diagram per flow, not
  decoration.
- Keep directory trees, templates, and literal command output in `text` fences. The existing layout trees in
  `golang-echo/references/architecture.md` and `docs/skill-architecture.md` remain `text`; the request/dependency flow
  in `golang-echo` becomes Mermaid.
- An intentional `text` fence whose literal output needs diagram-like characters carries
  `<!-- markdown-policy: allow-text -->` on the line before the fence; directory trees without diagram glyphs need no
  annotation.
- Mermaid syntax and rendering are reviewed manually; the Python policy checker flags diagram-like `text` fences
  (box-drawing characters, arrows, and ASCII boxes) and does not parse or render Mermaid or validate fence structure.

### Links and HTML

- Use descriptive inline links and relative paths for repository documents.
- Preserve existing anchors and link targets; `tools/markdown_policy` validates relative links, images, and heading
  anchors (including duplicate-heading `-1` suffixes) across scoped files.
- Avoid inline HTML outside code examples.

## Tooling contract

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run format:md
npm run check:md
git diff --check main...HEAD
```

- `npm run check:md` runs Prettier, markdownlint, `python3 -m tools.markdown_policy check skills docs examples`, and the
  policy unit tests in one command; local and CI checks use this same entry point.
- Scope formatting/lint commands to `skills/**/*.md`, `docs/**/*.md`, and `examples/**/*.md`; root docs remain outside
  automated formatting. `.prettierignore` root-anchors the root docs and excludes `node_modules/`, local scratch
  directories (`.plans/`, `.superpowers/`, `.playwright-mcp/`, `.agents-runs/`), and vendored skill folders via
  `.agents/skills/*/**` with negations for `.agents/skills/README.md` and the local project skills under
  `.agents/skills/`, which remain authored and Prettier-checked by `npm run check:agents`.
- `.prettierrc.json` sets `proseWrap: always`, `printWidth: 120`, `embeddedLanguageFormatting: "off"`, LF endings, and
  two-space indentation.
- `.markdownlint-cli2.jsonc` references the version-matched official schema for editor validation and autocomplete;
  editors that block remote schema downloads must trust `https://raw.githubusercontent.com` via
  `json.schemaDownload.trustedDomains`. It enables all rules explicitly (`default: true`) and sets `MD003: atx`,
  `MD004: dash`, `MD010.code_blocks: false`, `MD013: false`, `MD029: one_or_ordered`, `MD040.language_only: true`,
  `MD046: fenced`, `MD048: backtick`, and `MD055: leading_and_trailing`. It disables `MD041` for prompt-body files under
  `examples/` (everything except `examples/README.md`) because those files contain only copy-paste prompt text. It sets
  `noInlineConfig: true` (fix issues rather than disabling rules inline; existing MD038 cases are rewritten) and
  `gitignore: ".gitignore"` for safe broad runs. Table alignment stays with Prettier, so `MD060` uses its default `any`.
- `tools/markdown_policy` owns heuristic Mermaid-over-ASCII checks with an explicit
  `<!-- markdown-policy: allow-text -->` annotation for intentional templates/literal output; `SKILL.md` frontmatter
  shape; relative link/image and heading-anchor resolution; and normalized character budgets for `SKILL.md`, `golang`
  guides, and all `golang-<package>` references. It exits 1 with `path:line` diagnostics on findings, exits 2 on
  missing/empty inputs, derives the repository root from its own location, and is unit-tested with temporary fixtures.
  No `fix` command is required.
- Normalized budget counting collapses table padding/separator expansion, prose wrapping whitespace outside fences, and
  blockquote markers, while retaining fenced code and frontmatter raw content. The exact normalization is documented in
  [skill-authoring.md](../../.agents/skills/golang-skills-maintainer/references/skill-authoring.md) and tested in the
  policy checker.
- No Mermaid CLI is added; `.github/workflows/markdown.yml` runs `npm run check:md` and a base-aware `git diff --check`
  against the PR base or push `before` SHA. `npm ci --ignore-scripts` and Python runs must not leave `node_modules/` or
  `__pycache__/` untracked; `.gitignore` is updated in Phase 1.

## Phases

0. **Design record:** revise this document for the hybrid toolchain and review findings.
1. **Tooling and tests:** add `package.json`/lockfile, Prettier and markdownlint configs, `.gitignore` entries,
   `tools/markdown_policy/`, and its unit tests under `tools/markdown_policy/tests/`. Do not run a mass format yet;
   verify tooling on fixtures and a small slice.
2. **Docs and Cobra:** format and lint `docs/` and `skills/golang-cobra/`.
3. **Echo:** format and lint `skills/golang-echo/`; replace the ASCII request/dependency flow with Mermaid and keep the
   directory layout as `text`.
4. **Core, part one:** format and lint `skills/golang/SKILL.md` and these guide directories: `style-and-design`,
   `naming-conventions`, `language-and-idioms`, `interfaces`, `design-patterns`, `architecture`, `api-design`,
   `dependency-injection`, `errors`, `context`, `safety`, `security`, `auth-and-sessions`, and `review-checklist`.
5. **Core, part two:** format and lint the remaining 22 guide directories: `concurrency`, `time`, `caching`,
   `background-jobs`, `database`, `data-json-io`, `configuration`, `networking`, `http-services`, `http-operations`,
   `streaming-and-realtime`, `observability`, `testing`, `benchmarking`, `performance`, `troubleshooting`,
   `modules-and-tooling`, `lint`, `ecosystem-packages`, `popular-libraries`, `modern-go`, and `os-and-files`.
6. **Enforcement:** document the exact commands in `AGENTS.md` and `CONTRIBUTING.md`, keep the normalized budget
   definition in `skill-authoring.md` (enforced by `tools/markdown_policy`), update the Repo Map for any new top-level
   assets, resolve remaining findings, mark this design implemented, assert every scoped file was covered by a phase,
   and run the full checks.
7. **Prompt examples (post-rollout):** add `examples/**/*.md` to the scoped checks; exempt prompt-body files (all
   `examples/*.md` except `examples/README.md`) from `MD041` and run the full checks.

## Non-goals

- Changing skill behavior, routing, content claims, or examples.
- Formatting root docs (`README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md`); root-doc edits are limited to
  contract/tooling statements and five incidental blank-line fence fixes for lint hygiene in `AGENTS.md` and
  `CONTRIBUTING.md`. Automated formatting does not cover root docs.
- Adding Mermaid CLI validation.
- Converting directory trees, templates, or literal output to diagrams.

## Verification

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run check:md
git diff --check main...HEAD
```

- `.github/workflows/markdown.yml` runs `npm run check:md` and the same base-aware whitespace check on pushes and pull
  requests.
- Confirm all scoped files are covered by a phase (Phase 7 covers `examples/` post-rollout) and no root doc was
  reformatted beyond the documented incidental fence fixes.
- Manually review every changed Mermaid diagram and any diff where formatting could alter examples or contract wording.
- Run the documented Go fixture commands only if a change touches executable examples; otherwise record that the change
  is documentation-only.
