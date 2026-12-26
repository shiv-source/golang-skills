"""Validate and finalize a vendored-skill refresh in the working tree."""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

LOCK_REL = "skills-lock.json"
PINNED_COMMIT_DOCS = (".agents/skills/README.md", "docs/agent-teams.md")
REQUIRED_SKILLS = (
    "brainstorming",
    "receiving-code-review",
    "verification-before-completion",
    "writing-plans",
)
SKILLS_DIR_REL = ".agents/skills/"
ALLOWED_PATHS = frozenset(
    {
        LOCK_REL,
        f"{SKILLS_DIR_REL}LICENSE",
        f"{SKILLS_DIR_REL}README.md",
        "docs/agent-teams.md",
    }
)
LOCK_VERSION = 2
HEX40_RE = re.compile(r"^[0-9a-f]{40}$")


class RefreshError(Exception):
    """Raised when refresh output is unsafe or inconsistent."""


def _validate_sha(value: object, label: str) -> str:
    if not isinstance(value, str) or HEX40_RE.fullmatch(value) is None:
        raise RefreshError(f"{label} must be a full 40-hex commit SHA")
    return value


def load_lock(root: Path) -> object:
    path = root / LOCK_REL
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except OSError as exc:
        raise RefreshError(f"unable to read {LOCK_REL}: {exc}") from exc
    except json.JSONDecodeError as exc:
        raise RefreshError(f"{LOCK_REL} is not valid JSON: {exc}") from exc


def shared_commit(lock: object) -> str:
    if not isinstance(lock, dict):
        raise RefreshError(f"{LOCK_REL} must be a JSON object")
    version = lock.get("version")
    if type(version) is not int or version != LOCK_VERSION:
        raise RefreshError(f"{LOCK_REL} version must be {LOCK_VERSION}")
    entries = lock.get("skills")
    if not isinstance(entries, dict):
        raise RefreshError(f"{LOCK_REL} must contain a skills object")
    missing = sorted(set(REQUIRED_SKILLS) - set(entries))
    extra = sorted(set(entries) - set(REQUIRED_SKILLS))
    if missing or extra:
        details: list[str] = []
        if missing:
            details.append("missing: " + ", ".join(missing))
        if extra:
            details.append("unexpected: " + ", ".join(extra))
        raise RefreshError(
            f"{LOCK_REL} must contain exactly the vendored skills "
            f"({'; '.join(details)})"
        )
    commits: set[str] = set()
    for name in REQUIRED_SKILLS:
        entry = entries[name]
        if not isinstance(entry, dict):
            raise RefreshError(f"{LOCK_REL} entry for {name!r} must be an object")
        commits.add(
            _validate_sha(entry.get("commit"), f"{LOCK_REL} {name!r} commit")
        )
    if len(commits) != 1:
        raise RefreshError(f"{LOCK_REL} entries must all pin the same commit")
    return next(iter(commits))


def is_allowed_change(path: str) -> bool:
    if path in ALLOWED_PATHS:
        return True
    if not path.startswith(SKILLS_DIR_REL):
        return False
    skill, sep, child = path[len(SKILLS_DIR_REL) :].partition("/")
    return sep == "/" and bool(child) and skill in REQUIRED_SKILLS


def parse_porcelain_z(data: bytes) -> list[str]:
    paths: list[str] = []
    tokens = data.split(b"\0")
    if tokens and tokens[-1] == b"":
        tokens.pop()
    index = 0
    while index < len(tokens):
        record = tokens[index]
        index += 1
        if len(record) < 4 or record[2:3] != b" ":
            raise RefreshError(f"unexpected git status record: {record!r}")
        status = record[:2]
        paths.append(record[3:].decode("utf-8", "surrogateescape"))
        if b"R" in status or b"C" in status:
            if index >= len(tokens):
                raise RefreshError(
                    "git status rename record is missing its source path"
                )
            paths.append(tokens[index].decode("utf-8", "surrogateescape"))
            index += 1
    return paths


def git_changed_paths(root: Path) -> list[str]:
    try:
        result = subprocess.run(
            ["git", "status", "--porcelain=v1", "-z"],
            cwd=root,
            check=False,
            capture_output=True,
        )
    except OSError as exc:
        raise RefreshError(f"unable to run git status: {exc}") from exc
    if result.returncode != 0:
        message = result.stderr.decode("utf-8", "replace").strip()
        raise RefreshError(f"git status failed: {message or result.returncode}")
    return parse_porcelain_z(result.stdout)


def check_changed_paths(paths: list[str]) -> None:
    unexpected = sorted({path for path in paths if not is_allowed_change(path)})
    if unexpected:
        raise RefreshError(f"unexpected changed paths: {', '.join(unexpected)}")


def sync_pinned_commit(root: Path, old: str, new: str) -> None:
    _validate_sha(old, "old commit")
    _validate_sha(new, "new commit")
    if old == new:
        raise RefreshError("old and new commits must differ")
    updates: list[tuple[Path, str]] = []
    for doc_rel in PINNED_COMMIT_DOCS:
        path = root / doc_rel
        try:
            text = path.read_text(encoding="utf-8")
        except OSError as exc:
            raise RefreshError(f"unable to read {doc_rel}: {exc}") from exc
        if old not in text:
            raise RefreshError(f"{doc_rel} does not record pinned commit {old}")
        updates.append((path, text.replace(old, new)))
    for path, text in updates:
        path.write_text(text, encoding="utf-8")


def finalize(root: Path, old: str) -> str:
    _validate_sha(old, "old commit")
    new = shared_commit(load_lock(root))
    if new == old:
        raise RefreshError(f"{LOCK_REL} still pins {old}; nothing to finalize")
    check_changed_paths(git_changed_paths(root))
    sync_pinned_commit(root, old, new)
    return new
