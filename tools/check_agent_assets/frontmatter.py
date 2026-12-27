"""Frontmatter parsing for agent assets, including YAML list support."""

from __future__ import annotations

import json
import re

from tools.markdown_policy import FIELD_RE, FrontmatterError, parse_frontmatter_fields

from .models import FrontmatterValue, InvalidList


class _ListItemError(Exception):
    """Malformed YAML list item or list value."""


def _list_error(key: str, reason: str) -> InvalidList:
    prefix = "invalid skills YAML list" if key == "skills" else "invalid YAML list"
    return InvalidList(f"{prefix}: {reason}")


def _is_block_item(stripped: str) -> bool:
    return stripped == "-" or stripped.startswith(("- ", "-\t"))


def _find_inline_comment(text: str) -> int | None:
    for index, char in enumerate(text):
        if char == "#" and (index == 0 or text[index - 1].isspace()):
            return index
    return None


def _check_quoted_remainder(remainder: str, *, allow_comment: bool) -> None:
    if not remainder.strip():
        return
    if not remainder[:1].isspace():
        raise _ListItemError("trailing content after quoted item")
    if remainder.strip().startswith("#"):
        if not allow_comment:
            raise _ListItemError("comments inside flow lists are not supported")
        return
    raise _ListItemError("trailing content after quoted item")


def _parse_single_quoted_item(text: str, *, allow_comment: bool) -> str:
    chars: list[str] = []
    index = 1
    while index < len(text):
        char = text[index]
        if char == "'":
            if index + 1 < len(text) and text[index + 1] == "'":
                chars.append("'")
                index += 2
                continue
            _check_quoted_remainder(text[index + 1 :], allow_comment=allow_comment)
            return "".join(chars)
        chars.append(char)
        index += 1
    raise _ListItemError("unterminated single-quoted item")


def _parse_double_quoted_item(text: str, *, allow_comment: bool) -> str:
    index = 1
    escaped = False
    while index < len(text):
        char = text[index]
        if escaped:
            escaped = False
        elif char == "\\":
            escaped = True
        elif char == '"':
            quoted = text[: index + 1]
            try:
                value = json.loads(quoted)
            except json.JSONDecodeError as exc:
                raise _ListItemError(f"invalid double-quoted item: {exc.msg}") from exc
            if not isinstance(value, str):
                raise _ListItemError("double-quoted item must be a string")
            _check_quoted_remainder(text[index + 1 :], allow_comment=allow_comment)
            return value
        index += 1
    raise _ListItemError("unterminated double-quoted item")


def _parse_list_item(raw: str, *, allow_comment: bool) -> str:
    text = raw.strip()
    if not text:
        raise _ListItemError("empty item")
    if text.startswith("'"):
        return _parse_single_quoted_item(text, allow_comment=allow_comment)
    if text.startswith('"'):
        return _parse_double_quoted_item(text, allow_comment=allow_comment)
    if text[0] in "[{":
        raise _ListItemError("nested values are not supported")
    if text == "-" or text.startswith(("- ", "-\t")):
        raise _ListItemError("nested lists are not supported")
    comment_index = _find_inline_comment(text)
    if comment_index is not None:
        if not allow_comment:
            raise _ListItemError("comments inside flow lists are not supported")
        text = text[:comment_index].strip()
        if not text:
            raise _ListItemError("empty item")
    if re.search(r":(?:\s|$)", text):
        raise _ListItemError("mappings are not supported")
    return text


def _parse_flow_list(raw: str) -> list[str]:
    segments: list[str] = []
    start = 1
    quote: str | None = None
    escaped = False
    depth = 0
    index = 1
    end: int | None = None
    while index < len(raw):
        char = raw[index]
        if quote == '"':
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                quote = None
            index += 1
            continue
        if quote == "'":
            if char == "'":
                if index + 1 < len(raw) and raw[index + 1] == "'":
                    index += 2
                    continue
                quote = None
            index += 1
            continue
        if char in "\"'":
            quote = char
            index += 1
            continue
        if char in "[{":
            depth += 1
            index += 1
            continue
        if char in "]}":
            if char == "]" and depth == 0:
                end = index
                break
            depth -= 1
            index += 1
            continue
        if char == "," and depth == 0:
            segments.append(raw[start:index])
            start = index + 1
        index += 1
    if end is None:
        if quote is not None:
            raise _ListItemError("unterminated quoted item")
        raise _ListItemError("unclosed flow list")
    remainder = raw[end + 1 :]
    if remainder.strip():
        if not remainder[:1].isspace() or not remainder.strip().startswith("#"):
            raise _ListItemError("trailing content after flow list")
    content = raw[1:end]
    if not content.strip():
        return []
    segments.append(raw[start:end])
    return [_parse_list_item(segment, allow_comment=False) for segment in segments]


