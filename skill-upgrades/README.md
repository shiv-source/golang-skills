# Automated skill upgrades

Two scheduled workflows keep the authored product skills current with same-line upstream releases:

- `.github/workflows/update-golang-skills.yml` — **15th of each month, 03:00 UTC**; owns the `golang` scope
  (`skills/golang/**`, `skills/golang-migration/**`).
- `.github/workflows/update-package-skills.yml` — **16th of each month, 03:00 UTC**; owns the `packages` scope
  (`skills/golang-echo/**`, `skills/golang-cobra/**`, `skills/golang-jose/**`, `skills/golang-pgx/**`,
  `skills/golang-echo-migration/**`).

Both call the shared `.github/workflows/skill-upgrade.yml` workflow and also support manual `workflow_dispatch` with an
optional `dry_run` input. Each caller keeps its own concurrency group (`update-golang-skills`/`update-package-skills`,
`cancel-in-progress: false`) and the detect gate skips only the scope whose branch already has an open PR; the other
scope and its notices are unaffected. The vendored-skill refresh (`refresh-skills.yml`, Sundays 02:00 UTC) is separate
and unchanged.

## How it works

1. **Detect (no model call).** `tools/skill-upgrades/cli.ts detect --lock golang-lock.json --scope <name>` reads only
   the selected lock scope and compares pinned versions with stable releases from `go.dev/dl` and `proxy.golang.org`
   (plus GitHub releases where a repo is configured, to catch new major module lines). If an open PR already exists for
   the selected scope branch, that scope stops without touching it. No newer same-line release means no PR and no
   further jobs. Detect never writes the lock.
2. **Notice.** A stable release outside the configured series (for example Go 1.28 or Echo v6), or a `notify`-mode pin,
   opens one idempotent issue with the `deps` and area labels. Skills are never auto-rewritten for a new line.
3. **Update (read-only model step).** When same-line updates exist, `anthropics/claude-code-action` runs against the
   Anthropic-compatible endpoint configured by `ANTHROPIC_BASE_URL` with no write credentials and an allowlisted
   `Read`/`Edit`/`Write`/`Glob`/`Grep` tool set plus allowlisted `WebFetch` hosts (no Bash or shell execution). It reads
   `runbook.md` and the generated pending context (`scope`, `lockPath`, `lockVersion`, `checkedAt`, `updates`,
   `notices`), edits only the owned skill directories for `updates`, and finishes with a report; notices require no
   edits.
4. **Publish (write-scoped).** From the current default branch, a separate job archives a trusted HEAD snapshot of
   `tools/skill-upgrades/` and the base lock, runs the guard with plain Node against the selected scope before running
   any workspace tooling, rejects lock/tooling edits, restores the lock from HEAD, advances `pinned` values and
   `lastUpdatedAt` timestamps only in the selected scope, formats changed files, runs the path/target-version guards and
   `npm run check:md`, and opens or updates a PR with scope, lock path, checked-at time, release links, changed files,
   report, validation, and manual follow-up. If the selected scope's pending `from` no longer equals the current lock
   pin (base moved), publish fails red instead of overwriting. Passing validation gives a ready PR; validation failure
   or a `MANUAL_FOLLOW_UP:` line in the model report gives a draft PR. Guard failures abort with a red run and no PR.
   PRs are never auto-merged.

Branches are `chore/upgrade-golang-skills` and `chore/upgrade-package-skills`. The detect and update jobs use the
triggering commit (`github.sha`), and detection uses bounded parallel fetches with retries; publish uses the current
default branch for base-movement detection. PRs list release links, changed files, the model report, validation results,
and human-owned files (or other non-updated skills) that still mention an old version. Because PRs created with
`GITHUB_TOKEN` do not trigger `pull_request` workflows, run `ci.yaml` manually on the PR branch when full CI is wanted.

## Weekly release issues

`.github/workflows/notify-releases.yml` runs an issue-only check every Sunday at 02:00 UTC and supports manual
`workflow_dispatch` with `dry_run`. It has no model call, no pull-request job, and no repository secrets. The job has
`contents: read` and `issues: write`, and skips forks.

