"""Shared constants for agent asset checks."""

from __future__ import annotations

# Local project skills are authored here, never vendored or listed in skills-lock.json.
PROJECT_SKILLS = ("golang-skills-maintainer", "git-workflow")
PROJECT_SKILL_REFERENCES = {
    "golang-skills-maintainer": (
        "skill-authoring.md",
        "verification.md",
        "repo-operations.md",
    ),
    "git-workflow": (
        "branching-and-commits.md",
        "pull-requests-and-review.md",
        "releasing.md",
        "safety-and-recovery.md",
    ),
}
# Size guardrail ceilings are raw file character counts (see raw_char_count).
AGENTS_MD_CEILING = 9000
PROJECT_SKILL_CEILING = 2500
PROJECT_REFERENCE_CEILING = 8000
