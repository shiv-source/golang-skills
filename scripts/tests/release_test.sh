#!/usr/bin/env bash
# Regression checks for scripts/release.sh, Makefile targets, and release workflow SemVer validation.

set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/golang-skills-release.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT

fail() {
  printf 'release_test: %s\n' "$*" >&2
  exit 1
}

expect_fail() {
  local log="$1"
  shift
  if "$@" >"$log" 2>&1; then
    fail "expected failure: $*"
  fi
}

REAL_GIT="$(command -v git)"
command -v make >/dev/null 2>&1 || fail "make is required"

# Copy the real Makefile and helper so tests exercise the shipped interfaces without touching the repo.
mkdir -p "$TMP/bin" "$TMP/work/scripts"
cp "$ROOT/Makefile" "$TMP/work/Makefile"
cp "$ROOT/scripts/release.sh" "$TMP/work/scripts/release.sh"

# Stub gh so tests need no network/auth; FAKE_TAGS_FILE stands in for GitHub's tag listing API.
cat >"$TMP/bin/gh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
case "${1:-}" in
  auth) [ "${FAKE_GH_AUTH:-1}" = 1 ] && exit 0 || exit 1 ;;
  repo) printf 'test/repo\n' ;;
  api) cat "${FAKE_TAGS_FILE:-/dev/null}" ;;
  *) echo "unexpected gh arguments: $*" >&2; exit 1 ;;
esac
EOF
chmod +x "$TMP/bin/gh"

export FAKE_TAGS_FILE="$TMP/tags.txt"
: >"$FAKE_TAGS_FILE"

# Use a local bare origin so tag creation, push, and remote checks are real git operations.
git init --quiet --bare "$TMP/origin.git"
git init --quiet --initial-branch=main "$TMP/work"
cd "$TMP/work"
git config user.name Test
git config user.email test@example.com
printf 'hello\n' >README.md
git add Makefile README.md scripts/release.sh
git commit --quiet -m "init"
git remote add origin "$TMP/origin.git"
git push --quiet -u origin main
export PATH="$TMP/bin:$PATH"

# Makefile interface and argument-validation checks, including injection safety.
make help >"$TMP/help.log"
grep -q 'Release' "$TMP/help.log" || fail "make help missing release section"
grep -q 'release-dry-run' "$TMP/help.log" || fail "make help missing release-dry-run"

expect_fail "$TMP/missing-bump.log" make release
grep -q 'BUMP is required' "$TMP/missing-bump.log" || fail "missing BUMP error not reported"

PWNED="$TMP/pwned"
expect_fail "$TMP/injection.log" make release "BUMP=minor\"; touch $PWNED; \""
[ ! -e "$PWNED" ] || fail "Makefile BUMP injection executed"

out="$(make release-dry-run BUMP=minor)"
printf '%s\n' "$out" | grep -q 'Next tag: v0.1.0 (minor)' || fail "first dry-run tag mismatch"

if "$TMP/work/scripts/release.sh" bogus >"$TMP/bogus.log" 2>&1; then
  fail "invalid bump argument should fail"
fi

# First release from empty tag history must be v0.1.0 and an annotated tag.
make release-minor >/dev/null 2>&1
git ls-remote --tags --refs origin refs/tags/v0.1.0 | grep -q 'refs/tags/v0.1.0$' ||
  fail "v0.1.0 was not pushed"
git cat-file -t "$(git rev-parse refs/tags/v0.1.0)" | grep -qx tag || fail "v0.1.0 is not annotated"

printf 'v0.1.0\n' >"$FAKE_TAGS_FILE"
out="$(make release-dry-run BUMP=patch)"
printf '%s\n' "$out" | grep -q 'Next tag: v0.1.1 (patch)' || fail "patch bump mismatch"

