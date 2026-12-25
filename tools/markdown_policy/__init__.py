"""Repository-specific Markdown policy checks.

Public package API re-exported from focused modules: models, syntax,
frontmatter, diagrams, links, budgets, and the CLI.
"""

from __future__ import annotations

from .budgets import budget_for, check_budget, normalized_length
from .cli import check_paths, main
from .diagrams import check_ascii_diagrams
from .frontmatter import check_frontmatter, parse_frontmatter_fields
from .links import check_links
from .models import Finding, FrontmatterError, InputError
from .syntax import FIELD_RE

__all__ = [
    "FIELD_RE",
    "Finding",
    "FrontmatterError",
    "InputError",
    "budget_for",
    "check_ascii_diagrams",
    "check_budget",
    "check_frontmatter",
    "check_links",
    "check_paths",
    "main",
    "normalized_length",
    "parse_frontmatter_fields",
]
