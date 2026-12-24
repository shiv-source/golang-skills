#!/usr/bin/env bash
# Repository quality gate. Run from anywhere; it changes directory to the root.
set -euo pipefail
cd "$(dirname "$0")/.."

fail() { printf 'verify: %s\n' "$*" >&2; exit 1; }

# Golang reference shape. Bump these when a task adds or retires references.
GOLANG_TOP_LEVEL=22

# --- Structure ---------------------------------------------------------------
for name in golang golang-echo golang-cobra; do
  test -f "skills/$name/SKILL.md" || fail "missing skills/$name/SKILL.md"
done
test ! -e skills/golang/references/echo || fail "Echo tree must live in golang-echo"
test ! -e skills/golang/references/cobra || fail "Cobra tree must live in golang-cobra"
test "$(find skills/golang/references -maxdepth 1 -name '*.md' | wc -l | tr -d ' ')" = "$GOLANG_TOP_LEVEL" \
  || fail "golang must ship $GOLANG_TOP_LEVEL top-level references"
test "$(ls skills/golang/references/catalog/*.md | wc -l | tr -d ' ')" = "6" \
  || fail "golang must ship 6 catalog files"
test ! -e skills/golang-echo/references/go-baseline.md \
  || fail "golang-echo must use the companion golang skill, not go-baseline.md"
test ! -e skills/golang-echo/references/echo \
  || fail "Echo references must stay flat"
test -z "$(find skills/golang-echo/references -mindepth 1 -type d)" \
  || fail "golang-echo references must be flat"
test "$(find skills/golang-echo/references -maxdepth 1 -name '*.md' | wc -l | tr -d ' ')" = "13" \
  || fail "golang-echo must ship exactly 13 flat references"
for f in architecture.md routing.md requests.md responses-and-errors.md response-envelope.md templates.md cookies.md middleware.md redirect.md auto-tls.md gzip.md operations.md testing.md; do
  test -f "skills/golang-echo/references/$f" || fail "missing golang-echo reference: $f"
done
grep -q '`golang` skill' skills/golang-echo/SKILL.md \
  || fail "golang-echo must reference the companion golang skill"
if grep -RqiE '\bSSE\b|server-sent events|websocket' skills/golang-echo; then
  fail "SSE/WebSocket content must stay out of golang-echo"
fi
test ! -e skills/golang-cobra/references/go-baseline.md \
  || fail "golang-cobra must use the companion golang skill, not go-baseline.md"
test ! -e skills/golang-cobra/references/cobra || fail "Cobra references must stay flat"
test -z "$(find skills/golang-cobra/references -mindepth 1 -type d)" \
  || fail "golang-cobra references must be flat"
test "$(find skills/golang-cobra/references -maxdepth 1 -name '*.md' | wc -l | tr -d ' ')" = "5" \
  || fail "golang-cobra must ship exactly 5 flat references"
for f in commands.md flags-and-config.md completion-and-docs.md testing.md cli-ux.md; do
  test -f "skills/golang-cobra/references/$f" || fail "missing golang-cobra reference: $f"
done
grep -q '`golang` skill' skills/golang-cobra/SKILL.md \
  || fail "golang-cobra must reference the companion golang skill"

