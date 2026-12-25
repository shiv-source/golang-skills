#!/usr/bin/env python3
"""Repository-specific Markdown policy checks.

Generic formatting and lint rules live in Prettier and markdownlint. This
module owns only rules those tools cannot express: Mermaid-over-ASCII diagrams,
SKILL.md frontmatter shape, relative link/anchor resolution, and normalized
character budgets for the skill files.
"""

from __future__ import annotations

import argparse
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import unquote

DEFAULT_PATHS = ("skills", "docs")
BOX_ART_RE = re.compile(r"[─│┌┐└┘├┤┬┴┼►◄←→⇒]|(?<![-\w])-->|(?<![-\w])->")
LINK_RE = re.compile(r"(?<!!)\[[^\]]+\]\(([^)\s]+)")
HEADING_RE = re.compile(r"^#{1,6}\s+(.*)$")


@dataclass(frozen=True)
class Finding:
    path: Path
    line: int
    rule: str
    message: str


def _codes(findings: list[Finding]) -> str:
    return "\n".join(
        f"{f.path}:{f.line}: {f.rule}: {f.message}" for f in findings
    )


def _iter_fences(text: str):
    """Yield (start_line, language, body) for fenced blocks."""
    in_fence = False
    lang = ""
    start = 0
    body: list[str] = []
    for number, line in enumerate(text.splitlines(), 1):
        if line.startswith("```"):
            if not in_fence:
                in_fence = True
                lang = line[3:].strip()
                start = number
                body = []
            else:
                yield start, lang, "\n".join(body)
                in_fence = False
            continue
        if in_fence:
            body.append(line)


def _frontmatter(text: str) -> tuple[list[str] | None, int]:
    lines = text.splitlines()
    if not lines or lines[0] != "---":
        return None, 0
    for index in range(1, len(lines)):
        if lines[index] == "---":
            return lines[: index + 1], index + 1
    return None, 0


def _non_code_lines(text: str, *, skip_frontmatter: bool = True):
    in_fence = False
    in_frontmatter = False
    for number, line in enumerate(text.splitlines(), 1):
        if number == 1 and line == "---" and skip_frontmatter:
            in_frontmatter = True
            continue
        if in_frontmatter:
            if line == "---":
                in_frontmatter = False
            continue
        if line.startswith("```"):
            in_fence = not in_fence
            continue
        if not in_fence:
            yield number, line


def _slug(heading: str) -> str:
    value = heading.strip().lower().replace("`", "")
    value = re.sub(r"[^\w\s-]", "", value)
    return re.sub(r"\s+", "-", value)


def _headings(path: Path) -> set[str]:
    text = path.read_text(encoding="utf-8")
    return {
        _slug(match.group(1))
        for _, line in _non_code_lines(text)
        if (match := HEADING_RE.match(line))
    }


def check_ascii_diagrams(path: Path, text: str) -> list[Finding]:
    findings: list[Finding] = []
    for line, lang, body in _iter_fences(text):
        if lang != "text":
            continue
        if BOX_ART_RE.search(body):
            findings.append(
                Finding(
                    path,
                    line,
                    "mermaid-over-ascii",
                    "text fence appears to contain an ASCII/box-art diagram; use mermaid "
                    "or keep only a directory tree/template/literal output",
                )
            )
    return findings


def _parse_skill_frontmatter(path: Path, text: str) -> list[Finding]:
    findings: list[Finding] = []
    frontmatter, end = _frontmatter(text)
    if path.name == "SKILL.md":
        if frontmatter is None:
            return [
                Finding(path, 1, "skill-frontmatter", "SKILL.md must start with YAML frontmatter")
            ]
        keys: list[tuple[str, str]] = []
        for line in frontmatter[1:-1]:
            match = re.match(r"^([A-Za-z_][\w-]*):\s*(.*)$", line)
            if match:
                keys.append((match.group(1), match.group(2).strip()))
        if [key for key, _ in keys] != ["name", "description"]:
            findings.append(
                Finding(
                    path,
                    end,
                    "skill-frontmatter",
                    "SKILL.md frontmatter must contain name then description",
                )
            )
        else:
            values = dict(keys)
            if values["name"] != path.parent.name:
                findings.append(
                    Finding(path, end, "skill-frontmatter", "name must match the skill directory")
                )
            description = values["description"]
            if not description.startswith("Use when"):
                findings.append(
                    Finding(path, end, "skill-frontmatter", "description must start with 'Use when'")
                )
            if len(description) > 1024:
                findings.append(
                    Finding(path, end, "skill-frontmatter", "description exceeds 1024 characters")
                )
    elif frontmatter is not None:
        findings.append(
            Finding(path, 1, "frontmatter-scope", "only SKILL.md files may carry frontmatter")
        )
    return findings


