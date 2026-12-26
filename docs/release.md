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

## Before you start

Releases can be cut only from the upstream repository `shiv-source/golang-skills` (fork copies skip the workflow) and
only from a clean, up-to-date `main` checkout. You need:

- push access to `main` and an authenticated GitHub CLI (`gh auth status`);
- Node.js as pinned in `.nvmrc`, with dependencies installed (`npm ci --ignore-scripts --no-audit --no-fund`);
- the checks for anything in the release to pass: `npm run check:md`, plus `npm run check:agents` when the release
  includes tooling, agent-asset, or docs contract changes.

## 1. Choose the version

Releases follow SemVer with a leading `v`: `vMAJOR.MINOR.PATCH`.

- `major`: breaking changes.
- `minor`: backwards-compatible features.
- `patch`: backwards-compatible fixes.

The helper compares existing stable `vX.Y.Z` remote tags and starts from `v0.0.0` when none exist, so the first minor
bump produces `v0.1.0`. Prerelease tags are not used as the base for the next stable version. The first release has not
been cut yet; do not create it until it is explicitly approved.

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

## 4. Watch the Release workflow

Pushing the tag runs [`.github/workflows/release.yml`](../.github/workflows/release.yml):

1. It validates the tag as strict SemVer (`vMAJOR.MINOR.PATCH`, with optional `-PRERELEASE` and `+BUILD` suffixes).
2. It marks tags with a `-` suffix (for example `v0.2.0-rc.1`) as prereleases.
3. It creates the GitHub Release named after the tag with generated release notes.

Check the run with `gh run list --workflow release.yml` or in the repository's Actions tab.

## Failure and recovery

- If the helper stops before pushing, fix the reported problem and rerun; no tag was created.
- If the tag push or workflow fails, rerun the workflow or fix the workflow and push a corrected new tag from `main`.
- Never move, reuse, or delete a published tag. If a tag is wrong, bump to the next version.

## Forks

The release workflow is guarded to `shiv-source/golang-skills`, so forks cannot publish releases. Read-only Markdown
checks and pull-request labeling still run in forks.
