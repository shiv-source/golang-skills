# Repository tools

Repository automation lives under `tools/` and `scripts/`: two TypeScript tools for vendored-skill refresh and skill
upgrades, two Python policy tools for Markdown and agent-asset validation, and the manual release-tag helper. Repository
policy remains in [AGENTS.md](../AGENTS.md); commands and change-class checks live in
[verification.md](../.agents/skills/golang-skills-maintainer/references/verification.md).

Which workflow invokes which tool (the release helper is run locally and triggers the release workflow by pushing a
tag):

```mermaid
flowchart LR
  subgraph workflows["GitHub workflows"]
    refresh["refresh-skills.yml"]
    caller["update-*-skills.yml"]
    upgrade["skill-upgrade.yml"]
    notify["notify-releases.yml"]
    markdown["ci.yaml"]
    release["release.yml"]
  end
  script["scripts/release.sh"]
  refresh --> refreshTool["tools/refresh-skills"]
  caller --> upgrade
  upgrade --> upgradeTool["tools/skill-upgrades"]
  notify --> upgradeTool
  markdown --> mdTool["tools/markdown_policy"]
  markdown --> agentsTool["tools/check_agent_assets"]
  markdown --> script
  local["make release / release-*"] --> script
  script -->|pushes tag| release
```

## Tool layout

| Tool                        | Language   | Used by                                                    | Entry point                                         | Tests                             |
| --------------------------- | ---------- | ---------------------------------------------------------- | --------------------------------------------------- | --------------------------------- |
| `tools/refresh-skills/`     | TypeScript | `refresh-skills.yml`                                       | `tools/refresh-skills/cli.ts`                       | `tools/refresh-skills/tests/`     |
| `tools/skill-upgrades/`     | TypeScript | `skill-upgrade.yml`; `notify-releases.yml`; `check:agents` | `tools/skill-upgrades/cli.ts`                       | `tools/skill-upgrades/tests/`     |
| `tools/markdown_policy/`    | Python     | `npm run check:md`                                         | `python3 -m tools.markdown_policy check [paths...]` | `tools/markdown_policy/tests/`    |
| `tools/check_agent_assets/` | Python     | `npm run check:agents`                                     | `python3 -m tools.check_agent_assets [root]`        | `tools/check_agent_assets/tests/` |
| `scripts/release.sh`        | Bash       | Local; tag push triggers `release.yml`                     | `scripts/release.sh`                                | `scripts/tests/release_test.sh`   |

Each TypeScript tool contains a `cli.ts` entry point, focused modules, a type-only `types.ts`, and tests under `tests/`.
Python tools are stdlib-only packages under the `tools` package (`tools/__init__.py`).

## Release tagging

`scripts/release.sh` compares remote `vMAJOR.MINOR.PATCH` tags via `gh api`, starts from `v0.0.0`, requires a clean,
up-to-date `main`, and pushes an annotated tag. Pushing the tag triggers `.github/workflows/release.yml`, which
validates the SemVer tag, marks prereleases as prereleases, and creates the GitHub Release with
`softprops/action-gh-release` and generated release notes. The full procedure, version rules, and recovery steps live in
[docs/release.md](release.md).

```bash
scripts/release.sh major|minor|patch [--dry-run]

make help                   # show available targets and BUMP usage
make release-minor          # shorthand for a minor bump
make release-major          # shorthand for a major bump
make release-patch          # shorthand for a patch bump
make release BUMP=minor     # explicit bump
make release-dry-run BUMP=minor
bash -n scripts/release.sh && shellcheck scripts/release.sh
npm run test:release
```

## Refresh skills (`tools/refresh-skills/`)

Owns the deterministic half of the weekly vendored-skill refresh in `.github/workflows/refresh-skills.yml`: validate
`skills-lock.json` and vendored skill hashes, enforce the allowed changed-path set, and record the new shared commit in
the pinned-doc owners. The update flow and ownership rules live in
[.agents/skills/README.md](../.agents/skills/README.md).

### Refresh modules