The command `notify-releases` reuses the same lock and detector as the monthly workflows, so Go releases, module proxy
versions, GitHub releases where configured, stable-version filtering, and source `ignore` lists stay consistent. It
reads every scope, merges shared sources into one finding, and keeps one weekly-owned issue per finding key:

- Module identity is the module path with a trailing `/vN` suffix removed when `N >= 2`; repository names are not part
  of the key, so independent modules in one repository stay separate.
- The release line is the configured series for an in-series update, `v<major>.<minor>` for a new minor in the same
  major, `v<major>` for a higher major, and `major.minor` for Go. Thus Echo `v6.0` and `v6.1` share a `v6` issue, while
  Cobra `v1.11` and `v2` do not merge into the configured `v1.10` series.
- Issues carry a hidden `<!-- golang-skills-release-check ... -->` marker. Open marked issues update in place when the
  available version changes; no comment is added for the same pending line. Marked issues close when no finding remains
  and reopen only when a strictly newer version appears. A manually closed issue at the same version stays closed.
- Monthly workflows may already have opened an unmarked `deps` notice with a generated review title on the same release
  line, including an older title after another release on that line. The weekly run adopts the lowest-numbered matching
  open notice by adding the marker, closes extra matching open notices, and matches the exact title plus the notice's
  `Available:` body version for closed monthly notices: a manually closed notice stays closed at that version and is
  reopened for a newer version. A later monthly run can still open another matching notice; the next weekly run
  consolidates it. Only marker-owned issues have a strict one-open guarantee between monthly runs.
- A complete scan and issue listing finish before any mutation. A scan or list failure makes no writes, and `dry_run`
  performs reads only. Issue bodies contain no run timestamp, so unchanged weekly runs are no-ops.

### Per-scope lock isolation and merge-conflict policy

One root `golang-lock.json` is the single source for all scopes; root metadata is immutable and routine updates touch
only the selected scope's changed source lines and timestamps. Because scopes own disjoint skills and branches, two
per-scope PRs may be open together (15th/16th or manual). Canonical ordering keeps disjoint scope sections as
non-overlapping hunks, so Git 3-way merge normally auto-merges both lock edits. If a conflict occurs (adjacent hunks, a
manual lock edit, or base movement), close the affected PR and re-run that scope's `workflow_dispatch` after the other
merges, or manually resolve preserving both scopes and re-run `validate`/guard; the publisher's `from === pinned` check
fails red rather than overwriting another scope. Never blindly hand-resolve; residual conflict risk is accepted.

## Setup

- Repository secrets:
  - `ANTHROPIC_BASE_URL` — Anthropic-compatible API base URL (for example DeepSeek's
    `https://api.deepseek.com/anthropic`).
  - `ANTHROPIC_API_KEY` — provider API key passed as the action's `anthropic_api_key`.
  - `ANTHROPIC_MODEL` — model selector passed to `--model` (for example `sonnet` or `opus` when the provider maps Claude
    model names).
- Repository setting: **Settings → Actions → General → Workflow permissions → Allow GitHub Actions to create and approve
  pull requests** (already required by `refresh-skills.yml`).
- The `deps` and area labels must exist; the workflows use the existing repository labels.

## Lock schema v1

Root `golang-lock.json` is the versioned lock (version `"1.0.0"`) with top-level `$schema`
`"./schema/golang-lock.schema.json"`. The root has only immutable `$schema`, `version`, and `scopes`; there is no data
schema key, mutable root timestamp, or shared gate. Strict unknown-key, version, shape, URL, series/pin, skill, and
branch validation applies at every level. The static JSON Schema at `schema/golang-lock.schema.json` (draft 2020-12;
schema-document top-level `version` `"1.0.0"`, matching lock data `version` `"1.0.0"`) documents this lock shape for
editors and tooling; its title and description embed no version numbers; `validate` and `tools/skill-upgrades/cli.ts`
remain authoritative for dynamic checks: calendar timestamp validity, scope `lastUpdatedAt` as the maximum source
timestamp, `pinned` inside `series`, source `skills` subset of scope skills and pinned versions present in every listed
skill directory, distinct branches, disjoint skills, normalized `ignore` duplicates, URL parsing/host normalization and
branch edge constraints, canonical ordering/defaults, and pending/guard policy.

