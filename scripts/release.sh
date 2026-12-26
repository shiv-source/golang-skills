#!/usr/bin/env bash
# Create and push the next SemVer release tag from main.
# Pushing the tag triggers .github/workflows/release.yml to publish the GitHub Release.

set -Eeuo pipefail

usage() {
  cat <<'EOF'
Usage: scripts/release.sh <major|minor|patch> [--dry-run]

Create and push the next SemVer tag (vMAJOR.MINOR.PATCH) from main.
Existing remote vX.Y.Z tags are compared; the first tag starts from v0.0.0.

Arguments:
  major|minor|patch  Version component to bump.

Options:
  --dry-run          Print the computed tag without creating or pushing it.
  -h, --help         Show this help.
EOF
}

die() {
  printf 'release: %s\n' "$*" >&2
  exit 1
}

bump=""
dry_run=0

# Parse one required bump argument plus optional --dry-run; reject unknown or duplicate bump values.
while [ "$#" -gt 0 ]; do
  case "$1" in
    -h|--help)
      usage
      exit 0
      ;;
    --dry-run)
      dry_run=1
      ;;
    major|minor|patch)
      [ -z "$bump" ] || die "only one version component may be given"
      bump="$1"
      ;;
    *)
      die "unknown argument: $1 (try --help)"
      ;;
  esac
  shift
done

[ -n "$bump" ] || {
  usage >&2
  exit 2
}

# Preflight: required tooling, an authenticated gh session, and a disposable-safe checkout.
command -v git >/dev/null 2>&1 || die "git is required"
command -v gh >/dev/null 2>&1 || die "gh is required"

git rev-parse --is-inside-work-tree >/dev/null 2>&1 || die "run from inside the git repository"
gh auth status >/dev/null 2>&1 || die "GitHub CLI is not authenticated; run 'gh auth login'"

# Releases must be cut from a clean main branch, never a detached HEAD or feature branch.
branch="$(git symbolic-ref --quiet --short HEAD)" || die "detached HEAD; checkout main first"
[ "$branch" = "main" ] || die "releases must be tagged from main (current branch: $branch)"

[ -z "$(git status --porcelain=v1)" ] || die "working tree is not clean; commit or stash changes first"

# Tag only the commit already published on origin/main so the release matches reviewed history.
git fetch --quiet origin main || die "failed to fetch origin/main"
local_sha="$(git rev-parse HEAD)"
remote_sha="$(git rev-parse origin/main)"
[ "$local_sha" = "$remote_sha" ] || die "local main and origin/main differ; sync (pull/push) first"

repo="$(gh repo view --json nameWithOwner --jq .nameWithOwner)" ||
  die "failed to determine the GitHub repository"

# Read all remote tags through the authenticated gh API; an API failure must not look like "no tags".
if ! tags_output="$(gh api --paginate "repos/$repo/tags?per_page=100" --jq '.[].name')"; then
  die "failed to list remote tags for $repo"
fi

# Only stable vMAJOR.MINOR.PATCH tags are release bases; ignore prerelease, build, and non-SemVer tags.
semver_tags="$(printf '%s\n' "$tags_output" | grep -E '^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$' || true)"
latest=""
if [ -n "$semver_tags" ]; then
  # Numeric key sort is portable to macOS/BSD sort, which lacks GNU sort's -V.
  latest="$(printf '%s\n' "$semver_tags" | sed 's/^v//' | sort -t. -k1,1n -k2,2n -k3,3n | tail -n 1)"
fi

# With no prior stable tag, start at v0.0.0 so a minor bump yields the first release v0.1.0.
major=0
minor=0
patch=0
if [ -n "$latest" ]; then
  IFS=. read -r major minor patch <<<"$latest"
fi

# Apply the requested SemVer component bump and reset lower components.
case "$bump" in
  major)
    major=$((major + 1))
    minor=0
    patch=0
    ;;
  minor)
    minor=$((minor + 1))
    patch=0
    ;;
  patch)
    patch=$((patch + 1))
    ;;
esac

new_tag="v${major}.${minor}.${patch}"

# Never reuse an existing local or remote tag; check both before mutating anything.
if git show-ref --verify --quiet "refs/tags/$new_tag"; then
  die "tag $new_tag already exists locally"
fi
if ! remote_tag="$(git ls-remote --tags --refs origin "refs/tags/$new_tag")"; then
  die "failed to check whether tag $new_tag exists on origin"
fi
if [ -n "$remote_tag" ]; then
  die "tag $new_tag already exists on origin"
fi

# Print the comparison so the maintainer can verify the bump before pushing.
if [ -n "$latest" ]; then
  printf 'Latest tag: v%s\n' "$latest"
else
  printf 'Latest tag: none (starting at v0.0.0)\n'
fi
printf 'Next tag: %s (%s)\n' "$new_tag" "$bump"

# Dry runs stop before creating a local tag or contacting origin again.
if [ "$dry_run" -eq 1 ]; then
  printf 'Dry run: would create and push annotated tag %s at %s\n' "$new_tag" "$local_sha"
  exit 0
fi

# Create the annotated tag on the verified commit and push only that tag; remove it if the push fails.
git tag -a "$new_tag" -m "Release $new_tag" "$local_sha"
if ! git push origin "refs/tags/$new_tag"; then
  git tag -d "$new_tag" >/dev/null 2>&1 || true
  die "failed to push $new_tag"
fi

printf 'Pushed %s.\n' "$new_tag"
printf 'Workflow: https://github.com/%s/actions/workflows/release.yml\n' "$repo"
printf 'Release:  https://github.com/%s/releases/tag/%s\n' "$repo" "$new_tag"
