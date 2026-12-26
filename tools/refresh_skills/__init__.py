"""Finalize vendored-skill refreshes produced by ``npx skills update``.

The scheduled refresh workflow updates ``skills-lock.json`` and the vendored
folders with the official CLI, then calls this package to validate the lock,
record the new shared commit in the owner docs, and reject unexpected edits.
"""

from __future__ import annotations

from .cli import main
from .core import (
    PINNED_COMMIT_DOCS,
    REQUIRED_SKILLS,
    RefreshError,
    check_changed_paths,
    finalize,
    is_allowed_change,
    parse_porcelain_z,
    shared_commit,
    sync_pinned_commit,
)

__all__ = [
    "PINNED_COMMIT_DOCS",
    "REQUIRED_SKILLS",
    "RefreshError",
    "check_changed_paths",
    "finalize",
    "is_allowed_change",
    "main",
    "parse_porcelain_z",
    "shared_commit",
    "sync_pinned_commit",
]
