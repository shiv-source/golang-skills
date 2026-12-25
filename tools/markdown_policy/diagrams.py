"""Mermaid-over-ASCII diagram checks for text fences."""

from __future__ import annotations

import re
from pathlib import Path

from .models import Finding
from .syntax import _iter_fences

BOX_ART_RE = re.compile(
    r"[─│┌┐└┘├┤┬┴┼►◄←→⇒]"
    r"|-->|==>|->|=>|<--|<-"
    r"|\+[-=]{2,}\+"
    r"|^[ \t]*\|.*\|[ \t]*$",
    re.MULTILINE,
)
ALLOW_TEXT_RE = re.compile(r"^\s*<!--\s*markdown-policy:\s*allow-text\s*-->\s*$")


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
