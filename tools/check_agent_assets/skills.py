"""Vendored and project skill directory, provenance, and lock checks."""

from __future__ import annotations

import json
from pathlib import Path

from .constants import PROJECT_SKILLS, PROJECT_SKILL_REFERENCES, REQUIRED_SKILLS
from .frontmatter import _parse_frontmatter, _scalar
from .lock import check_lock
from .models import Finding


def installed_skills(root: Path) -> set[str]:
    directory = root / ".agents/skills"
    if not directory.is_dir():
        return set()
    return {
        path.parent.name
        for path in directory.glob("*/SKILL.md")
        if path.is_file()
    }


def _check_project_skills(base: Path) -> list[Finding]:
    findings: list[Finding] = []
    for name in PROJECT_SKILLS:
        skill_dir = base / name
        skill_file = skill_dir / "SKILL.md"
        rel = f".agents/skills/{name}/SKILL.md"
        if not skill_dir.is_dir():
            findings.append(Finding(rel, "skill-missing", "missing project skill"))
            continue
        if not skill_file.is_file():
            findings.append(Finding(rel, "skill-missing", "missing project skill"))
        else:
            fields, _body = _parse_frontmatter(skill_file.read_text(encoding="utf-8"))
            if fields is None:
                findings.append(
                    Finding(rel, "skill-frontmatter", "missing or invalid frontmatter")
                )
            else:
                if _scalar(fields, "name") != name:
                    findings.append(
                        Finding(rel, "skill-frontmatter", f"name must be {name!r}")
                    )
                description = _scalar(fields, "description")
                if not description.startswith("Use when"):
                    findings.append(
                        Finding(
                            rel,
                            "skill-frontmatter",
                            "description must start with 'Use when'",
                        )
                    )
                elif len(description) > 1024:
                    findings.append(
                        Finding(
                            rel,
                            "skill-frontmatter",
                            "description exceeds 1024 characters",
                        )
                    )
        for reference in PROJECT_SKILL_REFERENCES:
            ref_path = skill_dir / "references" / reference
            if not ref_path.is_file():
                findings.append(
                    Finding(
                        f".agents/skills/{name}/references/{reference}",
                        "skill-reference",
                        "missing required project skill reference",
                    )
                )
    return findings


def check_skills(root: Path) -> list[Finding]:
    base = root / ".agents/skills"
    findings: list[Finding] = []
    if not base.is_dir():
        findings.append(Finding(".agents/skills", "skills-missing", "missing .agents/skills"))
    for name in REQUIRED_SKILLS:
        skill_dir = base / name
        skill_file = skill_dir / "SKILL.md"
        rel = f".agents/skills/{name}/SKILL.md"
        if not skill_file.is_file():
            findings.append(Finding(rel, "skill-missing", "missing vendored skill"))
        else:
            fields, _body = _parse_frontmatter(skill_file.read_text(encoding="utf-8"))
            if fields is None:
                findings.append(
                    Finding(rel, "skill-frontmatter", "missing or invalid frontmatter")
                )
            else:
                if _scalar(fields, "name") != name:
                    findings.append(
                        Finding(rel, "skill-frontmatter", f"name must be {name!r}")
                    )
                if not _scalar(fields, "description"):
                    findings.append(
                        Finding(rel, "skill-frontmatter", "description must not be empty")
                    )
    findings.extend(_check_project_skills(base))
    license_path = base / "LICENSE"
    if not license_path.is_file():
        findings.append(Finding(".agents/skills/LICENSE", "skill-license", "missing LICENSE"))
    else:
        license_text = license_path.read_text(encoding="utf-8")
        if "MIT License" not in license_text or "Jesse Vincent" not in license_text:
            findings.append(
                Finding(
                    ".agents/skills/LICENSE",
                    "skill-license",
                    "must contain upstream MIT license and copyright",
                )
            )
    if not (base / "README.md").is_file():
        findings.append(Finding(".agents/skills/README.md", "skill-readme", "missing README"))
    if base.is_dir():
        allowed_skill_dirs = set(REQUIRED_SKILLS) | set(PROJECT_SKILLS)
        extra_dirs = sorted(
            {path.name for path in base.iterdir() if path.is_dir()}
            - allowed_skill_dirs
        )
        for name in extra_dirs:
            findings.append(
                Finding(
                    f".agents/skills/{name}",
                    "skill-extra",
                    "unexpected directory under .agents/skills",
                )
            )
    lock_rel = "skills-lock.json"
    lock_path = root / lock_rel
    if not lock_path.is_file():
        findings.append(Finding(lock_rel, "skills-lock", "missing lock file"))
    else:
        try:
            lock = json.loads(lock_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            findings.append(Finding(lock_rel, "skills-lock", f"invalid JSON: {exc}"))
        else:
            findings.extend(check_lock(root, base, lock_rel, lock))
    return findings
