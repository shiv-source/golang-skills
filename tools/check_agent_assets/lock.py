"""skills-lock.json schema, provenance, and pinned-commit checks."""

from __future__ import annotations

import re
from pathlib import Path

from .constants import REQUIRED_SKILLS
from .hashing import computed_skill_hash
from .models import Finding

LOCK_VERSION = 2
LOCK_SOURCE = "obra/superpowers"
LOCK_SOURCE_TYPE = "github"
LOCK_TOP_LEVEL_KEYS = frozenset({"version", "skills"})
LOCK_ENTRY_KEYS = frozenset(
    {"source", "sourceType", "commit", "ref", "skillPath", "computedHash"}
)
HEX40_RE = re.compile(r"^[0-9a-f]{40}$")
HEX64_RE = re.compile(r"^[0-9a-f]{64}$")
PINNED_COMMIT_DOCS = (".agents/skills/README.md", "docs/agent-teams.md")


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
        findings.append(
            Finding(lock_rel, "skills-lock", "must contain a skills object")
        )
        return findings
    extra_entries = sorted(set(entries) - set(REQUIRED_SKILLS))
    if extra_entries:
        findings.append(
            Finding(
                lock_rel,
                "skills-lock",
                f"unexpected skill entries: {', '.join(extra_entries)}",
            )
        )
    for name in REQUIRED_SKILLS:
        if name not in entries:
            findings.append(
                Finding(lock_rel, "skills-lock", f"missing entry for {name!r}")
            )
            continue
        entry = entries[name]
        if not isinstance(entry, dict):
            findings.append(
                Finding(
                    lock_rel,
                    "skills-lock",
                    f"entry for {name!r} must be an object",
                )
            )
            continue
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
        if "source" in entry and entry["source"] != LOCK_SOURCE:
            findings.append(
                Finding(
                    lock_rel,
                    "skills-lock",
                    f"{name!r} source must be 'obra/superpowers'",
                )
            )
        if "sourceType" in entry and entry["sourceType"] != LOCK_SOURCE_TYPE:
            findings.append(
                Finding(
                    lock_rel,
                    "skills-lock",
                    f"{name!r} sourceType must be 'github'",
                )
            )
        if "commit" in entry:
            commit = entry["commit"]
            if not isinstance(commit, str) or HEX40_RE.fullmatch(commit) is None:
                findings.append(
                    Finding(
                        lock_rel,
                        "skills-lock",
                        f"{name!r} must pin a full 40-hex commit SHA",
                    )
                )
        if "ref" in entry and "commit" in entry and entry["ref"] != entry["commit"]:
            findings.append(
                Finding(
                    lock_rel,
                    "skills-lock",
                    f"{name!r} ref must equal commit",
                )
            )
        expected_path = f"skills/{name}/SKILL.md"
        if "skillPath" in entry and entry["skillPath"] != expected_path:
            findings.append(
                Finding(
                    lock_rel,
                    "skills-lock",
                    f"{name!r} skillPath must be {expected_path!r}",
                )
            )
        if "computedHash" in entry:
            computed_hash = entry["computedHash"]
            if (
                not isinstance(computed_hash, str)
                or HEX64_RE.fullmatch(computed_hash) is None
            ):
                findings.append(
                    Finding(
                        lock_rel,
                        "skills-lock",
                        f"{name!r} computedHash must be a full 64-hex string",
                    )
                )
            elif (base / name).is_dir():
                actual_hash = computed_skill_hash(base / name)
                if actual_hash != computed_hash:
                    findings.append(
                        Finding(
                            lock_rel,
                            "skills-lock",
                            f"{name!r} content does not match computedHash",
                        )
                    )
    valid_commits: set[str] = set()
    for entry in entries.values():
        if not isinstance(entry, dict):
            continue
        commit = entry.get("commit")
        if isinstance(commit, str) and HEX40_RE.fullmatch(commit) is not None:
            valid_commits.add(commit)
    if len(valid_commits) > 1:
        findings.append(
            Finding(
                lock_rel,
                "skills-lock",
                "all entries must pin the same commit",
            )
        )
    required_commits_ok = all(
        isinstance(entries.get(name), dict)
        and isinstance(entries[name].get("commit"), str)
        and HEX40_RE.fullmatch(entries[name]["commit"]) is not None
        for name in REQUIRED_SKILLS
    )
    if required_commits_ok and len(valid_commits) == 1:
        pinned = next(iter(valid_commits))
        for doc_rel in PINNED_COMMIT_DOCS:
            doc_path = root / doc_rel
            if not doc_path.is_file():
                findings.append(
                    Finding(
                        doc_rel,
                        "skills-lock",
                        "unable to verify pinned commit: missing file",
                    )
                )
                continue
            try:
                doc_text = doc_path.read_text(encoding="utf-8")
            except OSError:
                findings.append(
                    Finding(
                        doc_rel,
                        "skills-lock",
                        "unable to verify pinned commit: missing file",
                    )
                )
                continue
            if pinned not in doc_text:
                findings.append(
                    Finding(
                        doc_rel,
                        "skills-lock",
                        f"pinned commit {pinned} is not recorded",
                    )
                )
    return findings
