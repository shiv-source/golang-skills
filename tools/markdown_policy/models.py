"""Shared result and error types for Markdown policy checks."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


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
