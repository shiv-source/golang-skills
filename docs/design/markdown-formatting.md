# Markdown formatting standard

- **Owner:** repo maintainer
- **Reviewers:** repository maintainers
- **Approved:** pending
- **Last verified:** 2026-12-25

## Summary

Adopt one Markdown standard for `skills/**/*.md` and `docs/**/*.md` using a
hybrid toolchain: Prettier formats Markdown, markdownlint validates standard
structure, and a small Python policy checker enforces repository-specific
rules. Normalize the scoped files in phases. Use Mermaid for conceptual
diagrams; keep `text` fences only for directory trees, templates, and literal
command output.

## Problem

The repository enforces skill structure, routing, links, anchors, and budgets,
but has no documented Markdown formatting standard or automated formatting
check. The audit of the existing files found 88 prose lines over 100 characters
across 38 files, one double blank-line block, inconsistent use of `text`
fences, and one conceptual ASCII flow diagram in
`skills/golang-echo/references/architecture.md`. The existing Mermaid diagram
in `skills/golang/guides/architecture/architecture.md` shows the intended
style, but nothing prevents drift.

## Approaches

Chosen: **a hybrid toolchain** — Prettier for general Markdown formatting,
markdownlint for standard structural rules, and a Python policy checker for
repository-specific rules (Mermaid-over-ASCII, `SKILL.md` contract headings and
frontmatter shape).

Rejected:

- **Prettier + markdownlint only:** accurate on standard Markdown syntax, but
  cannot reliably own repository rules such as Mermaid-over-ASCII or exact
  skill-document contracts.
- **Python-only checker:** dependency-free and customizable, but a custom
  parser is less accurate on nested lists, tables, fences, links, and other
  Markdown syntax than mature AST-based tools.
- **Manual cleanup only:** improves the current files but does not prevent
  drift.
- **Mermaid CLI validation:** useful for diagram syntax, but intentionally not
  added; Mermaid syntax and rendering remain a manual review step.

## Decision

- This design record defines the repository Markdown standard and rollout. It
  is the single source of truth for formatting rules.
- **Prettier** owns formatting: whitespace, wrapping, headings, lists, tables,
  emphasis, links, and fences.
- **markdownlint** owns standard lint rules: heading levels, single H1, list
  indentation, fence languages, table shape, blank lines, trailing whitespace,
  and trailing-newline mechanics. Its line-length rule (MD013) is disabled:
  Prettier wraps prose, while repository-specific width exceptions live in the
  Python policy checker.
- `scripts/markdown_policy.py` owns repository policy: Mermaid-over-ASCII
  checks, required `skill` headings and frontmatter shape, prose width with
  exemptions for tables, fenced code, frontmatter, and long URL/link bullets,
  and other rules that are not meaningful to generic Markdown tools. Its checks
  are unit-tested with temporary fixtures.
- `package.json` and `package-lock.json` pin Prettier and markdownlint-cli2.
  There is no CI workflow; verification remains an explicit manual command
  documented in `AGENTS.md` and `CONTRIBUTING.md`.
- Formatting is enforced by checks and deterministic formatting, not by
  rewriting prose semantics. Any generated/formatting diff is reviewed for
  content intent.

## Standard

### Scope

Apply these rules to every Markdown file under `skills/**/*.md` and
`docs/**/*.md`. Root docs (`README.md`, `AGENTS.md`, `CONTRIBUTING.md`,
`SECURITY.md`) are outside this rollout but may adopt the rules later.

Existing skill contracts for headings, route tables, character budgets, and
required sections take precedence. Formatting must not change a rule's meaning.

### Files and frontmatter

- Use UTF-8, one final newline, no trailing whitespace, and no tabs outside
  fenced code.
- Separate blocks with one blank line; do not leave double blank lines.
- YAML frontmatter appears only on `SKILL.md` files (`name` and `description`).
  References, guides, and design docs do not carry frontmatter.
- Frontmatter is checked structurally, not as arbitrary prose.

### Headings

- Use ATX headings (`#`, `##`, `###`), never setext headings or bold text as a
  heading.
- Each file has one H1 and does not skip heading levels.
- Use sentence case, no trailing punctuation, and a blank line before and after
  every heading.
- Preserve contract headings such as `## Read this when`, `**Version:**`,
  `## Hard rules`, `## Checklist`, `## Related references`, and `## Sources`.

### Prose wrapping

- Wrap breakable prose and list text at 80 columns. Break at word boundaries
  and never split an inline code span or a link.
- Tables, fenced code, frontmatter, and a single long URL/link bullet may
  exceed 80 columns. Do not split a URL to satisfy width.
- Prettier applies `proseWrap: always` at `printWidth: 80`; markdownlint's
  line-length rule is disabled because repository width exemptions belong to
  the Python policy checker.
- Keep one sentence or idea per line when practical; do not hard-wrap short
  headings, table rows, or frontmatter scalars.

### Lists