- `cli.ts` — command dispatch, argument parsing, and the `commit`, `info`, `paths`, `verify`, and `finalize` commands.
- `types.ts` — type-only lock, skill-state, change-entry, and CLI I/O shapes.
- `errors.ts` — `RefreshError` and error-message formatting.
- `utils.ts` — filesystem, JSON, and UTF-8 comparison helpers.
- `lock.ts` — lock envelope and entry validation; derives the shared commit, sorted skills, and sources.
- `hash.ts` — vendored skill folder hashing (`computedHash`) and lock/hash verification.
- `paths.ts` — `git status --porcelain=v1 -z` parsing and allowed changed-path checks.
- `finalize.ts` — pinned-commit doc synchronization and top-level `verify`/`finalize` orchestration.

### Refresh commands

```bash
npx tsx tools/refresh-skills/cli.ts commit
npx tsx tools/refresh-skills/cli.ts info
npx tsx tools/refresh-skills/cli.ts paths
npx tsx tools/refresh-skills/cli.ts verify [root]
npx tsx tools/refresh-skills/cli.ts finalize --old <sha> [root]
npx tsx --test tools/refresh-skills/tests
```

Only the scheduled refresh workflow runs mutating `npx skills`; do not run that command locally. `finalize` rejects
unexpected paths and rewrites `.agents/skills/README.md` and `docs/agent-teams.md` via temp files.

## Skill upgrades (`tools/skill-upgrades/`)

Owns the deterministic half of the monthly upgrades in `.github/workflows/skill-upgrade.yml` and the weekly issue-only
release check in `.github/workflows/notify-releases.yml`: validate `golang-lock.json`, detect same-line updates and
notices, apply pins to the selected scope, guard the model-produced patch and publish changes, and synchronize release
issues. The lock shape, pending artifact, runbook, and update flow live in
[skill-upgrades/README.md](../skill-upgrades/README.md).

### Upgrade modules

- `cli.ts` — command dispatch and the `validate`, `detect`, `notify-releases`, `apply-pins`, `guard`, and `guard-patch`
  commands.
- `types.ts` — type-only lock, pending context, notice, update, and change-entry shapes.
- `constants.ts` — lock schema/version, allowed hosts, regexes, and repository root resolution.
- `errors.ts` and `utils.ts` — `SkillUpgradeError`/HTTP status helpers and JSON/file helpers.
- `version.ts` — version parsing, comparison, series matching, and ignore handling.
- `validation.ts` and `schema.ts` — lock envelope, scope, source, timestamp, and pinned-skill validation.
- `lock.ts` — canonical lock serialization and legacy config migration.
- `candidates.ts` — fetch/retry helpers and Go, module proxy, and GitHub release candidate lookups.
- `detect.ts` — update/notice detection, release URLs/dates, and `detect` output assembly.
- `pending.ts` — `pending.json` validation and deterministic pin/timestamp updates.
- `guard.ts` — candidate lock, changed-path, target-version, and symlink guards.
- `release-findings.ts` — cross-scope finding collection, module identity, release-line keys, and shared-source merging.
- `release-issues.ts` — deterministic issue rendering, marker parsing, and sync plans including monthly notice adoption
  and duplicate consolidation.
- `github-issues.ts` — paginated GitHub REST client for `contents: read` / `issues: write` synchronization.
- `notify-releases.ts` — complete scan, list, plan, and apply orchestration with dry-run support.

### Upgrade commands

```bash
npx tsx tools/skill-upgrades/cli.ts validate --lock golang-lock.json
npx tsx tools/skill-upgrades/cli.ts detect --lock golang-lock.json --scope golang --out /tmp/golang.json
GITHUB_TOKEN=... GITHUB_REPOSITORY=shiv-source/golang-skills \
  npx tsx tools/skill-upgrades/cli.ts notify-releases --lock golang-lock.json --dry-run
npx tsx --test tools/skill-upgrades/tests
```

`apply-pins`, `guard`, and `guard-patch` are invoked by the upgrade workflow. `notify-releases` is invoked by the weekly
workflow with `GITHUB_TOKEN` and `GITHUB_REPOSITORY`; `--dry-run` reports planned create, adopt, update, reopen, close,
and noop actions without writes. The publisher archives `tools/skill-upgrades/` from `HEAD` into a trusted directory and
runs those commands from that snapshot with plain Node (not `npx`/workspace bins) before running any workspace tooling;
the model patch may only modify existing files inside pending-owned skill directories. See [SECURITY.md](../SECURITY.md)
for the trust model.

## Markdown policy (`tools/markdown_policy/`)

