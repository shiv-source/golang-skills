# Contributing

Thanks for helping improve Go Agent Skills. This repository holds version-gated skills for Go 1.27, Echo v5.5, and Cobra v1.10. Contributions can change skill instructions, references, examples, or repository docs.

## Before you start

- Read [README.md](README.md) for the product overview.
- Read [AGENTS.md](AGENTS.md) for the skill contract, verification rules, and Git workflow.
- Read [docs/skill-architecture.md](docs/skill-architecture.md) before adding or changing a package skill; the core `golang` skill stays package-agnostic, and third-party package guidance lives under `skills/golang-<package>/`.
- Vendored agent skills under `.agents/skills/` are pinned in `skills-lock.json` and maintained via [.agents/skills/README.md](.agents/skills/README.md); do not edit vendored files by hand.
- Open an issue to discuss larger changes before writing code or docs.

## Workflow

1. Create a branch from `main`:

   ```bash
   git switch -c feat/<short-description> main
   ```

2. Make a focused change. Follow existing terminology, heading order, and examples.
3. Update `README.md`, `AGENTS.md`, and `CONTRIBUTING.md` when behavior, scope, or repository files change; keep the `AGENTS.md` Repo Map synchronized.
4. Verify the change (see below).
5. For larger or parallel changes, use the project agent team described in [docs/agent-teams.md](docs/agent-teams.md): run `/team-discuss <idea>` for a design-only conversation with the architect that stops at an approved design, and `/team <task>` for a team run that requires user clarification and explicit design approval before build. Pipeline runs live under ignored `.agents/runs/`.
6. Commit with a conventional subject:

   ```text
   feat(golang): add ...
   fix(golang-echo): correct ...
   docs: update ...
   refactor(golang-cobra): simplify ...
   ```

7. Open a pull request against `main`. Include what changed, why, and the verification commands with their results. Do not rewrite published history.

## Pull request labels

Pull requests from branches in this repository are labeled automatically from their changed paths by `.github/workflows/label-pr.yml` using the rules in `.github/labeler.yml`. The labels are `golang`, `golang-echo`, `golang-cobra`, `docs`, `agents`, `ci`, `tooling`, and `deps`; a pull request can receive more than one. Labels are resynced when the pull request changes, and configured labels that no longer match are removed.

Fork and Dependabot pull requests are skipped because the `pull_request` trigger gives them a read-only token; maintainers label them manually. To change the mapping, update `.github/labeler.yml` and keep this list current.

## Pull request assignment

Pull requests from branches in this repository are automatically assigned to their author by `.github/workflows/assign-pr.yml` when opened or reopened. Existing assignees are preserved, and the author is not re-added later if removed. Fork and Dependabot pull requests are skipped for the same reason as labeling; maintainers assign them manually.

## Skill conventions

