"""Symlink checks for Claude Code agent asset wiring."""

from __future__ import annotations

import os
from pathlib import Path

from .models import Finding

SYMLINKS = {
    ".claude/agents": ("../.agents/agents", ".agents/agents"),
    ".claude/commands": ("../.agents/commands", ".agents/commands"),
    ".claude/skills": ("../.agents/skills", ".agents/skills"),
}


def check_symlinks(root: Path) -> list[Finding]:
    findings: list[Finding] = []
    for link_rel, (raw_target, canonical_rel) in SYMLINKS.items():
        link = root / link_rel
        canonical = root / canonical_rel
        if not link.is_symlink():
            findings.append(Finding(link_rel, "symlink", "must be a symlink"))
            continue
        actual = os.readlink(link)
        if actual != raw_target:
            findings.append(
                Finding(link_rel, "symlink", f"target {actual!r} should be {raw_target!r}")
            )
        if not canonical.is_dir() or link.resolve() != canonical.resolve():
            findings.append(
                Finding(link_rel, "symlink", f"does not resolve to {canonical_rel}")
            )
    return findings