def check_frontmatter(path: Path, text: str) -> list[Finding]:
    return _parse_skill_frontmatter(path, text)


def check_links(path: Path, text: str) -> list[Finding]:
    findings: list[Finding] = []
    for line_number, line in _non_code_lines(text):
        line = re.sub(r"`[^`]*`", "", line)
        for match in LINK_RE.finditer(line):
            target = unquote(match.group(1))
            if target.startswith(("http://", "https://", "mailto:", "tel:")):
                continue
            path_part, _, anchor = target.partition("#")
            if path_part.startswith("/"):
                continue
            dest = path if not path_part else (path.parent / path_part).resolve()
            if not dest.exists():
                findings.append(
                    Finding(path, line_number, "relative-link", f"missing target: {target}")
                )
                continue
            if anchor and dest.suffix == ".md":
                try:
                    headings = _headings(dest)
                except OSError:
                    continue
                if anchor not in headings:
                    findings.append(
                        Finding(path, line_number, "anchor", f"missing heading anchor: {target}")
                    )
    return findings


def _collapse_inline(line: str) -> str:
    parts = re.split(r"(`[^`]*`)", line)
    return "".join(
        part if part.startswith("`") else re.sub(r"[ \t]+", " ", part) for part in parts
    ).strip()


def _normalize_table_line(line: str) -> str:
    stripped = line.strip()
    if stripped.startswith("|") and stripped.endswith("|"):
        cells = [cell.strip() for cell in stripped[1:-1].split("|")]
        if cells and all(re.fullmatch(r":?-{3,}:?", cell) for cell in cells):
            return "| " + " | ".join("---" for _ in cells) + " |"
    return _collapse_inline(line)


def normalized_length(text: str) -> int:
    """Count content characters without wrapping/table padding expansion.

    Frontmatter and fenced code stay raw. Prose whitespace, including line
    wrapping, collapses to single spaces outside inline code spans.
    """
    blocks: list[str] = []
    prose: list[str] = []
    in_fence = False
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
        if line.startswith("```"):
            flush_prose()
            in_fence = not in_fence
            blocks.append(line)
            continue
        if in_fence:
            blocks.append(line)
            continue
        prose.append(_normalize_table_line(line))
    flush_prose()
    return len("\n".join(blocks).strip()) + 1


def budget_for(path: Path, root: Path) -> tuple[int, int] | None:
    try:
        rel = path.resolve().relative_to(root.resolve())
    except ValueError:
        return None
    parts = rel.parts
    if parts and parts[0] == "skills" and rel.name == "SKILL.md":
        return 7000, 9500
    if parts[:2] in (("skills", "golang-echo"), ("skills", "golang-cobra")):
        if "references" in parts:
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


def _markdown_files(paths: list[str]) -> list[Path]:
    files: list[Path] = []
    for raw in paths:
        target = Path(raw)
        if target.is_file() and target.suffix == ".md":
            files.append(target)
        elif target.is_dir():
            files.extend(sorted(p for p in target.rglob("*.md") if p.is_file()))
    return sorted(set(files))


def check_paths(paths: list[str], root: Path | None = None) -> list[Finding]:
    root = (root or Path.cwd()).resolve()
    findings: list[Finding] = []
    for path in _markdown_files(paths):
        text = path.read_text(encoding="utf-8")
        findings.extend(check_frontmatter(path, text))
        findings.extend(check_ascii_diagrams(path, text))
        findings.extend(check_links(path, text))
        findings.extend(check_budget(path, text, root))
    return sorted(findings, key=lambda f: (str(f.path), f.line, f.rule))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    subparsers = parser.add_subparsers(dest="command", required=True)
    check_parser = subparsers.add_parser("check", help="check Markdown policy")
    check_parser.add_argument("paths", nargs="*", default=list(DEFAULT_PATHS))
    args = parser.parse_args(argv)
    findings = check_paths(args.paths)
    if findings:
        print(_codes(findings))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
