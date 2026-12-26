"""Validate repository agent-team assets.

Checks symlinks, Claude settings, agent and command frontmatter, pipeline
templates, vendored and project skill assets, size guardrails, and gitignore
rules for the .agents/ pipeline. Python stdlib only.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .agents import check_agents
from .commands import check_commands
from .gitignore import check_gitignore
from .models import Finding
from .settings import check_settings
from .sizes import check_sizes
from .skills import check_skills
from .symlinks import check_symlinks
from .templates import check_templates

REPO_ROOT = Path(__file__).resolve().parents[2]


def check_root(root: Path) -> list[Finding]:
    findings: list[Finding] = []
    findings.extend(check_symlinks(root))
    findings.extend(check_settings(root))
    findings.extend(check_skills(root))
    findings.extend(check_sizes(root))
    findings.extend(check_agents(root))
    findings.extend(check_commands(root))
    findings.extend(check_templates(root))
    findings.extend(check_gitignore(root))
    return findings


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", nargs="?", default=str(REPO_ROOT))
    args = parser.parse_args(argv)
    root = Path(args.root)
    if not root.is_dir():
        print(f"check_agent_assets: not a directory: {args.root}", file=sys.stderr)
        return 2
    findings = check_root(root.resolve())
    for finding in findings:
        print(finding)
    return 1 if findings else 0