- `scopes` is a non-empty map keyed by slug (`^[a-z][a-z0-9-]*$`, currently `golang` and `packages`). Each scope has
  `branch` (distinct safe ref across scopes), sorted unique non-empty `labels` and `skills` (skills disjoint across
  scopes), `lastUpdatedAt` (ISO-8601 UTC), and a non-empty `sources` map.
- Each source is keyed by id (`^[a-z0-9][a-z0-9.-]*$`); id reuse across scopes is allowed, duplicate ids within a scope
  are not. Required source keys: `name`, `kind` (`go` or `module`), `series`, `pinned`, `lastUpdatedAt`, `sourceUrl`,
  and `skills` (sorted unique non-empty subset of the scope skills). Optional keys: `mode` (`update` default; `notify`
  cannot be applied), `module` (required for `module`, rejected on `go`), `repo` (`owner/name`, only on `module`), and
  `ignore` (sorted unique stable versions). `sourceUrl` is required HTTPS on the model WebFetch allowlist (`go.dev`,
  `github.com`, `raw.githubusercontent.com`, `pkg.go.dev`) with no userinfo, whitespace, or control characters.
  `series`/`pinned` are stable versions (Go lines without `v`, module lines `v`-prefixed), with `pinned` in `series`.
- Timestamps use `YYYY-MM-DDTHH:MM:SS(.sss)?Z`. A scope's `lastUpdatedAt` must equal the maximum of its source
  `lastUpdatedAt` values. Metadata is `lastUpdatedAt` only (no history, actor, or release-date fields; history is git/PR
  history).
- Canonical form emits fixed root key order (`$schema`, `version`, `scopes`), sorts scope keys, source keys, `labels`,
  `skills`, and `ignore`, emits fixed field key order, and omits default/absent optional fields (`mode: update`, empty
  `ignore`). `validate` accepts any key/array order, rejects duplicates, and writers (`createLockFromLegacyConfigs`,
  `apply-pins`) emit canonical form.

`apply-pins` writes the lock only when a pin actually changes: for each changed source in the selected scope it updates
`pinned` and sets that source's `lastUpdatedAt` to publish now, recomputes the scope's `lastUpdatedAt` as the maximum
source timestamp, and leaves root and every other scope byte-identical. `detect`, `dry_run`, gate skips, notice-only
runs, and no-op runs never write the lock. Draft PR timestamps are proposed until merged; if a PR is closed, `main` is
unchanged. Manual pin/series/source edits must update affected source `lastUpdatedAt` values and the scope max per the
invariant; `validate` checks the ISO format and max invariant, not freshness. Initial migration from the former
`golang.json`/`packages.json` set every source and scope `lastUpdatedAt` to the migration timestamp; those files were
removed with no dual-read compatibility (rollback is git revert).

Only `update` sources are patched by the updater. To add a watched upstream, add its source and affected skill(s) to the
selected scope, update timestamps to satisfy the scope max, then run:

```bash
npx tsx tools/skill-upgrades/cli.ts validate --lock golang-lock.json
```

`validate` also runs in `npm run check:agents`, so a manual pin edit that drifts from the lock or skill prose fails CI.
When a new line is adopted after a notice, update `series`, `pinned`, `lastUpdatedAt` in that scope, and the skill prose
in the same PR.

## Local checks and smoke tests

```bash
npx tsx --test tools/skill-upgrades/tests
npx tsx tools/skill-upgrades/cli.ts validate --lock golang-lock.json
npx tsx tools/skill-upgrades/cli.ts detect --lock golang-lock.json --scope golang --out /tmp/golang.json
actionlint .github/workflows/*.yml
gh workflow run update-golang-skills.yml -f dry_run=true
gh workflow run update-package-skills.yml -f dry_run=true
```

`dry_run` reports detection results without creating issues, calling the model, or opening a PR. The same-line policy
excludes new Go minors and new package major/minor lines; those require human design (new migration hops or floor
rewrites). GitHub can disable schedules on inactive public repositories after 60 days — use `workflow_dispatch` to
re-enable or trigger a run. The trust model is documented in [SECURITY.md](../SECURITY.md).
