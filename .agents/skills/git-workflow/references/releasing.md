# Releasing

Read before creating or pushing a release tag for this repository. Git policy lives in [SKILL.md](../SKILL.md) and
[branching-and-commits.md](branching-and-commits.md); commands and tool layout live in
[docs/tools.md](../../../../docs/tools.md#release-tagging); release checks live in
[repo-operations.md](../../golang-skills-maintainer/references/repo-operations.md#release-checks); workflow trust rules
live in [SECURITY.md](../../../../SECURITY.md).

## Hard rules

- Releases are tag-driven: [.github/workflows/release.yml](../../../../.github/workflows/release.yml) creates the GitHub
  Release only after a `vX.Y.Z` tag is pushed; there is no release-please or tag creation from a branch push.
- Only `main` is releasable. Run the helper from a clean, up-to-date `main` checkout with an authenticated `gh` CLI.
- Never reuse, move, or delete a published tag; create a new version instead.
- Use the helper, not manual tag commands: `make release-major`, `make release-minor`, or `make release-patch` (or
  `make release BUMP=<major|minor|patch>`).

## Procedure

1. Confirm `main` is clean and synced with `origin/main`; run `npm run check:md` and `npm run check:agents` when the
   release includes tooling or docs changes.
2. Preview the tag first: `make release-dry-run BUMP=minor` (or `scripts/release.sh minor --dry-run`). The helper
   compares remote `vX.Y.Z` tags through `gh api`, starts from `v0.0.0` when none exist, refuses existing local/remote
   tags, and stops before creating anything during a dry run.
3. Push the tag: `make release-minor` (or `make release-major`, `make release-patch`, or
   `make release BUMP=<major|minor|patch>`). The helper creates an annotated tag and pushes only that tag.
4. Watch [.github/workflows/release.yml](../../../../.github/workflows/release.yml) validate the SemVer tag and create
   the GitHub Release with generated notes. Prerelease tags such as `v0.2.0-rc.1` are marked as prereleases.

The first release is `v0.1.0` via `make release-minor` from `v0.0.0`; do not create it until the release is explicitly
approved.

## Version choices

- `major`: breaking changes; `minor`: backwards-compatible features; `patch`: fixes.
- The helper computes from existing `vX.Y.Z` tags, so a stable release after `v0.1.0` uses normal SemVer arithmetic;
  prerelease tags do not become the stable base.
- Use documented prerelease tags when needed (for example `v0.2.0-rc.1`); the workflow publishes them as prereleases and
  the helper never overwrites an existing tag.

## Failure and recovery

- If the helper fails before the push, fix the reported check and rerun; no tag was created.
- If the tag push or workflow fails, rerun the workflow or fix the workflow and rerun it; never force-push, move, or
  delete a published tag. If the tag itself is wrong, bump to the next version from `main`.
- If the release workflow rejects a tag, inspect the validation log and push a corrected new SemVer tag from `main`.

## Fork behavior

- The release workflow is guarded to `shiv-source/golang-skills`; fork copies skip it and cannot publish upstream
  releases. Read-only Markdown checks and pull-request path labeling remain available in forks.
