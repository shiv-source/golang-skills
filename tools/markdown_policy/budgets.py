"""Normalized character budget checks for skill files."""

from __future__ import annotations

import re
from pathlib import Path

from .models import Finding
from .structure import MIGRATION_SKILL_NAMES
from .syntax import _fence_close, _fence_open

BLOCKQUOTE_RE = re.compile(r"^\s*(?:>\s?)+")


def _collapse_inline(line: str) -> str:
    parts = re.split(r"(`[^`]*`)", line)
    return "".join(
        part if part.startswith("`") else re.sub(r"[ \t]+", " ", part)
        for part in parts
    ).strip()


def _normalize_table_line(line: str) -> str:
    stripped = line.strip()
    if stripped.startswith("|") and stripped.endswith("|"):
        cells = [cell.strip() for cell in stripped[1:-1].split("|")]
        if cells and all(re.fullmatch(r":?-{3,}:?", cell) for cell in cells):
            return "| " + " | ".join("---" for _ in cells) + " |"
    return _collapse_inline(line)


def _strip_blockquote(line: str) -> str:
    return BLOCKQUOTE_RE.sub("", line)


def normalized_length(text: str) -> int:
    """Count content characters without wrapping/table padding expansion.

    Frontmatter and fenced code stay raw. Prose whitespace, including line
    wrapping, and blockquote markers collapse outside inline code spans.
    """
    blocks: list[str] = []
    prose: list[str] = []
    fence: tuple[str, int] | None = None
    in_frontmatter = False

    def flush_prose() -> None:
        nonlocal prose
        joined = re.sub(r"\s+", " ", " ".join(x for x in prose if x)).strip()
        if joined:
            blocks.append(joined)
        prose = []

    for number, line in enumerate(text.splitlines(), 1):
        if number == 1 and line == "---":
            flush_prose()
            in_frontmatter = True
            blocks.append(line)
            continue
        if in_frontmatter:
            blocks.append(line)
            if line == "---" and number > 1:
                in_frontmatter = False
            continue
        if fence is not None:
            blocks.append(line)
            if _fence_close(line, fence[0], fence[1]):
                fence = None
            continue
        opened = _fence_open(line)
        if opened is not None:
            flush_prose()
            fence = (opened[0], opened[1])
            blocks.append(line)
            continue
        prose.append(_normalize_table_line(_strip_blockquote(line)))
    flush_prose()
    return len("\n".join(blocks).strip()) + 1


def _migration_budget(rel: Path) -> tuple[int, int] | None:
    parts = rel.parts
    if len(parts) < 3 or parts[0] != "skills" or parts[1] not in MIGRATION_SKILL_NAMES:
        return None
    rest = parts[2:]
    if rest == ("SKILL.md",):
        return 3500, 7000
    if rest == ("references", "workflow.md"):
        return 1500, 7000
    if (
        len(rest) == 4
        and rest[:2] == ("references", "hops")
        and rel.suffix == ".md"
    ):
        name = rest[3]
        if name == "index.md":
            return 1500, 4000
        if name in ("coverage.md", "checklist.md"):
            return 1500, 7000
        return 1500, 9000
    return None


def budget_for(path: Path, root: Path) -> tuple[int, int] | None:
    try:
        rel = path.resolve().relative_to(root.resolve())
    except ValueError:
        return None
    parts = rel.parts
    if len(parts) >= 2 and parts[0] == "skills" and parts[1] in MIGRATION_SKILL_NAMES:
        return _migration_budget(rel)
    if parts and parts[0] == "skills" and rel.name == "SKILL.md":
        return 7000, 9500
    if (
        len(parts) >= 4
        and parts[0] == "skills"
        and parts[1].startswith("golang-")
        and len(parts[1]) > len("golang-")
        and parts[2] == "references"
        and rel.suffix == ".md"
    ):
        return 3500, 9000
    if parts[:3] == ("skills", "golang", "guides") and len(parts) >= 5:
        parent = path.parent
        siblings = [p for p in parent.glob("*.md") if p.name != rel.name]
        if parent.name == "popular-libraries" and rel.name != "popular-libraries.md":
            return 1500, 3500
        if rel.name == f"{parent.name}.md":
            return (1500, 3500) if siblings else (3500, 9000)
        return 1500, 9000
    return None


def check_budget(path: Path, text: str, root: Path) -> list[Finding]:
    limits = budget_for(path, root)
    if limits is None:
        return []
    length = normalized_length(text)
    low, high = limits
    if not low <= length <= high:
        return [
            Finding(
                path,
                1,
                "normalized-budget",
                f"normalized length {length} outside [{low}, {high}]",
            )
        ]
    return []