def _parse_block_items(
    header: list[str], start: int
) -> tuple[list[str], str | None, int]:
    items: list[str] = []
    error: str | None = None
    index = start
    while index < len(header):
        stripped = header[index].strip()
        if not stripped or stripped.startswith("#"):
            index += 1
            continue
        if not _is_block_item(stripped):
            break
        if error is None:
            raw_item = stripped[1:].lstrip() if stripped != "-" else ""
            try:
                items.append(_parse_list_item(raw_item, allow_comment=True))
            except _ListItemError as exc:
                error = str(exc)
        index += 1
    return items, error, index


def _consume_until_next_field(lines: list[str], start: int) -> int:
    index = start
    while index < len(lines):
        if FIELD_RE.match(lines[index]) is not None:
            break
        index += 1
    return index


def _parse_metadata_mapping(
    lines: list[str], start: int
) -> tuple[dict[str, str], int, str | None]:
    mapping: dict[str, str] = {}
    error: str | None = None
    index = start
    while index < len(lines):
        line = lines[index]
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            index += 1
            continue
        if not line.startswith((" ", "\t")):
            break
        match = FIELD_RE.match(stripped)
        if match is None:
            if error is None:
                error = f"invalid metadata line: {stripped!r}"
            index += 1
            continue
        key = match.group(1)
        raw = (match.group(2) or "").strip()
        if not raw or raw.startswith(("[", "{", "|", ">")):
            if error is None:
                error = f"metadata.{key} must be a scalar"
            index += 1
            continue
        if key in mapping and error is None:
            error = f"duplicate metadata key: {key}"
        mapping[key] = raw
        index += 1
    return mapping, index, error


def _parse_frontmatter(
    text: str,
) -> tuple[dict[str, FrontmatterValue] | None, str]:
    lines = text.splitlines()
    if not lines or lines[0] != "---":
        return None, ""
    try:
        end = lines.index("---", 1)
    except ValueError:
        return None, ""
    header = lines[1:end]
    fields: dict[str, FrontmatterValue] = {}
    remaining: list[str] = []
    index = 0
    while index < len(header):
        line = header[index]
        field_match = FIELD_RE.match(line)
        if field_match is not None:
            key = field_match.group(1)
            raw = (field_match.group(2) or "").strip()
            if raw.startswith("["):
                try:
                    parsed = _parse_flow_list(raw)
                except _ListItemError as exc:
                    fields[key] = _list_error(key, str(exc))
                    index = _consume_until_next_field(header, index + 1)
                else:
                    fields[key] = parsed
                    index += 1
                continue
            if key == "metadata" and not raw:
                mapping, next_index, mapping_error = _parse_metadata_mapping(
                    header, index + 1
                )
                if mapping_error is not None:
                    return None, ""
                fields[key] = mapping
                index = next_index
                continue
            if not raw:
                lookahead = index + 1
                while lookahead < len(header):
                    candidate = header[lookahead].strip()
                    if not candidate or candidate.startswith("#"):
                        lookahead += 1
                        continue
                    break
                if lookahead < len(header) and _is_block_item(
                    header[lookahead].strip()
                ):
                    items, error, next_index = _parse_block_items(header, lookahead)
                    if error is not None:
                        fields[key] = _list_error(key, error)
                    else:
                        fields[key] = items
                    index = next_index
                    continue
                if key == "skills":
                    fields[key] = InvalidList(
                        "skills must be a YAML list (use `[]` for an empty list)"
                    )
                    index = lookahead
                    continue
        remaining.append(line)
        index += 1
    try:
        fields.update(dict(parse_frontmatter_fields(remaining)))
    except FrontmatterError:
        return None, ""
    body = "\n".join(lines[end + 1 :]).strip()
    return fields, body


def _scalar(fields: dict[str, FrontmatterValue], key: str) -> str:
    value = fields.get(key, "")
    return value if isinstance(value, str) else ""
