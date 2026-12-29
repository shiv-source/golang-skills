"""Repository-specific Markdown policy checks.

Generic formatting and lint rules live in Prettier and markdownlint. This
module owns only rules those tools cannot express: Mermaid-over-ASCII diagrams,
SKILL.md frontmatter shape, relative link/anchor resolution, golang guide layout
contracts, and normalized character budgets for the skill files.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .budgets import check_budget
from .diagrams import check_ascii_diagrams
from .frontmatter import check_frontmatter
from .links import check_links
from .models import Finding, InputError, _codes
from .structure import (
    MIGRATION_SKILL_NAMES,
    check_golang_structure,
    check_migration_skills,
    check_package_skills,
)

DEFAULT_PATHS = ("skills", "docs", "examples")
REPO_ROOT = Path(__file__).resolve().parents[2]


def _markdown_files(paths: list[str]) -> list[Path]:
    if not paths:
        raise InputError("no paths given")
    files: set[Path] = set()
    for raw in paths:
        target = Path(raw)
        if not target.exists():
            raise InputError(f"path does not exist: {raw}")
        if target.is_file():
            if target.suffix != ".md":
                raise InputError(f"not a Markdown file: {raw}")
            files.add(target)
        elif target.is_dir():
            matched = [p for p in target.rglob("*.md") if p.is_file()]
            if not matched:
                raise InputError(f"no Markdown files under: {raw}")
            files.update(matched)
        else:
            raise InputError(f"unsupported path: {raw}")
    return sorted(files, key=lambda p: str(p))


def check_paths(paths: list[str], root: Path | None = None) -> list[Finding]:
    root = (root or REPO_ROOT).resolve()
    files = _markdown_files(paths)
    findings: list[Finding] = []
    package_names: set[str] = set()
    migration_names: set[str] = set()
    for path in files:
        try:
            rel = path.resolve().relative_to(root)
        except ValueError:
            rel = None
        if rel is not None and len(rel.parts) >= 2 and rel.parts[0] == "skills":
            if rel.parts[1] in MIGRATION_SKILL_NAMES:
                migration_names.add(rel.parts[1])
            elif rel.parts[1].startswith("golang-") and rel.parts[1] != "golang":
                package_names.add(rel.parts[1])
    for path in files:
        text = path.read_text(encoding="utf-8")
        findings.extend(check_frontmatter(path, text))
        findings.extend(check_ascii_diagrams(path, text))
        findings.extend(check_links(path, text))
        findings.extend(check_golang_structure(path, text, root))
        findings.extend(check_budget(path, text, root))
    if package_names:
        findings.extend(check_package_skills(root, package_names))
    if migration_names:
        findings.extend(check_migration_skills(root, migration_names))
    return sorted(findings, key=lambda f: (str(f.path), f.line, f.rule))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    subparsers = parser.add_subparsers(dest="command", required=True)
    check_parser = subparsers.add_parser("check", help="check Markdown policy")
    check_parser.add_argument("paths", nargs="*", default=list(DEFAULT_PATHS))
    args = parser.parse_args(argv)
    try:
        findings = check_paths(args.paths)
    except InputError as exc:
        print(f"markdown_policy: {exc}", file=sys.stderr)
        return 2
    if findings:
        print(_codes(findings))
        return 1
    return 0
