"""Raw-character size guardrails for AGENTS.md and local project skill files."""

from __future__ import annotations

from pathlib import Path

from .agents import raw_char_count
from .constants import (
    AGENTS_MD_CEILING,
    PROJECT_REFERENCE_CEILING,
    PROJECT_SKILL_CEILING,
    PROJECT_SKILLS,
)
from .models import Finding


def _size_finding(
    path: Path, rel: str, rule: str, label: str, ceiling: int
) -> list[Finding]:
    size = raw_char_count(path)
    if size > ceiling:
        return [
            Finding(
                rel, rule, f"{label} is {size} chars, exceeds ceiling {ceiling}"
            )
        ]
    return []


def check_sizes(root: Path) -> list[Finding]:
    findings: list[Finding] = []
    agents_md = root / "AGENTS.md"
    if not agents_md.is_file():
        findings.append(Finding("AGENTS.md", "agents-md-missing", "missing AGENTS.md"))
    else:
        findings.extend(
            _size_finding(
                agents_md,
                "AGENTS.md",
                "agents-md-size",
                "AGENTS.md",
                AGENTS_MD_CEILING,
            )
        )
    for name in PROJECT_SKILLS:
        skill_file = root / ".agents/skills" / name / "SKILL.md"
        if skill_file.is_file():
            rel = skill_file.relative_to(root).as_posix()
            findings.extend(
                _size_finding(
                    skill_file,
                    rel,
                    "project-skill-size",
                    "skill",
                    PROJECT_SKILL_CEILING,
                )
            )
        refs_dir = root / ".agents/skills" / name / "references"
        if refs_dir.is_dir():
            for ref_path in sorted(refs_dir.glob("*.md")):
                if not ref_path.is_file():
                    continue
                rel = ref_path.relative_to(root).as_posix()
                findings.extend(
                    _size_finding(
                        ref_path,
                        rel,
                        "project-reference-size",
                        "reference",
                        PROJECT_REFERENCE_CEILING,
                    )
                )
    return findings
