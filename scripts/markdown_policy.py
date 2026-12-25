#!/usr/bin/env python3
"""Repository-specific Markdown policy checks.

Generic formatting and lint rules live in Prettier and markdownlint. This
module owns only rules those tools cannot express: Mermaid-over-ASCII diagrams,
SKILL.md frontmatter shape, relative link/anchor resolution, and normalized
character budgets for the skill files.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import unquote

DEFAULT_PATHS = ("skills", "docs")
REPO_ROOT = Path(__file__).resolve().parent.parent
BOX_ART_RE = re.compile(
    r"[─│┌┐└┘├┤┬┴┼►◄←→⇒]"
    r"|-->|==>|->|=>|<--|<-"
    r"|\+[-=]{2,}\+"
    r"|^[ \t]*\|.*\|[ \t]*$",
    re.MULTILINE,
)
ALLOW_TEXT_RE = re.compile(r"^\s*<!--\s*markdown-policy:\s*allow-text\s*-->\s*$")
LINK_RE = re.compile(r"!?\[[^\]]*\]\(([^)\s]+)")
HEADING_RE = re.compile(r"^#{1,6}\s+(.*)$")
FENCE_OPEN_RE = re.compile(r"^[ \t]{0,3}(`{3,}|~{3,})(.*)$")
FENCE_CLOSE_RE = re.compile(r"^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$")
BLOCKQUOTE_RE = re.compile(r"^\s*(?:>\s?)+")
FIELD_RE = re.compile(r"^([A-Za-z_][\w-]*):(?:[ \t]*(.*))?$")


class InputError(Exception):
    """Invalid CLI input such as a missing path or empty file set."""


class FrontmatterError(Exception):
    """Frontmatter that does not fit the supported YAML subset."""


@dataclass(frozen=True)
class Finding:
    path: Path
    line: int
    rule: str
    message: str


def _codes(findings: list[Finding]) -> str:
    return "\n".join(f"{f.path}:{f.line}: {f.rule}: {f.message}" for f in findings)


def _fence_open(line: str) -> tuple[str, int, str] | None:
    match = FENCE_OPEN_RE.match(line)
    if match is None:
        return None
    delimiter, rest = match.group(1), match.group(2)
    if delimiter[0] == "`" and "`" in rest:
        return None
    return delimiter[0], len(delimiter), rest.strip()


def _fence_close(line: str, char: str, length: int) -> bool:
    match = FENCE_CLOSE_RE.match(line)
    return bool(
        match and match.group(1)[0] == char and len(match.group(1)) >= length
    )


def _iter_fences(text: str):
    """Yield (start_line, language, body, previous_nonblank_line)."""
    in_fence = False
    fence_char = ""
    fence_length = 0
    language = ""
    start = 0
    body: list[str] = []
    previous_nonblank = ""
    for number, line in enumerate(text.splitlines(), 1):
        if in_fence:
            if _fence_close(line, fence_char, fence_length):
                yield start, language, "\n".join(body), previous_nonblank
                in_fence = False
                previous_nonblank = ""
            else:
                body.append(line)
            continue
        opened = _fence_open(line)
        if opened is not None:
            in_fence = True
            fence_char, fence_length, info = opened
            words = info.split()
            language = words[0].lower() if words else ""
            start = number
            body = []
            continue
        if line.strip():
            previous_nonblank = line
    if in_fence:
        yield start, language, "\n".join(body), previous_nonblank


def _frontmatter(text: str) -> tuple[list[str] | None, int]:
    lines = text.splitlines()
    if not lines or lines[0] != "---":
        return None, 0
    for index in range(1, len(lines)):
        if lines[index] == "---":
            return lines[: index + 1], index + 1
    return None, 0


def _non_code_lines(text: str, *, skip_frontmatter: bool = True):
    in_frontmatter = False
    fence: tuple[str, int] | None = None
    for number, line in enumerate(text.splitlines(), 1):
        if number == 1 and line == "---" and skip_frontmatter:
            in_frontmatter = True
            continue
        if in_frontmatter:
            if line == "---":
                in_frontmatter = False
            continue
        if fence is not None:
            if _fence_close(line, fence[0], fence[1]):
                fence = None
            continue
        opened = _fence_open(line)
        if opened is not None:
            fence = (opened[0], opened[1])
            continue
        yield number, line


def _slug(heading: str) -> str:
    value = heading.strip()
    value = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", value)
    value = re.sub(r"<[^>]+>", "", value)
    value = value.replace("`", "").lower()
    value = re.sub(r"[^\w\s-]", "", value)
    return re.sub(r"\s+", "-", value)


def _headings(path: Path) -> set[str]:
    text = path.read_text(encoding="utf-8")
    anchors: set[str] = set()
    counts: dict[str, int] = {}
    for _, line in _non_code_lines(text):
        match = HEADING_RE.match(line)
        if match is None:
            continue
        base = _slug(match.group(1))
        if base not in anchors:
            anchors.add(base)
            counts[base] = 1
            continue
        suffix = counts.get(base, 1)
        candidate = f"{base}-{suffix}"
        while candidate in anchors:
            suffix += 1
            candidate = f"{base}-{suffix}"
        counts[base] = suffix + 1
        anchors.add(candidate)
    return anchors


def check_ascii_diagrams(path: Path, text: str) -> list[Finding]:
    findings: list[Finding] = []
    for line, language, body, previous_nonblank in _iter_fences(text):
        if language != "text":
            continue
        if ALLOW_TEXT_RE.match(previous_nonblank):
            continue
        if BOX_ART_RE.search(body):
            findings.append(
                Finding(
                    path,
                    line,
                    "mermaid-over-ascii",
                    "text fence appears to contain an ASCII/box-art diagram; use mermaid "
                    "or annotate intentional literal output with "
                    "'<!-- markdown-policy: allow-text -->'",
                )
            )
    return findings


def _fold_plain_lines(lines: list[str]) -> str:
    result = ""
    pending_blank = False
    for line in lines:
        text = line.strip()
        if not text:
            pending_blank = True
            continue
        if result:
            result += "\n" if pending_blank else " "
        result += text
        pending_blank = False
    return result


def _parse_block_scalar(
    style: str, chomp: str, explicit_indent: str, lines: list[str]
) -> str:
    nonblank = [line for line in lines if line.strip()]
    if explicit_indent:
        indent = int(explicit_indent)
    else:
        indent = min(
            (len(line) - len(line.lstrip(" ")) for line in nonblank), default=0
        )
    content: list[str] = []
    for line in lines:
        if line.strip():
            content.append(line[indent:].rstrip() if len(line) >= indent else "")
        else:
            content.append("")
    trailing = 0
    while content and content[-1] == "":
        content.pop()
        trailing += 1
    if not content:
        return "" if chomp != "+" else "\n" * trailing
    if style == "|":
        value = "\n".join(content)
    else:
        folded: list[str] = []
        paragraph: list[str] = []
        for item in content:
            if item:
                paragraph.append(item)
            else:
                if paragraph:
                    folded.append(" ".join(paragraph))
                    paragraph = []
                folded.append("")
        if paragraph:
            folded.append(" ".join(paragraph))
        value = "\n".join(folded)
    if chomp == "-":
        return value.rstrip("\n")
    if chomp == "+":
        return value + "\n" * (trailing + 1)
    return value.rstrip("\n") + "\n"


def _parse_yaml_scalar(raw: str, continuation: list[str]) -> str:
    if raw[:1] in ("|", ">"):
        match = re.match(r"^([|>])([+-]?)([1-9]?)$", raw.strip())
        if match is None:
            raise FrontmatterError(f"invalid block scalar header: {raw!r}")
        if not continuation:
            return ""
        return _parse_block_scalar(
            match.group(1), match.group(2), match.group(3), continuation
        )
    if raw.startswith('"'):
        if continuation:
            raise FrontmatterError("multiline quoted scalars are not supported")
        try:
            value = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise FrontmatterError(f"invalid double-quoted scalar: {exc.msg}") from exc
        if not isinstance(value, str):
            raise FrontmatterError("double-quoted scalar must be a string")
        return value
    if raw.startswith("'"):
        if continuation:
            raise FrontmatterError("multiline quoted scalars are not supported")
        if len(raw) < 2 or not raw.endswith("'"):
            raise FrontmatterError("unterminated single-quoted scalar")
        return raw[1:-1].replace("''", "'")
    parts = [raw] if raw else []
    parts.extend(continuation)
    value = _fold_plain_lines(parts)
    if re.search(r":(?:\s|$)", value):
        raise FrontmatterError("unquoted scalar contains ': '")
    return value.strip()


def _parse_frontmatter_fields(lines: list[str]) -> list[tuple[str, str]]:
    fields: list[tuple[str, str]] = []
    index = 0
    while index < len(lines):
        line = lines[index]
        if not line.strip() or line.lstrip().startswith("#"):
            index += 1
            continue
        match = FIELD_RE.match(line)
        if match is None:
            raise FrontmatterError(f"invalid line: {line!r}")
        key = match.group(1)
        raw = (match.group(2) or "").rstrip()
        index += 1
        continuation: list[str] = []
        while index < len(lines):
            candidate = lines[index]
            if candidate.startswith((" ", "\t")):
                continuation.append(candidate)
                index += 1
                continue
            if not candidate.strip():
                lookahead = index
                while lookahead < len(lines) and not lines[lookahead].strip():
                    lookahead += 1
                if lookahead < len(lines) and lines[lookahead].startswith(
                    (" ", "\t")
                ):
                    continuation.extend([""] * (lookahead - index))
                    index = lookahead
                    continue
            break
        fields.append((key, _parse_yaml_scalar(raw, continuation)))
    return fields


def _parse_skill_frontmatter(path: Path, text: str) -> list[Finding]:
    findings: list[Finding] = []
    frontmatter, end = _frontmatter(text)
    if path.name != "SKILL.md":
        if frontmatter is not None:
            findings.append(
                Finding(
                    path,
                    1,
                    "frontmatter-scope",
                    "only SKILL.md files may carry frontmatter",
                )
            )
        return findings
    if frontmatter is None:
        return [
            Finding(
                path,
                1,
                "skill-frontmatter",
                "SKILL.md must start with YAML frontmatter",
            )
        ]
    try:
        fields = _parse_frontmatter_fields(frontmatter[1:-1])
    except FrontmatterError as exc:
        return [
            Finding(
                path,
                end,
                "skill-frontmatter",
                f"invalid frontmatter: {exc}",
            )
        ]
    if [key for key, _ in fields] != ["name", "description"]:
        return [
            Finding(
                path,
                end,
                "skill-frontmatter",
                "SKILL.md frontmatter must contain name then description",
            )
        ]
    values = dict(fields)
    if values["name"] != path.parent.name:
        findings.append(
            Finding(
                path,
                end,
                "skill-frontmatter",
                "name must match the skill directory",
            )
        )
    description = values["description"]
    if not description.startswith("Use when"):
        findings.append(
            Finding(
                path,
                end,
                "skill-frontmatter",
                "description must start with 'Use when'",
            )
        )
    if len(description) > 1024:
        findings.append(
            Finding(
                path,
                end,
                "skill-frontmatter",
                "description exceeds 1024 characters",
            )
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
            if target.startswith(
                ("http://", "https://", "mailto:", "tel:", "data:")
            ):
                continue
            path_part, _, anchor = target.partition("#")
            if path_part.startswith("/"):
                continue
            dest = path if not path_part else (path.parent / path_part).resolve()
            if not dest.exists():
                findings.append(
                    Finding(
                        path,
                        line_number,
                        "relative-link",
                        f"missing target: {target}",
                    )
                )
                continue
            if anchor and dest.suffix == ".md":
                try:
                    headings = _headings(dest)
                except OSError:
                    continue
                if anchor not in headings:
                    findings.append(
                        Finding(
                            path,
                            line_number,
                            "anchor",
                            f"missing heading anchor: {target}",
                        )
                    )
    return findings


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


def budget_for(path: Path, root: Path) -> tuple[int, int] | None:
    try:
        rel = path.resolve().relative_to(root.resolve())
    except ValueError:
        return None
    parts = rel.parts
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


def _markdown_files(paths: list[str]) -> list[Path]:
    if not paths:
        raise InputError("no paths given")
    files: set[Path] = set()
    for raw in paths:
        target = Path(raw)
        if not target.exists():
            raise InputError(f"path does not exist: {raw}")
        if target.is_file():
            if target.suffix != ".md":
                raise InputError(f"not a Markdown file: {raw}")
            files.add(target)
        elif target.is_dir():
            matched = [p for p in target.rglob("*.md") if p.is_file()]
            if not matched:
                raise InputError(f"no Markdown files under: {raw}")
            files.update(matched)
        else:
            raise InputError(f"unsupported path: {raw}")
    return sorted(files, key=lambda p: str(p))


def check_paths(paths: list[str], root: Path | None = None) -> list[Finding]:
    root = (root or REPO_ROOT).resolve()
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
    try:
        findings = check_paths(args.paths)
    except InputError as exc:
        print(f"markdown_policy: {exc}", file=sys.stderr)
        return 2
    if findings:
        print(_codes(findings))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