- Use `-` for unordered lists and `1.` for ordered lists.
- Indent continuation text by two spaces under the marker.
- Put one blank line before and after a list when it follows or precedes a
  paragraph, heading, table, or fence.
- Use `- [ ]` for open checklist items and `- [x]` for completed items.
- Keep list items structurally parallel; do not mix checkbox, bold-label, and
  prose styles without a reason.

### Tables

- Every table has one header row and one separator row.
- Use leading and trailing pipes and a consistent column count on every row.
  Prettier owns cell padding and alignment; markdownlint validates table shape.
- Do not put blank lines inside a table. Keep one row per line even when a cell
  is long.
- Table prose is exempt from the 80-column wrapping rule.

### Code fences

- Every opening fence has a language tag and a matching closing fence.
- Put one blank line before and after a fence.
- Use the actual language: `go`, `bash`, `json`, `yaml`, `text`, `mermaid`,
  `dockerfile`, or the language being illustrated.
- Use `text` only for directory trees, templates, and literal command output.
  Do not use `text` for architecture, flow, state, or sequence diagrams.

### Diagrams

- **Use Mermaid over ASCII/box-art diagrams.** Use Mermaid when a diagram is
  needed for a flow, architecture, state, or sequence. Do not draw those
  diagrams with ASCII art, box drawing, or arrows.
- Give every diagram a short caption or a preceding sentence that explains what
  it shows. Use one diagram per flow, not decoration.
- Keep directory trees, templates, and literal command output in `text`
  fences. The existing layout trees in `golang-echo/references/architecture.md`
  and `docs/skill-architecture.md` remain `text`; the request/dependency flow in
  `golang-echo` becomes Mermaid.
- Mermaid syntax and rendering are reviewed manually; the Python policy checker
  validates fence structure and flags ASCII/box-art diagrams.

### Links and HTML

- Use descriptive inline links and relative paths for repository documents.
- Preserve existing anchors and link targets; repository checks own link and
  anchor validation.
- Avoid inline HTML outside code examples.

## Tooling contract

```bash
npm ci
npx prettier --write "skills/**/*.md" "docs/**/*.md"
npx markdownlint-cli2 "skills/**/*.md" "docs/**/*.md"
python3 scripts/markdown_policy.py check [path ...]
python3 -m unittest discover -s scripts -p 'test_markdown_policy.py'
```

- Scope formatting/lint commands to `skills/**/*.md` and `docs/**/*.md`; root
  docs remain untouched.
- Prettier config lives in `.prettierrc.json`/`.prettierignore`; markdownlint
  config lives in `.markdownlint-cli2.jsonc` and disables MD013 in favor of the
  policy checker's width rule.
- The Python policy checker never duplicates generic Prettier/markdownlint
  rules. It checks Mermaid-over-ASCII, required skill headings/frontmatter,
  prose width with the documented exemptions, and other repository-only
  Markdown rules.
- `scripts/markdown_policy.py check` exits non-zero with `path:line` diagnostics
  and is testable with temporary fixtures. No `fix` command is required.
- No Mermaid CLI and no CI workflow are added.

## Phases

0. **Design record:** update this document to the hybrid toolchain.
1. **Tooling and tests:** add `package.json`/lockfile, Prettier and
   markdownlint configs, `scripts/markdown_policy.py`, and its unit tests. Do
   not run a mass format yet; verify tooling on fixtures and a small slice.
2. **Docs and Cobra:** format and lint `docs/` and `skills/golang-cobra/`.
3. **Echo:** format and lint `skills/golang-echo/`; replace the ASCII
   request/dependency flow with Mermaid and keep the directory layout as
   `text`.
4. **Core, part one:** format and lint `skills/golang/SKILL.md` and the
   language, design, architecture, API, DI, errors, context, safety, security,
   auth/sessions, and review-checklist guides.
5. **Core, part two:** format and lint the concurrency, time, caching,
   background-jobs, database, data/JSON, configuration, networking, HTTP,
   streaming, observability, testing, benchmarking, performance,
   troubleshooting, modules/tooling, lint, ecosystem, catalogs, and
   modernization guides.
6. **Enforcement:** document the commands in `AGENTS.md` and `CONTRIBUTING.md`,
   resolve remaining findings, mark this design implemented, and run the full
   checks.

## Non-goals

- Changing skill behavior, routing, content claims, budgets, or examples.
- Formatting root docs (`README.md`, `AGENTS.md`, `CONTRIBUTING.md`,
  `SECURITY.md`).
- Adding Mermaid CLI validation or CI.
- Auto-wrapping prose by custom scripting or converting directory trees/literal
  output to diagrams.

## Verification

- `npm ci`
- `npx prettier --check "skills/**/*.md" "docs/**/*.md"`
- `npx markdownlint-cli2 "skills/**/*.md" "docs/**/*.md"`
- `python3 scripts/markdown_policy.py check skills docs`
- `python3 -m unittest discover -s scripts -p 'test_markdown_policy.py'`
- Existing repository checks, link/anchor resolution, and `git diff --check`
- Manual review of changed Mermaid diagrams and content-neutral diffs
