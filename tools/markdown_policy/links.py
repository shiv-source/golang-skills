"""Relative link and heading-anchor checks for Markdown files."""

from __future__ import annotations

import re
from pathlib import Path
from urllib.parse import unquote

from .models import Finding
from .syntax import _non_code_lines

LINK_RE = re.compile(r"!?\[[^\]]*\]\(([^)\s]+)")
HEADING_RE = re.compile(r"^#{1,6}\s+(.*)$")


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