# --- Routing -----------------------------------------------------------------
for f in skills/*/SKILL.md; do
  grep -q '^## Route the task' "$f" || fail "no route table: $f"
done
python3 - <<'PY' || fail "unrouted reference"
import pathlib, sys
bad = []
for skill in pathlib.Path('skills').iterdir():
    if not skill.is_dir():
        continue
    text = (skill / 'SKILL.md').read_text()
    refs = skill / 'references'
    # A tree router is an index.md with at least one sibling .md in its directory.
    routers = {}
    if refs.is_dir():
        for tree in refs.iterdir():
            if tree.is_dir() and (tree / 'index.md').is_file():
                if any(p.name != 'index.md' for p in tree.glob('*.md')):
                    routers[tree] = (tree / 'index.md').read_text()
    for ref in sorted(refs.rglob('*.md')) if refs.is_dir() else []:
        if 'catalog' in ref.parts:
            continue  # routed as a group by the catalog map
        rel = ref.relative_to(skill).as_posix()
        tree = ref.parent if ref.parent in routers else None
        if tree:
            if ref.name == 'index.md':
                # A router index is routed by its exact path, never by a bare name.
                if rel not in text:
                    bad.append(f'{skill.name}: {rel} not named in SKILL.md')
            else:
                # Reachable through the tree router, not named directly by SKILL.md.
                index_text = routers[tree]
                if rel not in index_text and ref.name not in index_text:
                    bad.append(f'{ref}: not named in {tree.name}/index.md')
                # SKILL.md routes only to the tree index, never to a subfile path.
                if f'{tree.relative_to(skill).as_posix()}/{ref.name}' in text:
                    bad.append(f'{skill.name}/SKILL.md: names tree subfile {rel}')
            continue
        if rel not in text and ref.name not in text:
            bad.append(f'{skill.name}: {rel}')
if bad:
    print('\n'.join(bad))
    sys.exit(1)
PY

# --- Budgets and reference contract ------------------------------------------
chars() {
  python3 -c 'import pathlib, sys; print(len(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")))' "$1"
}

for f in skills/*/SKILL.md; do
  n=$(chars "$f")
  test "$n" -ge 7000 || fail "SKILL.md too small: $f ($n)"
  test "$n" -le 9500 || fail "SKILL.md too large: $f ($n)"
  python3 - "$f" <<'PY' || fail "frontmatter: $f"
import pathlib, re, sys
p = pathlib.Path(sys.argv[1])
t = p.read_text()
if not t.startswith("---\n"):
    raise SystemExit(1)
block = t.split("---\n", 2)[1]
name = re.search(r"^name: (.+)$", block, re.M)
desc = re.search(r"^description: (.+)$", block, re.M)
if not name or name.group(1).strip() != p.parent.name:
    raise SystemExit(1)
if not desc or not desc.group(1).startswith("Use when"):
    raise SystemExit(1)
if len(desc.group(1)) > 1024:
    raise SystemExit(1)
PY
done

while IFS= read -r f; do
  n=$(chars "$f")
  case "$f" in
    */catalog/*) lo=1500; hi=3500 ;;
    */index.md)
      # A router index has at least one sibling .md in the same directory.
      siblings=$(find "$(dirname "$f")" -maxdepth 1 -name '*.md' ! -name 'index.md' | wc -l | tr -d ' ')
      if [ "$siblings" -gt 0 ]; then lo=1500; hi=3500; else lo=3500; hi=9000; fi
      ;;
    *)           lo=3500; hi=9000 ;;
  esac
  test "$n" -ge "$lo" || fail "reference too small: $f ($n)"
  test "$n" -le "$hi" || fail "reference too large: $f ($n)"
  grep -q '^## Read this when' "$f" || fail "no Read this when: $f"
  grep -q '^\*\*Version:\*\*' "$f" || fail "no Version: $f"
  grep -q '^## Sources' "$f" || fail "no Sources: $f"
done < <(find skills -path '*/references/*.md' | sort)

# --- Tree pointers -----------------------------------------------------------
# A tree file names a top-level reference with ../; a sibling stays bare.
python3 - <<'PY' || fail "tree pointer"
import pathlib, re, sys
bad = []
for skill in pathlib.Path('skills').iterdir():
    if not skill.is_dir():
        continue
    refs = skill / 'references'
    if not refs.is_dir():
        continue
    top = {p.name for p in refs.glob('*.md')}
    for tree in sorted(p for p in refs.iterdir() if p.is_dir()):
        files = sorted(tree.glob('*.md'))
        if not files:
            continue
        local = {p.name for p in files}
        for md in files:
            text = re.sub(r'```.*?```', '', md.read_text(), flags=re.S)
            for token in re.findall(r'`([^`\s]+\.md(?:#[^`\s]+)?)`', text):
                target, _, _anchor = token.partition('#')
                if '/' in target:
                    if target.startswith('../') and not (md.parent / target).resolve().exists():
                        bad.append(f'{md}: `{token}` does not resolve')
                    continue
                if target == 'SKILL.md':
                    if not (md.parent / '..' / '..' / target).resolve().exists():
                        bad.append(f'{md}: `{token}` does not resolve from the tree')
                    continue
                if target == 'AGENTS.md':
                    if not pathlib.Path('AGENTS.md').resolve().exists():
                        bad.append(f'{md}: `{token}` does not resolve at the repo root')
                    continue
                if target in local:
                    continue
                if target in top:
                    bad.append(f'{md}: `{token}` must be `../{token}`')
