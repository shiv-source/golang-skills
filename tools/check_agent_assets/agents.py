"""Agent definition checks: frontmatter, tools, and coordination rules."""

from __future__ import annotations

import re
from pathlib import Path

from .constants import PROJECT_SKILLS
from .frontmatter import _parse_frontmatter, _scalar
from .models import Finding, InvalidList
from .skills import installed_skills

ALLOWED_TOOLS = {
    "AskUserQuestion",
    "Artifact",
    "Bash",
    "CronCreate",
    "CronDelete",
    "CronList",
    "Edit",
    "EnterPlanMode",
    "EnterWorktree",
    "ExitPlanMode",
    "ExitWorktree",
    "Glob",
    "Grep",
    "ListAgents",
    "LSP",
    "Monitor",
    "NotebookEdit",
    "PowerShell",
    "Read",
    "REPL",
    "SendMessage",
    "Skill",
    "TaskCreate",
    "TaskGet",
    "TaskList",
    "TaskStop",
    "TaskUpdate",
    "TodoWrite",
    "WebFetch",
    "WebSearch",
    "Workflow",
    "Write",
}

COORDINATION_TOOLS = frozenset(
    {"SendMessage", "TaskCreate", "TaskGet", "TaskList", "TaskUpdate"}
)
REPORT_ONLY_ROLES = frozenset(
    {"skill-architect", "source-researcher", "verifier", "reviewer"}
)
READ_ONLY_DISALLOWED_TOOLS = frozenset({"Edit", "NotebookEdit"})
BASH_CONFLICT_TOOLS = frozenset({"Grep", "Glob"})

AGENT_NAME_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
AGENT_TOOL_RE = re.compile(r"^Agent\((.*)\)$")

# Prompt ceilings are raw file character counts: the whole file (frontmatter
# and body, LF newlines) as returned by raw_char_count, with no normalization.
#
# Calibrated on 2026-12-26 after the auth/JOSE prompt updates with
# ceiling = ceil(chars * 1.15 / 500) * 500 (15% margin, rounded up to the
# nearest 500):
#   team-lead: 13927 -> 16500
#   skill-architect: 5266 -> 6500
#   golang-author: 4105 -> 5000
#   package-author: 4703 -> 5500
#   source-researcher: 3877 -> 4500
#   repo-steward: 4675 -> 5500
#   verifier: 6962 -> 8500
#   reviewer: 6451 -> 7500
# Extra or new roles use AGENT_PROMPT_DEFAULT_CEILING, the largest current
# non-lead role ceiling (8500). Changing a prompt or adding a role requires
# updating these constants and the tests deliberately.
AGENT_PROMPT_CEILINGS = {
    "team-lead": 16500,
    "skill-architect": 6500,
    "golang-author": 5000,
    "package-author": 5500,
    "source-researcher": 4500,
    "repo-steward": 5500,
    "verifier": 8500,
    "reviewer": 7500,
}
AGENT_PROMPT_DEFAULT_CEILING = 8500


def raw_char_count(path: Path) -> int:
    """Return the raw whole-file character count used by size ceilings."""
    return len(path.read_text(encoding="utf-8"))


def _split_tools(value: str) -> list[str]:
    items: list[str] = []
    buffer: list[str] = []
    depth = 0
    for char in value:
        if char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
        if char == "," and depth == 0:
            items.append("".join(buffer).strip())
            buffer = []
        else:
            buffer.append(char)
    remainder = "".join(buffer).strip()
    if remainder:
        items.append(remainder)
    return items


