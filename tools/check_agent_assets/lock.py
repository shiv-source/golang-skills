"""skills-lock.json schema, provenance, and pinned-commit checks."""

from __future__ import annotations

import json
import re
from pathlib import Path

from .constants import PROJECT_SKILLS
from .hashing import computed_skill_hash
from .models import Finding

LOCK_REL = "skills-lock.json"
LOCK_VERSION = 2
LOCK_TOP_LEVEL_KEYS = frozenset({"version", "skills"})
LOCK_ENTRY_KEYS = frozenset(
    {"source", "sourceType", "commit", "ref", "skillPath", "computedHash"}
)
HEX40_RE = re.compile(r"^[0-9a-f]{40}$")
HEX64_RE = re.compile(r"^[0-9a-f]{64}$")
SKILL_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")
SOURCE_RE = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
SOURCE_TYPE_RE = re.compile(r"^[A-Za-z0-9_-]+$")
PINNED_COMMIT_DOCS = (".agents/skills/README.md", "docs/agent-teams.md")


def load_lock(path: Path) -> tuple[object | None, str | None]:
    """Load a lock file, returning ``(payload, error_message)``."""
    if not path.is_file():
        return None, "missing lock file"
    try:
        return json.loads(path.read_text(encoding="utf-8")), None
    except (OSError, json.JSONDecodeError) as exc:
        return None, f"invalid JSON: {exc}"


def vendored_skill_names(lock: object) -> list[str]:
    """Return safe, non-project skill names listed in the lock."""
    if not isinstance(lock, dict):
        return []
    entries = lock.get("skills")
    if not isinstance(entries, dict):
        return []
    return sorted(
        name
        for name in entries
        if isinstance(name, str)
        and SKILL_NAME_RE.fullmatch(name) is not None
        and name not in PROJECT_SKILLS
    )


def _non_empty_string(value: object) -> bool:
    return isinstance(value, str) and value != ""


def _check_entry_field(
    findings: list[Finding],
    lock_rel: str,
    name: str,
    entry: dict,
) -> None:
    missing_keys = sorted(LOCK_ENTRY_KEYS - set(entry))
    if missing_keys:
        findings.append(
            Finding(
                lock_rel,
                "skills-lock",
                f"{name!r} missing fields: {', '.join(missing_keys)}",
            )
        )
    extra_keys = sorted(set(entry) - LOCK_ENTRY_KEYS)
    if extra_keys:
        findings.append(
            Finding(
                lock_rel,
                "skills-lock",
                f"{name!r} unexpected fields: {', '.join(extra_keys)}",
            )
        )


def _check_entry_metadata(
    findings: list[Finding],
    lock_rel: str,
    name: str,
    entry: dict,
) -> str | None:
    commit: str | None = None
    if "source" in entry:
        source = entry["source"]
        if not _non_empty_string(source):
            message = f"{name!r} source must be a non-empty string"
        elif SOURCE_RE.fullmatch(source) is None:
            message = f"{name!r} source must be a safe owner/repo string"
        else:
            message = None
        if message:
            findings.append(Finding(lock_rel, "skills-lock", message))
    if "sourceType" in entry:
        source_type = entry["sourceType"]
        if not _non_empty_string(source_type):
            message = f"{name!r} sourceType must be a non-empty string"
        elif SOURCE_TYPE_RE.fullmatch(source_type) is None:
            message = f"{name!r} sourceType must be a safe string"
        else:
            message = None
        if message:
            findings.append(Finding(lock_rel, "skills-lock", message))
    if "commit" in entry:
        value = entry["commit"]
        if not isinstance(value, str) or HEX40_RE.fullmatch(value) is None:
            findings.append(
                Finding(
                    lock_rel,
                    "skills-lock",
                    f"{name!r} must pin a full 40-hex commit SHA",
                )
            )
        else:
            commit = value
    if "ref" in entry:
        ref = entry["ref"]
        if not _non_empty_string(ref):
            findings.append(
                Finding(lock_rel, "skills-lock", f"{name!r} ref must be a non-empty string")
            )
        elif commit is not None and ref != commit:
            findings.append(
                Finding(lock_rel, "skills-lock", f"{name!r} ref must equal commit")
            )
    if "skillPath" in entry and not _non_empty_string(entry["skillPath"]):
        findings.append(
            Finding(lock_rel, "skills-lock", f"{name!r} skillPath must be a non-empty string")
        )
    return commit