if bad:
    print('\n'.join(bad))
    sys.exit(1)
print('tree pointers: ok')
PY

# --- Echo reference contract -------------------------------------------------
python3 - <<'PY' || fail "echo reference contract"
import pathlib, re, sys
root = pathlib.Path('skills/golang-echo/references')
files = sorted(root.glob('*.md')) if root.is_dir() else []
req = [
    ('## Read this when', re.compile(r'^## Read this when\b')),
    ('**Version:**', re.compile(r'^\*\*Version:\*\*')),
    ('## Hard rules', re.compile(r'^## Hard rules\b')),
    ('## Bad to good', re.compile(r'^## Bad to good\b')),
    ('## Checklist or ## Verify', re.compile(r'^## (Checklist|Verify)\b')),
    ('## Sources', re.compile(r'^## Sources\b')),
]
bad = []
for p in files:
    text = re.sub(r'```.*?```', '', p.read_text(), flags=re.S)
    lines = text.splitlines()
    pos = []
    for label, pat in req:
        hit = next((i for i, line in enumerate(lines) if pat.match(line)), -1)
        if hit < 0:
            bad.append(f'{p}: missing {label}')
            break
        pos.append(hit)
    else:
        if pos != sorted(pos):
            bad.append(f'{p}: headings out of order')
        elif any(line.startswith('## ') for line in lines[pos[-1] + 1:]):
            bad.append(f'{p}: ## Sources is not last')
if bad:
    print('\n'.join(bad))
    sys.exit(1)
print(f'echo contract: ok ({len(files)} files)')
PY

# --- Echo flat shape and budgets ---------------------------------------------
while IFS= read -r f; do
  n=$(chars "$f")
  test "$n" -ge 3500 || fail "echo reference too small: $f ($n)"
  test "$n" -le 9000 || fail "echo reference too large: $f ($n)"
done < <(find skills/golang-echo/references -maxdepth 1 -name '*.md' | sort)

# --- Echo v4 scan ------------------------------------------------------------
python3 - <<'PY' || fail "echo v4 API outside the marked table"
import pathlib, re, sys
root = pathlib.Path('skills/golang-echo/references')
targets = [pathlib.Path('skills/golang-echo/SKILL.md')] + sorted(root.glob('*.md'))
marker_owner = pathlib.Path('skills/golang-echo/SKILL.md')
patterns = [
    r'(^|[^*])echo\.Context([^A-Za-z]|$)',
    r'middleware\.Logger\b',
    r'middleware\.Timeout\b',
    r'middleware\.JWT\b',
    r'middleware\.LoggerWithConfig\b',
    r'middleware\.TimeoutWithConfig\b',
    r'e\.Routes\(\)',
    r'c\.FormParam',
    r'StartAutoTLS',
    r'e\.StartTLS',
    r'e\.StartH2Server',
    r'c\.Response\(\)\.Committed',
]
bad = []
marker = re.compile(r'<!-- v4-do-not-write:start -->.*?<!-- v4-do-not-write:end -->', re.S)
for p in targets:
    text = p.read_text()
    if p == marker_owner:
        found = marker.search(text)
        if not found:
            bad.append(f'{p}: missing v4-do-not-write marker')
            continue
        text = text[:found.start()] + text[found.end():]
    for pat in patterns:
        for hit in re.finditer(pat, text):
            line = text.count('\n', 0, hit.start()) + 1
            bad.append(f'{p}:{line}: v4 API `{hit.group(0).strip()}`')