Python stdlib policy checker for `skills/**/*.md`, `docs/**/*.md`, and `examples/**/*.md` rules that Prettier and
markdownlint cannot express. The Markdown standard and rollout live in
[docs/design/markdown-formatting.md](design/markdown-formatting.md).

### Markdown policy modules

- `cli.py` and `__main__.py` — `python3 -m tools.markdown_policy check [paths...]` entry point; default paths are
  `skills`, `docs`, and `examples`.
- `syntax.py` — fence, frontmatter-bound, and non-code-line helpers.
- `frontmatter.py` — supported YAML scalar/frontmatter parsing for `SKILL.md`.
- `diagrams.py` — Mermaid-over-ASCII checks for `text` fences, honoring `<!-- markdown-policy: allow-text -->`.
- `links.py` — relative link and duplicate-heading anchor checks.
- `structure.py` — core, package, and migration skill structural contracts.
- `budgets.py` — normalized character budgets.
- `models.py` — findings and input/frontmatter errors.

### Markdown policy commands

```bash
python3 -m tools.markdown_policy check skills docs examples
python3 -m unittest discover -s tools/markdown_policy/tests -p "test_markdown_policy.py"
```

`npm run check:md` runs Prettier, markdownlint, this policy checker, and its unit tests. Exit codes are `0` for clean,
`1` for findings, and `2` for invalid input.

## Agent assets (`tools/check_agent_assets/`)

Python stdlib validator for the `.agents/` pipeline, Claude Code wiring, vendored and project skill metadata, and
repository size guardrails. Conventions live in [.agents/README.md](../.agents/README.md) and the local project skills
[.agents/skills/golang-skills-maintainer/](../.agents/skills/golang-skills-maintainer/SKILL.md) and
[.agents/skills/git-workflow/](../.agents/skills/git-workflow/SKILL.md).

### Agent asset modules

- `cli.py` and `__main__.py` — `python3 -m tools.check_agent_assets [root]` entry point; defaults to the repository
  root.
- `symlinks.py` — `.claude/{agents,commands,skills}` symlink wiring.
- `settings.py` — `.claude/settings.json` env keys and values.
- `skills.py`, `lock.py`, and `hashing.py` — vendored/project skill folders, `skills-lock.json` provenance,
  pinned-commit agreement, and content hashes.
- `sizes.py` and `constants.py` — project-skill allowlist/references and raw-character ceilings for `AGENTS.md`, project
  `SKILL.md` files, and their references.
- `agents.py`, `commands.py`, and `templates.py` — agent/command frontmatter, tool/handle coordination, command
  contracts, and pipeline template sections.
- `frontmatter.py` and `models.py` — agent YAML frontmatter/list parsing and findings.
- `gitignore.py` — required ignored scratch directories.

### Agent asset commands

```bash
python3 -m tools.check_agent_assets
python3 -m tools.check_agent_assets <root>
python3 -m unittest discover -s tools/check_agent_assets/tests -p "test_check_agent_assets.py"
```

`npm run check:agents` runs Prettier on authored `.agents` Markdown, `docs/agent-teams.md`, `tools/**/*.ts`, and
`tsconfig.json`, then this validator and its tests, the TypeScript tool tests and `typecheck`, and
`tools/skill-upgrades/cli.ts validate`.

## TypeScript conventions

- Run TypeScript directly with `tsx` (`npx tsx ...`) and tests with `tsx --test`; workflows use the installed
  `./node_modules/.bin/tsx` after `npm ci`. Trusted snapshot guard commands run with plain `node` because workspace
  package resolution must not execute after the untrusted patch is applied. `npm run test:tools` runs all tool tests and
  `npm run typecheck` runs `tsc --noEmit`. There is no build step or compiled output.
- `tsconfig.json` enables strict checking, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, and `erasableSyntaxOnly`,
  and emits nothing.
- Keep runtime modules on Node builtins and local relative `.ts` imports, using `import type` for type-only imports;
  each tool owns its `types.ts` and avoids cross-tool runtime imports so it stays runnable when copied into a trusted
  directory.
- Add tests under the tool's `tests/` directory with `node:test`.
- Module headers describe purpose and owning workflow; exported APIs use JSDoc; inline comments explain non-obvious
  constraints and point to the owning workflow or policy document.
- `package.json`, `package-lock.json`, `.nvmrc`, and `tsconfig.json` own versions and toolchain settings. Prettier,
  `npm run check:agents`, and CI include `tools/**/*.ts`.
