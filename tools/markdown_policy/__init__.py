"""Repository-specific Markdown policy checks.

Public package API re-exported from focused modules: models, syntax,
frontmatter, diagrams, links, budgets, structure, and the CLI.
"""

from __future__ import annotations

from .budgets import budget_for, check_budget, normalized_length
from .cli import check_paths, main
from .diagrams import check_ascii_diagrams
from .frontmatter import check_frontmatter, parse_frontmatter_fields
from .links import check_links
from .models import Finding, FrontmatterError, InputError
from .structure import (
    MIGRATION_CONFIGS,
    check_golang_structure,
    check_guide_file,
    check_migration_skill,
    check_migration_skills,
    check_package_skills,
    check_skill_routes,
)
from .syntax import FIELD_RE

__all__ = [
    "FIELD_RE",
    "MIGRATION_CONFIGS",
    "Finding",
    "FrontmatterError",
    "InputError",
    "budget_for",
    "check_ascii_diagrams",
    "check_budget",
    "check_frontmatter",
    "check_golang_structure",
    "check_guide_file",
    "check_links",
    "check_migration_skill",
    "check_migration_skills",
    "check_package_skills",
    "check_paths",
    "check_skill_routes",
    "main",
    "normalized_length",
    "parse_frontmatter_fields",
]
