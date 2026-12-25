"""Markdown syntax helpers: fences, frontmatter bounds, and non-code lines."""

from __future__ import annotations

import re

FENCE_OPEN_RE = re.compile(r"^[ \t]{0,3}(`{3,}|~{3,})(.*)$")
FENCE_CLOSE_RE = re.compile(r"^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$")
FIELD_RE = re.compile(r"^([A-Za-z_][\w-]*):(?:[ \t]*(.*))?$")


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