if bad:
    print('\n'.join(bad))
    sys.exit(1)
print('echo v4 scan: ok')
PY

# --- Anchors -----------------------------------------------------------------
# Relative `path.md#anchor` links from the golang skill must name a real heading.
python3 - <<'PY' || fail "broken anchors"
import pathlib, re, sys
def slug(heading):
    text = heading.strip().lower().replace('`', '')
    text = re.sub(r'[^\w\- ]', '', text)
    return text.replace(' ', '-')
def headings(p):
    body = re.sub(r'```.*?```', '', p.read_text(), flags=re.S)
    return {slug(m.group(1)) for m in re.finditer(r'^#{1,6}\s+(.*)$', body, re.M)}
bad = []
count = 0
for p in sorted(pathlib.Path('skills').rglob('*.md')):
    body = re.sub(r'```.*?```', '', p.read_text(), flags=re.S)
    links = set(re.findall(r'`([^`\s]+\.md#[^`\s]+)`', body)
                + re.findall(r'\]\(([^)\s]+\.md#[^)\s]+)\)', body))
    for link in links:
        path, _, anchor = link.partition('#')
        if not path or path.startswith(('http:', 'https:', 'mailto:')):
            continue
        target = (p.parent / path).resolve()
        if not target.exists():
            target = (p.parent / 'references' / path).resolve()
        if not target.exists():
            bad.append(f'{p}: `{link}` does not resolve')
            continue
        count += 1
        if anchor not in headings(target):
            bad.append(f'{p}: `{link}` anchor does not exist')
if bad:
    print('\n'.join(bad))
    sys.exit(1)
print(f'anchors ok: {count} links')
PY

# --- Links -------------------------------------------------------------------
python3 - <<'PY' || fail "broken links"
import pathlib, re, sys
roots = [pathlib.Path('README.md'), pathlib.Path('AGENTS.md'), pathlib.Path('docs')]
files = []
for root in roots:
    files.extend([root] if root.is_file() else sorted(root.rglob('*.md')))
files.extend(sorted(pathlib.Path('skills').rglob('*.md')))
bad = []
for p in files:
    text = re.sub(r'```.*?```', '', p.read_text(), flags=re.S)
    for link in re.findall(r'\]\(([^)\s]+)\)', text):
        if link.startswith(('http:', 'https:', '#', 'mailto:')):
            continue
        target = (p.parent / link.split('#')[0]).resolve()
        if not target.exists():
            bad.append((str(p), link))
if bad:
    print('missing links:', bad)
    sys.exit(1)
print(f'links ok: {len(files)} files')
PY

# --- Portability: each skill installs alone ----------------------------------
for skill_dir in skills/*; do
  skill=$(basename "$skill_dir")
  tmp=$(mktemp -d)
  mkdir -p "$tmp/.agents/skills"
  cp -R "$skill_dir" "$tmp/.agents/skills/$skill"
  python3 - "$tmp" "$skill" <<'PY' || { rm -rf "$tmp"; fail "$skill does not install alone"; }
import pathlib, re, sys
root, skill = pathlib.Path(sys.argv[1]), sys.argv[2]
p = root / f'.agents/skills/{skill}/SKILL.md'
t = re.sub(r'```.*?```', '', p.read_text(), flags=re.S)
for link in re.findall(r'\]\(([^)\s]+)\)', t):
    if link.startswith(('http:', 'https:', '#', 'mailto:')):
        continue
    if not (p.parent / link.split('#')[0]).resolve().exists():
        print(f'{skill} alone missing:', link)
        sys.exit(1)
print(f'{skill} alone: links resolve')
PY
  rm -rf "$tmp"
done

# --- Git hygiene -------------------------------------------------------------
git diff --check
printf 'verify: pass\n'
