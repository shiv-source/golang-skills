# Releasing

This guide explains how to publish a new version of the Go Agent Skills. Releases are tag-driven: pushing a SemVer tag
like `v0.1.0` triggers [`.github/workflows/release.yml`](../.github/workflows/release.yml), which creates the GitHub
Release. This document owns the release procedure; tool commands live in [tools.md](tools.md#release-tagging), release
checks live in
[repo-operations.md](../.agents/skills/golang-skills-maintainer/references/repo-operations.md#release-checks), and the
workflow trust model lives in [SECURITY.md](../SECURITY.md).

The release flow from a clean `main` checkout to a published GitHub Release:

```mermaid
flowchart LR
  main["Clean, synced main"] --> preview["Preview tag<br/>make release-dry-run BUMP=minor"]
  preview --> cut["Cut release<br/>make release-minor"]
  cut --> push["Annotated tag pushed to origin"]
  push --> validate["Release workflow validates SemVer tag"]
  validate --> release["GitHub Release created with generated notes"]
```

## Make targets

Release targets wrap `scripts/release.sh`; `make help` prints usage:

| Command                           | What it does                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------ |
| `make help`                       | Show available targets and the `BUMP` variable                                 |
| `make release-dry-run BUMP=minor` | Preview the next tag without creating or pushing it                            |
| `make release BUMP=minor`         | Create and push the next tag for an explicit `major`, `minor`, or `patch` bump |
| `make release-major`              | Create and push the next major release tag                                     |
| `make release-minor`              | Create and push the next minor release tag                                     |
| `make release-patch`              | Create and push the next patch release tag                                     |

Direct script equivalents: `scripts/release.sh <major|minor|patch>` and
`scripts/release.sh <major|minor|patch> --dry-run`.

## Before you start

Releases are published only from the upstream repository `shiv-source/golang-skills` (fork copies skip the workflow).
The helper itself does not verify the repository, so run it from a clean, up-to-date upstream `main` checkout. You need:

- write access to the upstream repository (including tag pushes) and an authenticated GitHub CLI (`gh auth status`);
- Node.js as pinned in `.nvmrc`, with dependencies installed (`npm ci --ignore-scripts --no-audit --no-fund`) for the
  checks; the helper itself needs only `git` and `gh`;
- the change-class checks in [verification.md](../.agents/skills/golang-skills-maintainer/references/verification.md)
  complete for the changed paths before tagging; the Release workflow does not run these checks;
- explicit approval for the release before creating any tag; the hard rules live in
  [releasing.md](../.agents/skills/git-workflow/references/releasing.md).

## 1. Choose the version

Releases follow SemVer with a leading `v`: `vMAJOR.MINOR.PATCH`.

- `major`: breaking changes.
- `minor`: backwards-compatible features.
- `patch`: backwards-compatible fixes.

The helper uses only stable `vX.Y.Z` remote tags as bases (prerelease and build tags are ignored) and starts from
`v0.0.0` when none exist, so the first minor bump produces `v0.1.0`.

## 2. Preview the tag

From a clean `main` that matches `origin/main`:

```bash
make release-dry-run BUMP=minor
```

Equivalent: `scripts/release.sh minor --dry-run`. The dry run checks your tools, `gh` authentication, branch, clean
working tree, and synced `origin/main`, then prints the computed tag without creating or pushing anything.

## 3. Cut the release

```bash
make release-minor          # or release-major / release-patch
```

Equivalent: `scripts/release.sh <major|minor|patch>`, or `make release BUMP=<component>`. The helper creates an
annotated tag on the current `main` commit and pushes only that tag. It refuses to reuse an existing local or remote
tag.

### Prereleases

The Release workflow accepts any strict SemVer prerelease tag such as `v0.2.0-rc.1`, but the helper bumps only stable
versions. To publish a prerelease, start from the clean, synced `main` checkout described above, then create and push an
annotated tag using the prerelease version:

```bash
git tag -a v0.2.0-rc.1 -m "v0.2.0-rc.1"
git push origin v0.2.0-rc.1
```

The workflow publishes it as a prerelease. The helper ignores prerelease tags when computing the next stable version,
and you must never overwrite an existing tag.

## 4. Watch the Release workflow

Pushing the tag runs [`.github/workflows/release.yml`](../.github/workflows/release.yml):

1. It validates the tag as strict SemVer (`vMAJOR.MINOR.PATCH`, with optional `-PRERELEASE` and `+BUILD` suffixes).
2. After stripping optional `+BUILD` metadata, it marks tags with a `-PRERELEASE` component (for example `v0.2.0-rc.1`)
   as prereleases.
3. It creates the GitHub Release named after the tag with generated release notes.

Check the run with `gh run list --workflow release.yml` or in the repository's Actions tab.

## Failure and recovery

- If the helper stops before pushing, fix the reported problem and rerun; no tag was created.
- If the tag push fails, fix the reported problem and rerun the helper; it removes the local tag when the push fails.
- If the workflow run fails for a transient reason, rerun the workflow in the Actions tab.
- If a tag is rejected as invalid or is wrong, fix the cause and push a corrected new SemVer tag from `main` instead of
  moving or deleting the old tag.
- Never move, reuse, or delete a published tag. If a tag is wrong, bump to the next version.

## Forks

The release workflow is guarded to `shiv-source/golang-skills`, so forks cannot publish releases. Read-only Markdown
checks and pull-request labeling still run in forks.
