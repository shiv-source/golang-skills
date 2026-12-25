"""Pipeline template file and section checks."""

from __future__ import annotations

import re
from pathlib import Path

from .models import Finding

TEMPLATE_SECTIONS = {
    "run.md": [
        "## Goal and acceptance criteria",
        "## Non-goals and out of scope",
        "## Constraints and required reading",
        "## Ownership map",
        "## Task board",
        "## Blockers and escalations",
        "## Artifact index",
        "## Stage history",
    ],
    "handoff.md": [
        "## Goal and deliverable",
        "## Inputs to read first",
        "## Scope",
        "## Acceptance criteria",
        "## Constraints and version floors",
        "## Commands to run",
        "## Stop and escalate conditions",
        "## Result",
    ],
    "design.md": [
        "## Problem and goal",
        "## Proposed approach",
        "## Boundaries and ownership",
        "## Task breakdown and dependencies",
        "## Contract and version constraints",
        "## Risks, edge cases, and open questions",
        "## Acceptance checklist",
    ],
    "evidence.md": [
        "## Claims verified",
        "## Conflicts and gaps",
        "## Recommended wording and implications",
        "## Sources",
    ],
    "verification.md": [
        "## Scope and environment",
        "## Commands and observed results",
        "## Failures",
        "## Skipped checks",
        "## Verdict",
    ],
    "review.md": [
        "## Scope and inputs",
        "## Findings",
        "## Checked and clear",
        "## Limitations",
        "## Verdict",
    ],
    "release.md": [
        "## Summary of changes",
        "## Docs and Repo Map sync",
        "## Validation evidence",
        "## Commit and pull request",
        "## Teammates",
        "## Residual risks and follow-ups",
    ],
}


def check_templates(root: Path) -> list[Finding]:
    directory = root / ".agents/templates"
    findings: list[Finding] = []
    for filename, sections in TEMPLATE_SECTIONS.items():
        rel = f".agents/templates/{filename}"
        path = directory / filename
        if not path.is_file():
            findings.append(Finding(rel, "template-missing", "missing template file"))
            continue
        text = path.read_text(encoding="utf-8")
        for section in sections:
            if not re.search(rf"^{re.escape(section)}$", text, re.MULTILINE):
                findings.append(
                    Finding(rel, "template-section", f"missing section {section!r}")
                )
    return findings
