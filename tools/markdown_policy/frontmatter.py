"""YAML scalar and frontmatter parsing for Markdown policy checks."""

from __future__ import annotations

import json
import re
from pathlib import Path

from .models import Finding, FrontmatterError
from .syntax import FIELD_RE, _frontmatter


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


def parse_frontmatter_fields(lines: list[str]) -> list[tuple[str, str]]:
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
        fields = parse_frontmatter_fields(frontmatter[1:-1])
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
