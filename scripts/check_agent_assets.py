#!/usr/bin/env python3
"""Validate repository agent-team assets.

Checks symlinks, Claude settings, agent and command frontmatter, pipeline
templates, vendored skill hashes, and gitignore rules for the .agents/
pipeline. Python stdlib only.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import markdown_policy

REPO_ROOT = Path(__file__).resolve().parent.parent

SETTINGS_ENV = {
    "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1",
    "CLAUDE_CODE_ENABLE_TODO_TOOLS": "1",
}

SYMLINKS = {
    ".claude/agents": ("../.agents/agents", ".agents/agents"),
    ".claude/commands": ("../.agents/commands", ".agents/commands"),
    ".claude/skills": ("../.agents/skills", ".agents/skills"),
}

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

AGENT_NAME_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
AGENT_TOOL_RE = re.compile(r"^Agent\((.*)\)$")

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

GITIGNORE_ENTRY = ".agents/runs/"
REQUIRED_SKILLS = (
    "brainstorming",
    "receiving-code-review",
    "verification-before-completion",
    "writing-plans",
)


@dataclass(frozen=True)
class Finding:
    path: str
    rule: str
    message: str

    def __str__(self) -> str:
        return f"{self.path}: {self.rule}: {self.message}"


def _parse_frontmatter(text: str) -> tuple[dict[str, str | list[str]] | None, str]:
    lines = text.splitlines()
    if not lines or lines[0] != "---":
        return None, ""
    try:
        end = lines.index("---", 1)
    except ValueError:
        return None, ""
    header = lines[1:end]
    fields: dict[str, str | list[str]] = {}
    remaining: list[str] = []
    index = 0
    while index < len(header):
        line = header[index]
        match = re.match(r"^([A-Za-z_][\w-]*):[ \t]*$", line)
        if match is not None:
            items: list[str] = []
            lookahead = index + 1
            while lookahead < len(header):
                stripped = header[lookahead].strip()
                if not stripped:
                    lookahead += 1
                    continue
                if stripped.startswith("- "):
                    item = stripped[2:].strip().strip("\"'")
                    if item:
                        items.append(item)
                    lookahead += 1
                    continue
                break
            if items:
                fields[match.group(1)] = items
                index = lookahead
                continue
        remaining.append(line)
        index += 1
    try:
        fields.update(dict(markdown_policy._parse_frontmatter_fields(remaining)))
    except markdown_policy.FrontmatterError:
        return None, ""
    body = "\n".join(lines[end + 1 :]).strip()
    return fields, body


def _scalar(fields: dict[str, str | list[str]], key: str) -> str:
    value = fields.get(key, "")
    return value if isinstance(value, str) else ""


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


def check_settings(root: Path) -> list[Finding]:
    rel = ".claude/settings.json"
    path = root / rel
    if not path.is_file():
        return [Finding(rel, "settings", "missing")]
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return [Finding(rel, "settings", f"invalid JSON: {exc}")]
    if not isinstance(data, dict) or not isinstance(data.get("env"), dict):
        return [Finding(rel, "settings", "must contain an env object")]
    findings: list[Finding] = []
    env = data["env"]
    for key, expected in SETTINGS_ENV.items():
        if env.get(key) != expected:
            findings.append(Finding(rel, "settings", f"env.{key} must be {expected!r}"))
    return findings


def _installed_skills(root: Path) -> set[str]:
    directory = root / ".agents/skills"
    if not directory.is_dir():
        return set()
    return {
        path.parent.name
        for path in directory.glob("*/SKILL.md")
        if path.is_file()
    }


def computed_skill_hash(skill_dir: Path) -> str:
    """Reproduce the skills CLI computedHash over a skill folder."""
    files: list[tuple[str, Path]] = []
    for path in skill_dir.rglob("*"):
        if not path.is_file():
            continue
        relative = path.relative_to(skill_dir).as_posix()
        if relative == "metadata.json":
            continue
        if any(
            part in {".git", "__pycache__", ".pypackages__"}
            for part in relative.split("/")
        ):
            continue
        files.append((relative, path))
    files.sort(key=lambda item: item[0].encode("utf-8"))
    digest = hashlib.sha256()
    for relative, path in files:
        data = path.read_bytes()
        if b"\x00" not in data:
            data = data.replace(b"\r\n", b"\n")
        digest.update(relative.encode("utf-8"))
        digest.update(b"\x00")
        digest.update(str(len(data)).encode("ascii"))
        digest.update(b"\x00")
        digest.update(data)
    return digest.hexdigest()


def check_skills(root: Path) -> list[Finding]:
    base = root / ".agents/skills"
    findings: list[Finding] = []
    if not base.is_dir():
        findings.append(Finding(".agents/skills", "skills-missing", "missing .agents/skills"))
    for name in REQUIRED_SKILLS:
        skill_dir = base / name
        skill_file = skill_dir / "SKILL.md"
        rel = f".agents/skills/{name}/SKILL.md"
        if not skill_file.is_file():
            findings.append(Finding(rel, "skill-missing", "missing vendored skill"))
        else:
            fields, _body = _parse_frontmatter(skill_file.read_text(encoding="utf-8"))
            if fields is None:
                findings.append(
                    Finding(rel, "skill-frontmatter", "missing or invalid frontmatter")
                )
            else:
                if _scalar(fields, "name") != name:
                    findings.append(
                        Finding(rel, "skill-frontmatter", f"name must be {name!r}")
                    )
                if not _scalar(fields, "description"):
                    findings.append(
                        Finding(rel, "skill-frontmatter", "description must not be empty")
                    )
    license_path = base / "LICENSE"
    if not license_path.is_file():
        findings.append(Finding(".agents/skills/LICENSE", "skill-license", "missing LICENSE"))
    else:
        license_text = license_path.read_text(encoding="utf-8")
        if "MIT License" not in license_text or "Jesse Vincent" not in license_text:
            findings.append(
                Finding(
                    ".agents/skills/LICENSE",
                    "skill-license",
                    "must contain upstream MIT license and copyright",
                )
            )
    if not (base / "README.md").is_file():
        findings.append(Finding(".agents/skills/README.md", "skill-readme", "missing README"))
    lock_rel = "skills-lock.json"
    lock_path = root / lock_rel
    if not lock_path.is_file():
        findings.append(Finding(lock_rel, "skills-lock", "missing lock file"))
    else:
        try:
            lock = json.loads(lock_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            findings.append(Finding(lock_rel, "skills-lock", f"invalid JSON: {exc}"))
        else:
            entries = lock.get("skills") if isinstance(lock, dict) else None
            if not isinstance(entries, dict):
                findings.append(
                    Finding(lock_rel, "skills-lock", "must contain a skills object")
                )
            else:
                for name in REQUIRED_SKILLS:
                    skill_dir = base / name
                    entry = entries.get(name)
                    if not isinstance(entry, dict):
                        findings.append(
                            Finding(lock_rel, "skills-lock", f"missing entry for {name!r}")
                        )
                        continue
                    if entry.get("source") != "obra/superpowers":
                        findings.append(
                            Finding(
                                lock_rel,
                                "skills-lock",
                                f"{name!r} source must be 'obra/superpowers'",
                            )
                        )
                    if not re.fullmatch(r"[0-9a-f]{40}", str(entry.get("commit", ""))):
                        findings.append(
                            Finding(
                                lock_rel,
                                "skills-lock",
                                f"{name!r} must pin a full commit SHA",
                            )
                        )
                    if not entry.get("computedHash"):
                        findings.append(
                            Finding(
                                lock_rel,
                                "skills-lock",
                                f"{name!r} must include computedHash",
                            )
                        )
                    elif skill_dir.is_dir():
                        actual_hash = computed_skill_hash(skill_dir)
                        if actual_hash != entry.get("computedHash"):
                            findings.append(
                                Finding(
                                    lock_rel,
                                    "skills-lock",
                                    f"{name!r} content does not match computedHash",
                                )
                            )
    return findings


def check_agents(root: Path) -> list[Finding]:
    directory = root / ".agents/agents"
    paths = sorted(directory.glob("*.md")) if directory.is_dir() else []
    if not paths:
        return [Finding(".agents/agents", "agents-empty", "no agent definitions found")]
    installed_skills = _installed_skills(root)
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
        fields, _body = _parse_frontmatter(path.read_text(encoding="utf-8"))
        if fields is None:
            findings.append(
                Finding(rel, "agent-frontmatter", "missing or invalid frontmatter")
            )
            continue
        name = _scalar(fields, "name")
        if not AGENT_NAME_RE.match(name):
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
                if name != "team-lead":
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
        skills = fields.get("skills", [])
        if skills and not isinstance(skills, list):
            findings.append(
                Finding(rel, "agent-skills", "skills must be a YAML list")
            )
        elif isinstance(skills, list):
            for skill in skills:
                if skill not in installed_skills:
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


def check_gitignore(root: Path) -> list[Finding]:
    path = root / ".gitignore"
    if not path.is_file():
        return [Finding(".gitignore", "gitignore", "missing .gitignore")]
    lines = {line.strip() for line in path.read_text(encoding="utf-8").splitlines()}
    if GITIGNORE_ENTRY not in lines:
        return [Finding(".gitignore", "gitignore", f"must ignore {GITIGNORE_ENTRY}")]
    return []


def check_root(root: Path) -> list[Finding]:
    findings: list[Finding] = []
    findings.extend(check_symlinks(root))
    findings.extend(check_settings(root))
    findings.extend(check_skills(root))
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


if __name__ == "__main__":
    sys.exit(main())