def check_agents(root: Path) -> list[Finding]:
    directory = root / ".agents/agents"
    paths = sorted(directory.glob("*.md")) if directory.is_dir() else []
    if not paths:
        return [Finding(".agents/agents", "agents-empty", "no agent definitions found")]
    installed = installed_skills(root)
    defined = {path.stem for path in paths}
    findings: list[Finding] = []
    if "team-lead" not in defined:
        findings.append(
            Finding(
                ".agents/agents/team-lead.md",
                "agent-required",
                "team-lead agent is required",
            )
        )
    for path in paths:
        rel = path.relative_to(root).as_posix()
        role = path.stem
        size = raw_char_count(path)
        ceiling = AGENT_PROMPT_CEILINGS.get(role, AGENT_PROMPT_DEFAULT_CEILING)
        if size > ceiling:
            findings.append(
                Finding(
                    rel,
                    "agent-prompt-size",
                    f"prompt is {size} chars, exceeds ceiling {ceiling}",
                )
            )
        fields, _body = _parse_frontmatter(path.read_text(encoding="utf-8"))
        if fields is None:
            findings.append(
                Finding(rel, "agent-frontmatter", "missing or invalid frontmatter")
            )
            continue
        name = _scalar(fields, "name")
        if not AGENT_NAME_RE.fullmatch(name):
            findings.append(Finding(rel, "agent-name", f"invalid agent name {name!r}"))
        elif name != path.stem:
            findings.append(
                Finding(
                    rel,
                    "agent-name",
                    f"name {name!r} must match filename {path.stem!r}",
                )
            )
        if not _scalar(fields, "description").startswith("Use when "):
            findings.append(
                Finding(rel, "agent-description", "description must start with 'Use when '")
            )
        if _scalar(fields, "model") != "inherit":
            findings.append(Finding(rel, "agent-model", "model must be 'inherit'"))
        tools_value = _scalar(fields, "tools")
        if not tools_value:
            findings.append(Finding(rel, "agent-tool", "tools must not be empty"))
            continue
        tool_items = _split_tools(tools_value)
        for item in tool_items:
            match = AGENT_TOOL_RE.match(item)
            if match is not None:
                if role != "team-lead":
                    findings.append(
                        Finding(
                            rel,
                            "agent-handle-scope",
                            "only team-lead may invoke Agent(...)",
                        )
                    )
                handles = [
                    handle.strip()
                    for handle in match.group(1).split(",")
                    if handle.strip()
                ]
                if not handles:
                    findings.append(
                        Finding(
                            rel,
                            "agent-handle",
                            "Agent(...) requires at least one handle",
                        )
                    )
                for handle in handles:
                    if handle not in defined:
                        findings.append(
                            Finding(rel, "agent-handle", f"unknown agent handle {handle!r}")
                        )
            elif item not in ALLOWED_TOOLS:
                findings.append(Finding(rel, "agent-tool", f"unsupported tool {item!r}"))
        literal_tools = set(tool_items)
        if role != "team-lead":
            missing_tools = sorted(COORDINATION_TOOLS - literal_tools)
            if missing_tools:
                findings.append(
                    Finding(
                        rel,
                        "agent-coordination",
                        f"specialist must list coordination tools: {', '.join(missing_tools)}",
                    )
                )
        if role in REPORT_ONLY_ROLES:
            disallowed = sorted(READ_ONLY_DISALLOWED_TOOLS & literal_tools)
            if disallowed:
                findings.append(
                    Finding(
                        rel,
                        "agent-readonly",
                        f"report-only role must not list: {', '.join(disallowed)}",
                    )
                )
        if "Bash" in literal_tools:
            conflicts = sorted(BASH_CONFLICT_TOOLS & literal_tools)
            if conflicts:
                findings.append(
                    Finding(
                        rel,
                        "agent-tool-conflict",
                        f"Bash cannot be combined with {', '.join(conflicts)}",
                    )
                )
        if "skills" in fields:
            skills = fields["skills"]
            if isinstance(skills, InvalidList):
                findings.append(Finding(rel, "agent-skills", skills.message))
            elif not isinstance(skills, list):
                findings.append(
                    Finding(rel, "agent-skills", "skills must be a YAML list")
                )
            else:
                for skill in skills:
                    if skill in PROJECT_SKILLS:
                        findings.append(
                            Finding(
                                rel,
                                "agent-skill-project",
                                f"project skill {skill!r} must not be assigned",
                            )
                        )
                    elif skill not in installed:
                        findings.append(
                            Finding(rel, "agent-skill", f"unknown skill {skill!r}")
                        )
                if skills and "Skill" not in tool_items:
                    findings.append(
                        Finding(
                            rel,
                            "agent-skill-tool",
                            "Skill must be in tools when skills are listed",
                        )
                    )
    return findings