# SemVer arithmetic ignores prerelease/build/invalid tags and sorts version components numerically.
printf '%s\n' v0.1.0 v0.1.0-rc.1 v01.2.3 v1.2 >"$FAKE_TAGS_FILE"
out="$(./scripts/release.sh patch --dry-run)"
printf '%s\n' "$out" | grep -q 'Next tag: v0.1.1 (patch)' || fail "patch bump mismatch"
out="$(./scripts/release.sh minor --dry-run)"
printf '%s\n' "$out" | grep -q 'Next tag: v0.2.0 (minor)' || fail "minor bump mismatch"
out="$(./scripts/release.sh major --dry-run)"
printf '%s\n' "$out" | grep -q 'Next tag: v1.0.0 (major)' || fail "major bump mismatch"

printf '%s\n' v0.1.0 v0.9.10 v0.10.2 v2.0.0 >"$FAKE_TAGS_FILE"
out="$(./scripts/release.sh patch --dry-run)"
printf '%s\n' "$out" | grep -q 'Next tag: v2.0.1 (patch)' || fail "numeric version ordering mismatch"

# Refuse tags unless on clean, synced main.
git switch --quiet -c other
expect_fail "$TMP/non-main.log" ./scripts/release.sh patch --dry-run
git switch --quiet main
printf 'dirty\n' >>README.md
expect_fail "$TMP/dirty.log" ./scripts/release.sh patch --dry-run
git checkout -- README.md

# Refuse existing local/remote tags and unauthenticated gh sessions.
printf 'v0.1.0\n' >"$FAKE_TAGS_FILE"
git tag -a v0.1.1 -m local
expect_fail "$TMP/local-tag.log" ./scripts/release.sh patch --dry-run
git tag -d v0.1.1 >/dev/null

git tag -a v0.1.1 -m remote-candidate
git push --quiet origin refs/tags/v0.1.1
git tag -d v0.1.1 >/dev/null
expect_fail "$TMP/remote-tag.log" ./scripts/release.sh patch --dry-run

expect_fail "$TMP/auth.log" env FAKE_GH_AUTH=0 ./scripts/release.sh patch --dry-run

# Detect local/remote divergence before computing or pushing a tag.
git commit --quiet --allow-empty -m ahead
expect_fail "$TMP/ahead.log" ./scripts/release.sh patch --dry-run
grep -q 'local main and origin/main differ; sync (pull/push) first' "$TMP/ahead.log" ||
  fail "sync error wording mismatch"
git reset --quiet --hard origin/main

# Simulate a failed git ls-remote; the guard must report it instead of treating the tag as absent.
cat >"$TMP/bin/git" <<EOF
#!/usr/bin/env bash
if [ "\${1:-}" = "ls-remote" ]; then exit 128; fi
exec "$REAL_GIT" "\$@"
EOF
chmod +x "$TMP/bin/git"
expect_fail "$TMP/ls-remote.log" ./scripts/release.sh patch --dry-run
grep -q 'failed to check whether tag v0.1.1 exists on origin' "$TMP/ls-remote.log" ||
  fail "ls-remote failure guard did not report"
rm "$TMP/bin/git"

# Extract the workflow's Bash SemVer regex and pin accepted/rejected tag cases.
regex_line="$(grep -F -m1 "if [[ ! \"\$TAG\" =~ " "$ROOT/.github/workflows/release.yml")" ||
  fail "release workflow SemVer validation line not found"
regex="${regex_line#* =~ }"
regex="${regex% ]]; then}"
[ -n "$regex" ] || fail "release workflow SemVer regex not found"
for tag in v0.1.0 v1.2.3-rc.1 v0.2.0-rc.1+build.5 v1.2.3+build.1; do
  if [[ ! "$tag" =~ $regex ]]; then
    fail "workflow regex rejected $tag"
  fi
done
for tag in v01.2.3 v1.2 v1.2.3- v1.2.3-01 1.2.3; do
  if [[ "$tag" =~ $regex ]]; then
    fail "workflow regex accepted $tag"
  fi
done

printf 'release_test: PASS\n'
