# Markdown formatting standard

- **Owner:** repo maintainer
- **Reviewers:** repository maintainers
- **Approved:** pending
- **Last verified:** 2026-12-25

## Summary

Adopt one Markdown standard for `skills/**/*.md` and `docs/**/*.md`, and enforce
it with a dependency-free Python tool under `scripts/`. Normalize the scoped
files in phases. Use Mermaid for conceptual diagrams; keep `text` fences only
for directory trees, templates, and literal command output.

## Problem

The repository enforces skill structure, routing, links, anchors, and budgets,
but has no documented Markdown formatting standard. The audit of 136 Markdown
files found 88 prose lines over 100 characters across 38 files, one double
blank-line block, inconsistent use of `text` fences, and one conceptual ASCII
flow diagram in `skills/golang-echo/references/architecture.md`. The existing
Mermaid diagram in `skills/golang/guides/architecture/architecture.md` shows
the intended style, but nothing prevents drift.

## Approaches

Chosen: **a repository Markdown standard plus a Python checker/formatter with
unit tests, invoked manually and from the repository verification workflow.**

Rejected:

- **Prettier + markdownlint:** adds Node dependencies and configs, can churn
  tables and frontmatter, and conflicts with the repository's dependency-free
  posture.
- **Manual cleanup only:** improves the current files but does not prevent
  drift.

## Decision

- This design record defines the repository Markdown standard and rollout. It
  is the single source of truth for formatting rules.
- `scripts/markdown_style.py` is a standard-library Python module and CLI with
  separate pure check/fix functions. It accepts explicit paths so each phase
  can verify only its slice; its default scope is `skills/` and `docs/`.
- `scripts/test_markdown_style.py` tests rules with temporary Markdown
  fixtures, including exemptions and `fix` idempotence.
- Introducing this tracked tool updates the earlier repository statement that
  there is no tracked gate script. There is still no CI workflow; verification
  remains a manual command documented in `AGENTS.md` and `CONTRIBUTING.md`.
- Formatting is enforced by checks, not automatic prose rewriting: `fix`
  handles only whitespace and blank-line mechanics.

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
- The checker validates frontmatter structure only, not prose semantics.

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
- Keep one sentence or idea per line when practical; do not hard-wrap short
  headings, table rows, or frontmatter scalars.
- The checker fails breakable prose over 80 columns. It does not auto-wrap
  prose; wrapping is a reviewed edit.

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
- Use leading and trailing pipes, single spaces around cell content, and a
  consistent column count on every row.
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
- Mermaid syntax and rendering are reviewed manually; the checker validates
  fence structure and flags ASCII/box-art diagrams.

### Links and HTML

- Use descriptive inline links and relative paths for repository documents.
- Preserve existing anchors and link targets; repository checks own link and
  anchor validation.
- Avoid inline HTML outside code examples.

## Tooling contract

```bash
python3 scripts/markdown_style.py check [path ...]
python3 scripts/markdown_style.py fix [path ...]
python3 -m unittest discover -s scripts -p 'test_markdown_style.py'
```

- `check` reports `path:line: rule: message` diagnostics and exits non-zero on
  violations. It checks file mechanics, headings, frontmatter shape, fences
  (pairing, language, ASCII diagrams), tables, blank-line spacing, and prose
  width; existing repository checks retain link and anchor ownership.
- `fix` is idempotent and only fixes final newline, trailing whitespace outside
  fences, excess blank lines, and blank-line spacing around headings and
  fences. It never reflows prose, repairs tables, changes frontmatter, or
  converts diagrams.
- No PyYAML, Node, or network dependency. Rules are pure functions over text so
  they are testable without touching the working tree.

## Phases

1. **Tooling and tests:** add `scripts/markdown_style.py` and
   `scripts/test_markdown_style.py`; do not wire the checker as a mandatory gate
   yet.
2. **Docs and Cobra:** normalize `docs/` (including this record) and
   `skills/golang-cobra/`.
3. **Echo:** normalize `skills/golang-echo/`; replace the ASCII request/
   dependency flow with Mermaid and keep the directory layout as `text`.
4. **Core, part one:** normalize `skills/golang/SKILL.md` and the language,
   design, architecture, API, DI, errors, context, safety, security,
   auth/sessions, and review-checklist guides.
5. **Core, part two:** normalize the concurrency, time, caching,
   background-jobs, database, data/JSON, configuration, networking, HTTP,
   streaming, observability, testing, benchmarking, performance,
   troubleshooting, modules/tooling, lint, ecosystem, catalogs, and
   modernization guides.
6. **Enforcement:** wire `markdown_style.py check` into the documented
   verification workflow, resolve any remaining findings, mark this design
   implemented, and run the full checks.

## Non-goals

- Changing skill behavior, routing, content claims, budgets, or examples.
- Formatting root docs (`README.md`, `AGENTS.md`, `CONTRIBUTING.md`,
  `SECURITY.md`).
- Introducing Prettier, markdownlint, PyYAML, or new runtime dependencies.
- Auto-wrapping prose or converting directory trees/literal output to diagrams.
- Rendering Mermaid diagrams in the checker.

## Verification

- `python3 scripts/markdown_style.py check skills docs`
- `python3 -m unittest discover -s scripts -p 'test_markdown_style.py'`
- Existing repository checks, link/anchor resolution, and `git diff --check`
- No `skills/` or `docs/` content intent changes beyond formatting and the
  Mermaid conversion.