def _check_entry_hash(
    findings: list[Finding],
    lock_rel: str,
    base: Path,
    name: str,
    entry: dict,
) -> None:
    if "computedHash" not in entry:
        return
    computed_hash = entry["computedHash"]
    if not isinstance(computed_hash, str) or HEX64_RE.fullmatch(computed_hash) is None:
        findings.append(
            Finding(
                lock_rel,
                "skills-lock",
                f"{name!r} computedHash must be a full 64-hex string",
            )
        )
        return
    skill_dir = base / name
    if skill_dir.is_dir():
        actual_hash = computed_skill_hash(skill_dir)
        if actual_hash != computed_hash:
            findings.append(
                Finding(
                    lock_rel,
                    "skills-lock",
                    f"{name!r} content does not match computedHash",
                )
            )


def _check_pinned_docs(
    findings: list[Finding],
    root: Path,
    pinned: str,
) -> None:
    for doc_rel in PINNED_COMMIT_DOCS:
        doc_path = root / doc_rel
        if not doc_path.is_file():
            findings.append(
                Finding(doc_rel, "skills-lock", "unable to verify pinned commit: missing file")
            )
            continue
        try:
            doc_text = doc_path.read_text(encoding="utf-8")
        except OSError:
            findings.append(
                Finding(doc_rel, "skills-lock", "unable to verify pinned commit: missing file")
            )
            continue
        if pinned not in doc_text:
            findings.append(
                Finding(doc_rel, "skills-lock", f"pinned commit {pinned} is not recorded")
            )


def check_lock(root: Path, base: Path, lock_rel: str, lock: object) -> list[Finding]:
    findings: list[Finding] = []
    if not isinstance(lock, dict):
        return [Finding(lock_rel, "skills-lock", "must be a JSON object")]
    version = lock.get("version")
    if type(version) is not int or version != LOCK_VERSION:
        findings.append(Finding(lock_rel, "skills-lock", "version must be 2"))
    extra_top = sorted(set(lock) - LOCK_TOP_LEVEL_KEYS)
    if extra_top:
        findings.append(
            Finding(
                lock_rel,
                "skills-lock",
                f"unexpected top-level keys: {', '.join(extra_top)}",
            )
        )
    entries = lock.get("skills")
    if not isinstance(entries, dict):
        findings.append(Finding(lock_rel, "skills-lock", "must contain a skills object"))
        return findings
    if not entries:
        findings.append(Finding(lock_rel, "skills-lock", "must list at least one vendored skill"))
        return findings
    project_entries = sorted(set(entries) & set(PROJECT_SKILLS))
    if project_entries:
        findings.append(
            Finding(
                lock_rel,
                "skills-lock",
                f"unexpected skill entries: {', '.join(project_entries)}",
            )
        )
    commits: set[str] = set()
    commits_valid = True
    for name in sorted(entries):
        entry = entries[name]
        if not isinstance(name, str) or SKILL_NAME_RE.fullmatch(name) is None:
            findings.append(
                Finding(
                    lock_rel,
                    "skills-lock",
                    f"contains an unsafe skill name: {name!r}",
                )
            )
            commits_valid = False
            continue
        if name in PROJECT_SKILLS:
            commits_valid = False
            continue
        if not isinstance(entry, dict):
            findings.append(
                Finding(
                    lock_rel,
                    "skills-lock",
                    f"entry for {name!r} must be an object",
                )
            )
            commits_valid = False
            continue
        _check_entry_field(findings, lock_rel, name, entry)
        commit = _check_entry_metadata(findings, lock_rel, name, entry)
        if commit is None:
            commits_valid = False
        else:
            commits.add(commit)
        _check_entry_hash(findings, lock_rel, base, name, entry)
    if len(commits) > 1:
        findings.append(
            Finding(lock_rel, "skills-lock", "all entries must pin the same commit")
        )
        commits_valid = False
    if commits_valid and len(commits) == 1:
        _check_pinned_docs(findings, root, next(iter(commits)))
    return findings
