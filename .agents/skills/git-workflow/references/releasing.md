# Releasing

Read before creating or pushing a release tag for this repository. The release procedure lives in
[docs/release.md](../../../../docs/release.md); commands, tools, and the release script live in
[docs/tools.md](../../../../docs/tools.md#release-tagging); release checks live in
[repo-operations.md](../../golang-skills-maintainer/references/repo-operations.md#release-checks); workflow trust rules
live in [SECURITY.md](../../../../SECURITY.md). Git policy lives in [SKILL.md](../SKILL.md) and
[branching-and-commits.md](branching-and-commits.md).

## Hard rules

- Releases are tag-driven: [.github/workflows/release.yml](../../../../.github/workflows/release.yml) creates the GitHub
  Release only after a `vX.Y.Z` tag is pushed; there is no release-please or tag creation from a branch push.
- Only `main` is releasable. Run the helper from a clean, up-to-date `main` checkout with an authenticated `gh` CLI.
- Never reuse, move, or delete a published tag; create a new version instead.
- Use the helper for stable releases, not manual tag commands: `make release-major`, `make release-minor`, or
  `make release-patch` (or `make release BUMP=<major|minor|patch>`). Preview with
  `make release-dry-run BUMP=<component>` first. Publish documented prerelease tags manually from `main` as described in
  [docs/release.md](../../../../docs/release.md#prereleases).
- The first release is `v0.1.0` via `make release-minor` from `v0.0.0`; do not create it until the release is explicitly
  approved.

## Fork behavior

- The release workflow is guarded to `shiv-source/golang-skills`; fork copies skip it and cannot publish upstream
  releases. Read-only Markdown checks and pull-request path labeling remain available in forks.