- **Go 1.27.x only.** A module below 1.27 gets an upgrade recommendation, not a compatibility layer. Do not add pre-1.27 fallbacks.
- **Framework versions:** `golang-echo` targets Echo v5.5.x; `golang-cobra` targets Cobra v1.10.x. Both require the companion `golang` skill and reference it by skill name.
- **Package skills:** Third-party package guidance lives in `skills/golang-<package>/` skills; core `golang` stays package-agnostic. Before adding a rule, apply the boundary checks in [docs/skill-architecture.md](docs/skill-architecture.md): third-party APIs/versions/generator flags go to the package skill, provider-agnostic patterns stay in core, and duplicated rules are replaced with links.
- **Routed guides tree for `golang`.** All 36 topic entries live at `skills/golang/guides/<topic>/<topic>.md` and are named in `SKILL.md` by short convention (`context.md` means `guides/context/context.md`). An entry with sibling guides is a hub; its `## Route this topic` table routes every sibling (20 hubs, 78 leaves total). `modern-go.md` routes its five modernization siblings; `popular-libraries.md` routes its six catalog siblings; the remaining 18 hubs route topical leaves. Keep framework references flat under `references/` with no nested tree.
- **Budgets:** `SKILL.md` 7,000–9,500 characters; topic hubs and catalog guides 1,500–3,500 characters; unsplit topic entries 3,500–9,000 characters; non-catalog sibling leaf guides 1,500–9,000 characters; every `golang-<package>` reference under `references/` 3,500–9,000 characters. Character budgets are normalized Markdown content counts: table padding/separator expansion, prose wrapping whitespace, and blockquote markers are excluded; fenced code and frontmatter remain raw. `tools/markdown_policy` enforces them.
- **Guide contract:** non-catalog topic entries/leaves start with `## Read this when`, include `**Version:**` and `## Hard rules`, and end with `## Checklist`/`## Verify`, 1–2 relative `## Related references`, and `## Sources`. Catalog guides are compact tables (`Read this when`, `Version`, `Related references`, `Sources`) without `Hard rules` or `Checklist`. Hubs use `Read this when` → `Version` → `Hard rules` → `Route this topic` → `Related references` → `Sources` and have no `Bad to good` or checklist. `## Bad to good` with paired generic bad/good Go examples is required only for the nine high-impact guides listed in [AGENTS.md](AGENTS.md#skill-contract) and may remain only on the five useful ones named there; it is absent from all other guides, hubs, catalog guides, and `modern-go` leaves. `golang-echo` requires paired `## Bad to good` examples; `golang-cobra` uses `## Common mistakes` instead. Catalog guides stay compact tables with related links and sources. Cross-guide refs use relative paths (`../<topic>/<topic>.md`, sibling `.md`).
- **One source of truth.** Put a rule in the file that owns it and link from elsewhere instead of copying it.
- **No secrets or private data.** Use `<redacted>` in examples. Keep examples domain-neutral and compile-checkable. Bad/Good pairs use the same scenario/signature, declare app-owned identifiers in `// Partial:`, fix every named defect without introducing another, and show critical checks in code rather than comments; compile changed pairs in the fixture.
- **Lint guidance:** `skills/golang/guides/lint/lint.md` owns golangci-lint v2 configuration and workflows. Markdown formatting runs the tracked Prettier, markdownlint, and Python policy checks in `.github/workflows/markdown.yml`.

## Verify

`.github/workflows/markdown.yml` runs these Markdown checks on pushes and pull
requests. Before opening a pull request:

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run check:md
```

- `npm run check:md` runs Prettier, markdownlint, the Python policy checker, and
  the policy unit tests together.
- Run `npm run check:agents` when changing `.agents/`, `.claude/`, or `docs/agent-teams.md`; it validates both `/team` and `/team-discuss` commands, the agent/template/settings scaffold, and vendored skill provenance. Smoke-test `/team`, `/team-discuss`, and the user design gate in an interactive Claude Code session; task tools and teammate spawning do not run headless.
- Run `git diff --check main...HEAD` (or against your branch's base).
- For PR workflow changes, open or update a same-repository pull request and check `gh pr view --json labels,assignees`.
- Manually check frontmatter, heading order, character budgets, relative links and anchors, routing coverage across all three skills (including all 18 `guides/` hubs, `modern-go.md` siblings, and `popular-libraries.md` siblings), and 1–2 related-reference limits.
- Compile-check changed Go examples with Go 1.27.x. For fixture runs, execute `test -z "$(gofmt -l .)"`, `go vet ./...`, `go test -count=1 -race ./...`, `go mod tidy -diff`, and `golangci-lint run ./...` with the starter config in the core fixture; run `go test -mod=readonly ./...` in the Echo and Cobra fixtures.
- Confirm no pre-1.27 patterns or Echo v4 APIs were introduced, keep SSE/WebSocket guidance out of `golang-echo`, and keep Cobra on `## Common mistakes` (not `## Bad to good`).

Report the commands you ran and their observed results. If a check was manual, say so.

## What not to commit

`.agents/runs/`, `.plans/`, `.superpowers/`, and `.playwright-mcp/` are local scratch and are ignored. Never commit local plans, evidence, pipeline runs, or generated tool output.

## Security and license

Report security issues by creating a GitHub issue as described in [SECURITY.md](SECURITY.md). Contributions are part of this [MIT License](LICENSE) repository.
