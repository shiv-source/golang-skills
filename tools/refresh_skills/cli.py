"""Command-line entry point for vendored-skill refresh finalization."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .core import RefreshError, finalize

REPO_ROOT = Path(__file__).resolve().parents[2]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    subparsers = parser.add_subparsers(dest="command", required=True)
    finalize_parser = subparsers.add_parser(
        "finalize",
        help="validate the update, sync pinned commits, and check changed paths",
    )
    finalize_parser.add_argument(
        "--old",
        required=True,
        help="commit SHA pinned by skills-lock.json before npx skills update",
    )
    finalize_parser.add_argument("root", nargs="?", default=str(REPO_ROOT))
    args = parser.parse_args(argv)
    try:
        new = finalize(Path(args.root).resolve(), args.old)
    except RefreshError as exc:
        print(f"refresh_skills: {exc}", file=sys.stderr)
        return 1
    print(f"Synced pinned commit documentation to {new}")
    return 0
