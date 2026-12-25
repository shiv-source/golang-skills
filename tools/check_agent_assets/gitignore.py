"""Required scratch-ignore checks for .gitignore."""

from __future__ import annotations

from pathlib import Path

from .models import Finding

GITIGNORE_ENTRIES = (
    ".agents/runs/",
    ".plans/",
    ".superpowers/",
    ".playwright-mcp/",
)


def check_gitignore(root: Path) -> list[Finding]:
    path = root / ".gitignore"
    if not path.is_file():
        return [Finding(".gitignore", "gitignore", "missing .gitignore")]
    findings: list[Finding] = []
    ignored: set[str] = set()
    negations: list[str] = []
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("!"):
            negations.append(line[1:])
        else:
            ignored.add(line)
    for entry in GITIGNORE_ENTRIES:
        if entry not in ignored:
            findings.append(
                Finding(".gitignore", "gitignore", f"must ignore {entry}")
            )
    for negation in negations:
        normalized = negation.strip()
        while True:
            if normalized.startswith("/"):
                normalized = normalized[1:]
            elif normalized.startswith("**/"):
                normalized = normalized[3:]
            else:
                break
        for entry in GITIGNORE_ENTRIES:
            base = entry.rstrip("/")
            if normalized == base or normalized.startswith(base + "/"):
                findings.append(
                    Finding(
                        ".gitignore",
                        "gitignore",
                        f"must not unignore {entry}",
                    )
                )
                break
    return findings
