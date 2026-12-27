"""Result and frontmatter value types for agent asset checks."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Finding:
    path: str
    rule: str
    message: str

    def __str__(self) -> str:
        return f"{self.path}: {self.rule}: {self.message}"


@dataclass(frozen=True)
class InvalidList:
    message: str


FrontmatterValue = str | list[str] | dict[str, str] | InvalidList
