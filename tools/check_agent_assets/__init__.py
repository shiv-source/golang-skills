"""Validation for repository agent-team assets.

Public package API re-exported from focused modules: models, constants,
frontmatter, symlinks, settings, hashing, lock, skills, sizes, agents,
commands, templates, gitignore, and the CLI.
"""

from __future__ import annotations

from .agents import REPORT_ONLY_ROLES
from .cli import check_root, main
from .constants import PROJECT_SKILLS, PROJECT_SKILL_REFERENCES, REQUIRED_SKILLS
from .gitignore import GITIGNORE_ENTRIES
from .hashing import computed_skill_hash
from .models import Finding, InvalidList
from .symlinks import SYMLINKS
from .templates import TEMPLATE_SECTIONS

__all__ = [
    "Finding",
    "GITIGNORE_ENTRIES",
    "InvalidList",
    "PROJECT_SKILLS",
    "PROJECT_SKILL_REFERENCES",
    "REPORT_ONLY_ROLES",
    "REQUIRED_SKILLS",
    "SYMLINKS",
    "TEMPLATE_SECTIONS",
    "check_root",
    "computed_skill_hash",
    "main",
]
