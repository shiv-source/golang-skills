"""Command definition checks."""

from __future__ import annotations

from pathlib import Path

from .agents import raw_char_count
from .frontmatter import _parse_frontmatter, _scalar
from .models import Finding

REQUIRED_COMMANDS = ("team.md", "team-discuss.md")
LEAD_ROLE_PATH = ".agents/agents/team-lead.md"

# Command ceilings are raw file character counts: the whole file (frontmatter
# and body, LF newlines) as returned by raw_char_count, with no normalization.
#
# Calibrated after T2b trimming on 2026-12-25 with
# ceiling = ceil(trimmed_chars * 1.15 / 500) * 500 (15% margin, rounded up to
# the nearest 500):
#   team.md: 3240 -> 4000
#   team-discuss.md: 2749 -> 3500
# Extra commands use COMMAND_DEFAULT_CEILING, the largest current command
# ceiling. Changing a command or adding one requires updating these constants
# and the tests deliberately.
COMMAND_CEILINGS = {
    "team.md": 4000,
    "team-discuss.md": 3500,
}
COMMAND_DEFAULT_CEILING = 4000


def check_commands(root: Path) -> list[Finding]:
    directory = root / ".agents/commands"
    paths = sorted(directory.glob("*.md")) if directory.is_dir() else []
    findings: list[Finding] = []
    if not paths:
        findings.append(
            Finding(".agents/commands", "commands-empty", "no command definitions found")
        )
    names = {path.name for path in paths}
    for name in REQUIRED_COMMANDS:
        if name not in names:
            findings.append(
                Finding(
                    f".agents/commands/{name}",
                    "command-missing",
                    f"{name} command is required",
                )
            )
    for path in paths:
        rel = path.relative_to(root).as_posix()
        size = raw_char_count(path)
        ceiling = COMMAND_CEILINGS.get(path.name, COMMAND_DEFAULT_CEILING)
        if size > ceiling:
            findings.append(
                Finding(
                    rel,
                    "command-size",
                    f"command is {size} chars, exceeds ceiling {ceiling}",
                )
            )
        fields, body = _parse_frontmatter(path.read_text(encoding="utf-8"))
        if fields is None:
            findings.append(
                Finding(rel, "command-frontmatter", "missing or invalid frontmatter")
            )
            continue
        if not _scalar(fields, "description"):
            findings.append(
                Finding(rel, "command-frontmatter", "description must not be empty")
            )
        if not body:
            findings.append(
                Finding(rel, "command-body", "command body must not be empty")
            )
        if path.name in REQUIRED_COMMANDS:
            if LEAD_ROLE_PATH not in body:
                findings.append(
                    Finding(
                        rel,
                        "command-lead-role",
                        f"{path.name} command must adopt {LEAD_ROLE_PATH}",
                    )
                )
            if _scalar(fields, "disable-model-invocation") != "true":
                findings.append(
                    Finding(
                        rel,
                        "command-invocation",
                        f"{path.name} command must set disable-model-invocation: true",
                    )
                )
    return findings
