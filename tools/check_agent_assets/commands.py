"""Command definition checks."""

from __future__ import annotations

from pathlib import Path

from .frontmatter import _parse_frontmatter, _scalar
from .models import Finding


def check_commands(root: Path) -> list[Finding]:
    directory = root / ".agents/commands"
    paths = sorted(directory.glob("*.md")) if directory.is_dir() else []
    findings: list[Finding] = []
    if not paths:
        findings.append(
            Finding(".agents/commands", "commands-empty", "no command definitions found")
        )
    if not any(path.name == "team.md" for path in paths):
        findings.append(
            Finding(
                ".agents/commands/team.md",
                "command-missing",
                "team.md command is required",
            )
        )
    for path in paths:
        rel = path.relative_to(root).as_posix()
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
            findings.append(Finding(rel, "command-body", "command body must not be empty"))
        if path.name == "team.md":
            if ".agents/agents/team-lead.md" not in body:
                findings.append(
                    Finding(
                        rel,
                        "command-lead-role",
                        "team command must adopt .agents/agents/team-lead.md",
                    )
                )
            if _scalar(fields, "disable-model-invocation") != "true":
                findings.append(
                    Finding(
                        rel,
                        "command-invocation",
                        "team command must set disable-model-invocation: true",
                    )
                )
    return findings
