# Contributing

Thanks for helping improve Go Agent Skills. This repository holds version-gated skills for Go 1.27, Echo v5.5, and Cobra v1.10. Contributions can change skill instructions, references, examples, design records, or repository docs.

## Before you start

- Read [README.md](README.md) for the product overview.
- Read [AGENTS.md](AGENTS.md) for the skill contract, verification rules, and Git workflow.
- Read the relevant [design record](docs/index.md#documents) before changing skill behavior.
- Open an issue to discuss larger changes before writing code or docs.

## Workflow

1. Create a branch from `main`:
   ```bash
   git switch -c feat/<short-description> main
   ```
2. Make a focused change. Follow existing terminology, heading order, and examples.
3. Update the owning design record when behavior or scope changes. When a tracked document is added, moved, or retired, update [docs/index.md](docs/index.md).
4. Verify the change (see below).
5. Commit with a conventional subject:
   ```text
   feat(golang): add ...
   fix(golang-echo): correct ...
   docs: update ...
   refactor(golang-cobra): simplify ...
   ```
6. Open a pull request against `main`. Include what changed, why, and the verification commands with their results. Do not rewrite published history.

## Skill conventions

- **Go 1.27.x only.** A module below 1.27 gets an upgrade recommendation, not a compatibility layer. Do not add pre-1.27 fallbacks.
- **Framework versions:** `golang-echo` targets Echo v5.5.x; `golang-cobra` targets Cobra v1.10.x. Both require the companion `golang` skill and reference it by skill name.
- **Flat, routed references.** 33 top-level references are named in `SKILL.md` (including the `modern-go.md` and `popular-libraries.md` routers); `modern-go.md` routes the five `modernize/*.md` topic files; `golang` catalog entries route through `popular-libraries.md`; keep framework references directly under `references/` with no index or nested tree.
- **Budgets:** `SKILL.md` 7,000–9,500 characters; top-level and `modernize/` topic references 3,500–9,000 characters; `golang` catalog entries and routers (`modern-go.md`, `popular-libraries.md`) 1,500–3,500 characters.
- **Reference contract:** start with `## Read this when`, include a `**Version:**` line and `## Hard rules`, and end with `## Checklist`/`## Verify`, a compact `## Related references` section (1–2 essential links), and `## Sources`. `## Bad to good` with paired generic bad/good Go examples is required only for the high-impact `golang` references listed in [AGENTS.md](AGENTS.md#skill-contract); elsewhere it is optional only when it adds a unique high-impact lesson and must not duplicate prose or another reference. `modern-go.md` routes the five `modernize/*.md` topics; `popular-libraries.md` routes the six catalog files; catalog entries stay compact tables with related links and sources. `modernize/` cross-refs use relative paths (`../*.md`, sibling `.md`). Every `golang-echo` reference keeps its paired bad/good examples.
- **One source of truth.** Put a rule in the file that owns it and link from elsewhere instead of copying it.
- **No secrets or private data.** Use `<redacted>` in examples. Keep examples domain-neutral and compile-checkable.
- **Lint guidance:** `skills/golang/references/lint.md` owns golangci-lint v2 configuration and workflows. This repository still has no tracked gate script or CI workflow.

## Verify

There is no tracked gate script or CI workflow. Before opening a pull request:

- Run `git diff --check`.
- Manually check frontmatter, heading order, character budgets, relative links and anchors, routing coverage (including the `modern-go.md` → `modernize/` router/tree), and related-reference limits.
- Compile-check changed Go examples with Go 1.27.x. For fixture runs, execute `gofmt -l .`, `go vet ./...`, and `go test -count=1 -race ./...` in the fixture directory.
- Confirm no pre-1.27 patterns or Echo v4 APIs were introduced, and keep SSE/WebSocket guidance out of `golang-echo`.

Report the commands you ran and their observed results. If a check was manual, say so.

## What not to commit

`.plans/`, `.superpowers/`, and `.playwright-mcp/` are local scratch and are ignored. Never commit local plans, evidence, or generated tool output.

## Security and license

Report security issues by creating a GitHub issue as described in [SECURITY.md](SECURITY.md). Contributions are part of this [Apache License 2.0](LICENSE) repository; see [NOTICE](NOTICE) for attribution.
