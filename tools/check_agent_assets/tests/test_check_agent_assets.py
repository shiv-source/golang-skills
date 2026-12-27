#!/usr/bin/env python3
"""Tests for repository agent asset checks."""

from __future__ import annotations

import contextlib
import copy
import io
import json
import os
import re
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT))

from tools import check_agent_assets as checker
from tools.check_agent_assets.agents import (
    AGENT_PROMPT_CEILINGS,
    AGENT_PROMPT_DEFAULT_CEILING,
    check_agents,
    raw_char_count,
)
from tools.check_agent_assets.commands import (
    COMMAND_CEILINGS,
    COMMAND_DEFAULT_CEILING,
    check_commands,
)
from tools.check_agent_assets.constants import (
    AGENTS_MD_CEILING,
    PROJECT_REFERENCE_CEILING,
    PROJECT_SKILL_CEILING,
    PROJECT_SKILL_REFERENCES,
    PROJECT_SKILLS,
)
from tools.check_agent_assets.sizes import check_sizes

COMMIT = "522986dabe61efd8bee711a6ffe30df679cf6195"
OTHER_COMMIT = "b" * 40
VENDORED_SKILLS = (
    "brainstorming",
    "receiving-code-review",
    "verification-before-completion",
    "writing-plans",
)
COORDINATION = "SendMessage, TaskCreate, TaskGet, TaskList, TaskUpdate"
REQUIRED_COMMANDS = ("team.md", "team-discuss.md")
LEAD_ROLE = ".agents/agents/team-lead.md"


class AgentAssetsTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.build_valid_fixture()

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def write(self, relative: str, text: str) -> Path:
        path = self.root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return path

    def write_bytes(self, relative: str, data: bytes) -> Path:
        path = self.root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return path

    def load_lock(self) -> dict:
        return json.loads((self.root / "skills-lock.json").read_text(encoding="utf-8"))

    def write_lock(self, data: object) -> None:
        self.write("skills-lock.json", json.dumps(data))

    def write_agent(
        self, name: str, tools: str, *, skills_block: str = ""
    ) -> None:
        self.write(
            f".agents/agents/{name}.md",
            "---\n"
            f"name: {name}\n"
            "description: Use when testing.\n"
            f"tools: {tools}\n"
            f"{skills_block}"
            "model: inherit\n"
            "---\n\nPrompt.\n",
        )

    def agent_fixture_text(self, name: str) -> str:
        tools = (
            "Read, Skill, Agent(helper)"
            if name == "team-lead"
            else f"Read, {COORDINATION}"
        )
        return (
            "---\n"
            f"name: {name}\n"
            "description: Use when testing.\n"
            f"tools: {tools}\n"
            "model: inherit\n"
            "---\n\nPrompt.\n"
        )

    def command_fixture_text(self) -> str:
        return (
            "---\n"
            "description: Run a command\n"
            "disable-model-invocation: true\n"
            "---\n\n"
            f"Adopt `{LEAD_ROLE}` and run the task.\n"
        )

    def write_sized(self, relative: str, base: str, size: int) -> Path:
        self.assertGreaterEqual(size, len(base))
        return self.write(relative, base + "x" * (size - len(base)))

    def agents_md_fixture_text(self) -> str:
        return "# AGENTS.md\n\nRepository contract.\n"

    def project_skill_fixture_text(
        self, name: str = "golang-skills-maintainer"
    ) -> str:
        return (
            "---\n"
            f"name: {name}\n"
            f"description: Use when testing {name}.\n"
            "metadata:\n"
            "  internal: true\n"
            "---\n\n"
            "Project skill prompt.\n"
        )

    def reference_fixture_text(self, name: str) -> str:
        return f"# {name}\n\nReference.\n"

    def build_valid_fixture(self) -> None:
        self.write("AGENTS.md", self.agents_md_fixture_text())
        self.write(
            ".claude/settings.json",
            json.dumps(
                {
                    "env": {
                        "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1",
                        "CLAUDE_CODE_ENABLE_TODO_TOOLS": "1",
                    }
                }
            ),
        )
        self.write(
            ".agents/agents/team-lead.md",
            "---\nname: team-lead\ndescription: Use when coordinating a team.\n"
            "tools: Read, Skill, Agent(helper)\n"
            "skills:\n  - brainstorming\n"
            "model: inherit\n---\n\nLead prompt.\n",
        )
        self.write(
            ".agents/agents/helper.md",
            "---\nname: helper\ndescription: Use when assisting the team.\n"
            "tools: Read, Skill, SendMessage, TaskCreate, TaskGet, TaskList, TaskUpdate\n"
            "skills:\n  - receiving-code-review\n"
            "model: inherit\n---\n\nHelper prompt.\n",
        )
        for name in VENDORED_SKILLS:
            self.write(
                f".agents/skills/{name}/SKILL.md",
                f"---\nname: {name}\ndescription: Use when testing {name}.\n---\n\nSkill prompt.\n",
            )
        for name in checker.PROJECT_SKILLS:
            self.write(
                f".agents/skills/{name}/SKILL.md",
                self.project_skill_fixture_text(name),
            )
            for reference in checker.PROJECT_SKILL_REFERENCES[name]:
                self.write(
                    f".agents/skills/{name}/references/{reference}",
                    self.reference_fixture_text(reference),
                )
        self.write(
            ".agents/skills/LICENSE",
            "MIT License\n\nCopyright (c) 2025 Jesse Vincent\n",
        )
        self.write(
            ".agents/skills/README.md",
            f"# Vendored agent skills\n\nPinned commit: `{COMMIT}`\n",
        )
        self.write(
            "docs/agent-teams.md",
            f"# Agent teams\n\nVendored skills pinned at `{COMMIT}`.\n",
        )
        self.write(
            "skills-lock.json",
            json.dumps(
                {
                    "version": 2,
                    "skills": {
                        name: {
                            "commit": COMMIT,
                            "computedHash": checker.computed_skill_hash(
                                self.root / ".agents/skills" / name
                            ),
                            "ref": COMMIT,
                            "skillPath": f"skills/{name}/SKILL.md",
                            "source": "obra/superpowers",
                            "sourceType": "github",
                        }
                        for name in VENDORED_SKILLS
                    },
                }
            ),
        )
        self.write(
            ".agents/commands/team.md",
            "---\ndescription: Start a run\ndisable-model-invocation: true\n---\n\n"
            "Adopt `.agents/agents/team-lead.md` and run the task.\n",
        )
        self.write(
            ".agents/commands/team-discuss.md",
            "---\ndescription: Discuss a feature\ndisable-model-invocation: true\n---\n\n"
            "Adopt `.agents/agents/team-lead.md` and run a design-only discussion.\n",
        )
        for filename, sections in checker.TEMPLATE_SECTIONS.items():
            self.write(
                f".agents/templates/{filename}",
                "# Template\n\n" + "\n\n".join(sections) + "\n",
            )
        self.write(
            ".gitignore",
            "# local scratch\n"
            ".agents-runs/\n"
            ".plans/\n"
            ".superpowers/\n"
            ".playwright-mcp/\n",
        )
        (self.root / ".claude").mkdir(parents=True, exist_ok=True)
        os.symlink("../.agents/agents", self.root / ".claude/agents")
        os.symlink("../.agents/commands", self.root / ".claude/commands")
        os.symlink("../.agents/skills", self.root / ".claude/skills")

    def findings(self) -> list[checker.Finding]:
        return checker.check_root(self.root)

    def rules(self) -> list[str]:
        return [finding.rule for finding in self.findings()]

    def read_required_commands(self) -> dict[str, str]:
        return {
            name: (self.root / ".agents/commands" / name).read_text(encoding="utf-8")
            for name in REQUIRED_COMMANDS
        }

    def test_valid_fixture_passes(self) -> None:
        self.assertEqual(self.rules(), [])

    def test_bad_symlink_is_flagged(self) -> None:
        (self.root / ".claude/agents").unlink()
        (self.root / ".claude/agents").mkdir()
        self.assertIn("symlink", self.rules())

    def test_symlink_wrong_raw_target_and_dangling_are_flagged(self) -> None:
        cases = [
            (".claude/agents", "./../.agents/agents"),
            (".claude/commands", "../.agents/missing"),
            (".claude/agents", "../.agents/commands"),
        ]
        for link_rel, target in cases:
            with self.subTest(link=link_rel, target=target):
                link = self.root / link_rel
                original = checker.SYMLINKS[link_rel][0]
                link.unlink()
                os.symlink(target, link)
                try:
                    findings = self.findings()
                    self.assertTrue(findings)
                    self.assertEqual(
                        {finding.rule for finding in findings}, {"symlink"}
                    )
                    self.assertTrue(
                        all(finding.path == link_rel for finding in findings)
                    )
                finally:
                    link.unlink()
                    os.symlink(original, link)

    def test_invalid_and_incomplete_settings_are_flagged(self) -> None:
        self.write(".claude/settings.json", "{")
        self.assertIn("settings", self.rules())
        self.write(
            ".claude/settings.json",
            json.dumps({"env": {"CLAUDE_CODE_ENABLE_TODO_TOOLS": "1"}}),
        )
        self.assertIn("settings", self.rules())

    def test_missing_settings_file_is_flagged(self) -> None:
        (self.root / ".claude/settings.json").unlink()
        findings = self.findings()
        self.assertEqual([finding.rule for finding in findings], ["settings"])
        self.assertIn("missing", findings[0].message)

    def test_settings_rejects_extra_keys_and_wrong_values(self) -> None:
        good_env = {
            "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1",
            "CLAUDE_CODE_ENABLE_TODO_TOOLS": "1",
        }
        cases = [
            (
                "wrong value",
                {
                    "env": {
                        **good_env,
                        "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "0",
                    }
                },
                "env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS must be '1'",
            ),
            (
                "numeric value",
                {"env": {**good_env, "CLAUDE_CODE_ENABLE_TODO_TOOLS": 1}},
                "env.CLAUDE_CODE_ENABLE_TODO_TOOLS must be '1'",
            ),
            (
                "missing env key",
                {"env": {"CLAUDE_CODE_ENABLE_TODO_TOOLS": "1"}},
                "env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS must be '1'",
            ),
            (
                "extra env key",
                {"env": {**good_env, "EXTRA": "1"}},
                "unexpected env keys: EXTRA",
            ),
            (
                "extra top-level key",
                {"env": good_env, "permissions": {}},
                "unexpected top-level keys: permissions",
            ),
            ("non-dict env", {"env": []}, "must contain an env object"),
            ("missing env", {}, "must contain an env object"),
            ("non-dict top-level", [], "must be a JSON object"),
        ]
        for label, payload, expected in cases:
            with self.subTest(label=label):
                self.write(".claude/settings.json", json.dumps(payload))
                findings = self.findings()
                self.assertTrue(findings)
                self.assertTrue(
                    all(finding.rule == "settings" for finding in findings), findings
                )
                self.assertTrue(
                    any(expected in finding.message for finding in findings),
                    findings,
                )

    def test_agent_name_description_and_model_are_checked(self) -> None:
        self.write(
            ".agents/agents/helper.md",
            "---\nname: wrong\ndescription: Helps the team.\n"
            f"tools: Read, {COORDINATION}\nmodel: sonnet\n---\n\nPrompt.\n",
        )
        rules = self.rules()
        for rule in ("agent-name", "agent-description", "agent-model"):
            self.assertIn(rule, rules)

    def test_invalid_agent_name_format_is_flagged(self) -> None:
        names = ["Bad_Name", "bad name", "bad--name", "helper\n"]
        for name in names:
            with self.subTest(name=name):
                self.write(
                    ".agents/agents/helper.md",
                    "---\n"
                    f"name: {json.dumps(name)}\n"
                    "description: Use when testing.\n"
                    f"tools: {COORDINATION}\n"
                    "model: inherit\n---\n\nPrompt.\n",
                )
                findings = self.findings()
                self.assertEqual([finding.rule for finding in findings], ["agent-name"])
                self.assertIn("invalid agent name", findings[0].message)

    def test_empty_tools_is_flagged(self) -> None:
        cases = [
            "---\nname: helper\ndescription: Use when testing.\n"
            "model: inherit\n---\n\nPrompt.\n",
            "---\nname: helper\ndescription: Use when testing.\n"
            "tools:\nmodel: inherit\n---\n\nPrompt.\n",
            '---\nname: helper\ndescription: Use when testing.\n'
            'tools: ""\nmodel: inherit\n---\n\nPrompt.\n',
        ]
        for content in cases:
            with self.subTest(content=content):
                self.write(".agents/agents/helper.md", content)
                findings = self.findings()
                self.assertEqual([finding.rule for finding in findings], ["agent-tool"])

    def test_unknown_tool_and_unknown_handle_are_flagged(self) -> None:
        self.write(
            ".agents/agents/team-lead.md",
            "---\nname: team-lead\ndescription: Use when coordinating a team.\n"
            "tools: Read, Teleport, Agent(missing)\nmodel: inherit\n---\n\nPrompt.\n",
        )
        rules = self.rules()
        self.assertIn("agent-tool", rules)
        self.assertIn("agent-handle", rules)

    def test_empty_agent_call_is_flagged(self) -> None:
        for call in ("Agent()", "Agent( )"):
            with self.subTest(call=call):
                self.write_agent("team-lead", f"Read, Skill, {call}")
                findings = self.findings()
                self.assertEqual([finding.rule for finding in findings], ["agent-handle"])
                self.assertIn("at least one handle", findings[0].message)

    def test_only_team_lead_may_invoke_agent(self) -> None:
        self.write(
            ".agents/agents/helper.md",
            "---\nname: helper\ndescription: Use when assisting the team.\n"
            f"tools: Read, Agent(team-lead), {COORDINATION}\n"
            "model: inherit\n---\n\nPrompt.\n",
        )
        self.assertIn("agent-handle-scope", self.rules())

    def test_quoted_and_folded_descriptions_are_supported(self) -> None:
        self.write(
            ".agents/agents/team-lead.md",
            "---\nname: team-lead\n"
            'description: "Use when coordinating a team."\n'
            "tools: Read, Agent(helper)\nmodel: inherit\n---\n\nLead prompt.\n",
        )
        self.write(
            ".agents/agents/helper.md",
            "---\nname: helper\ndescription: >-\n  Use when assisting\n  the team.\n"
            f"tools: Read, {COORDINATION}\n"
            "model: inherit\n---\n\nHelper prompt.\n",
        )
        self.assertEqual(self.rules(), [])

    def test_required_team_lead_agent_and_team_command(self) -> None:
        (self.root / ".agents/agents/team-lead.md").unlink()
        self.write(
            ".agents/agents/helper.md",
            "---\nname: helper\ndescription: Use when assisting the team.\n"
            f"tools: Read, {COORDINATION}\n"
            "model: inherit\n---\n\nHelper prompt.\n",
        )
        (self.root / ".agents/commands/team.md").unlink()
        self.write(
            ".agents/commands/run.md",
            "---\ndescription: Start a run\ndisable-model-invocation: true\n---\n\nDo work.\n",
        )
        rules = self.rules()
        self.assertIn("agent-required", rules)
        self.assertIn("command-missing", rules)

    def test_command_requires_description_lead_role_and_explicit_invocation(self) -> None:
        self.write(".agents/commands/team.md", "---\n---\n\nDo work.\n")
        rules = self.rules()
        self.assertIn("command-frontmatter", rules)
        self.assertIn("command-lead-role", rules)
        self.assertIn("command-invocation", rules)

    def test_required_commands_missing_individually_and_together(self) -> None:
        expected = {
            "team.md": ".agents/commands/team.md",
            "team-discuss.md": ".agents/commands/team-discuss.md",
        }
        for name, path in expected.items():
            with self.subTest(missing=name):
                original = (self.root / path).read_text(encoding="utf-8")
                (self.root / path).unlink()
                try:
                    findings = self.findings()
                    self.assertEqual(
                        [(finding.path, finding.rule) for finding in findings],
                        [(path, "command-missing")],
                    )
                    self.assertEqual(
                        findings[0].message, f"{name} command is required"
                    )
                finally:
                    self.write(path, original)
        self.write(
            ".agents/commands/extra.md",
            "---\ndescription: Extra command\n---\n\nDo work.\n",
        )
        for path in expected.values():
            (self.root / path).unlink()
        findings = self.findings()
        self.assertEqual(
            sorted((finding.path, finding.rule) for finding in findings),
            sorted((path, "command-missing") for path in expected.values()),
        )
        self.assertEqual(
            sorted(finding.message for finding in findings),
            ["team-discuss.md command is required", "team.md command is required"],
        )

    def test_required_commands_missing_or_invalid_frontmatter(self) -> None:
        originals = self.read_required_commands()
        cases = {
            "missing": "# Command\n\nDo work.\n",
            "unclosed": "---\ndescription: Run\n\nDo work.\n",
            "invalid": "---\ndescription: Run\nnot a valid line\n---\n\nDo work.\n",
        }
        for name in REQUIRED_COMMANDS:
            path = f".agents/commands/{name}"
            for label, content in cases.items():
                with self.subTest(command=name, case=label):
                    self.write(path, content)
                    try:
                        findings = self.findings()
                        self.assertEqual(
                            [(finding.path, finding.rule) for finding in findings],
                            [(path, "command-frontmatter")],
                        )
                        self.assertIn(
                            "missing or invalid frontmatter", findings[0].message
                        )
                    finally:
                        self.write(path, originals[name])

    def test_required_commands_require_description(self) -> None:
        originals = self.read_required_commands()
        cases = {
            "missing": (
                "---\ndisable-model-invocation: true\n---\n\n"
                f"Adopt `{LEAD_ROLE}`.\n"
            ),
            "empty": (
                '---\ndescription: ""\ndisable-model-invocation: true\n---\n\n'
                f"Adopt `{LEAD_ROLE}`.\n"
            ),
        }
        for name in REQUIRED_COMMANDS:
            path = f".agents/commands/{name}"
            for label, content in cases.items():
                with self.subTest(command=name, case=label):
                    self.write(path, content)
                    try:
                        findings = self.findings()
                        self.assertEqual(
                            [(finding.path, finding.rule) for finding in findings],
                            [(path, "command-frontmatter")],
                        )
                        self.assertEqual(
                            findings[0].message, "description must not be empty"
                        )
                    finally:
                        self.write(path, originals[name])

    def test_required_commands_require_body(self) -> None:
        originals = self.read_required_commands()
        content = "---\ndescription: Run\ndisable-model-invocation: true\n---\n\n  \n"
        for name in REQUIRED_COMMANDS:
            path = f".agents/commands/{name}"
            with self.subTest(command=name):
                self.write(path, content)
                try:
                    findings = self.findings()
                    self.assertEqual(
                        [(finding.path, finding.rule) for finding in findings],
                        [(path, "command-body"), (path, "command-lead-role")],
                    )
                    self.assertEqual(
                        findings[0].message, "command body must not be empty"
                    )
                finally:
                    self.write(path, originals[name])

    def test_required_commands_must_adopt_team_lead(self) -> None:
        originals = self.read_required_commands()
        content = (
            "---\ndescription: Run\ndisable-model-invocation: true\n---\n\n"
            "Do work.\n"
        )
        for name in REQUIRED_COMMANDS:
            path = f".agents/commands/{name}"
            with self.subTest(command=name):
                self.write(path, content)
                try:
                    findings = self.findings()
                    self.assertEqual(
                        [(finding.path, finding.rule) for finding in findings],
                        [(path, "command-lead-role")],
                    )
                    self.assertEqual(
                        findings[0].message,
                        f"{name} command must adopt {LEAD_ROLE}",
                    )
                finally:
                    self.write(path, originals[name])

    def test_required_commands_require_explicit_invocation(self) -> None:
        originals = self.read_required_commands()
        cases = {
            "missing": (
                "---\ndescription: Run\n---\n\n"
                f"Adopt `{LEAD_ROLE}`.\n"
            ),
            "false": (
                "---\ndescription: Run\ndisable-model-invocation: false\n---\n\n"
                f"Adopt `{LEAD_ROLE}`.\n"
            ),
        }
        for name in REQUIRED_COMMANDS:
            path = f".agents/commands/{name}"
            for label, content in cases.items():
                with self.subTest(command=name, case=label):
                    self.write(path, content)
                    try:
                        findings = self.findings()
                        self.assertEqual(
                            [(finding.path, finding.rule) for finding in findings],
                            [(path, "command-invocation")],
                        )
                        self.assertEqual(
                            findings[0].message,
                            f"{name} command must set disable-model-invocation: true",
                        )
                    finally:
                        self.write(path, originals[name])

    def test_extra_command_without_lead_role_or_invocation_is_not_flagged(self) -> None:
        self.write(
            ".agents/commands/extra.md",
            "---\ndescription: Run a custom command\n---\n\nDo custom work.\n",
        )
        self.assertEqual(self.rules(), [])

    def test_extra_command_keeps_only_generic_checks(self) -> None:
        self.write(".agents/commands/extra.md", "---\n---\n")
        findings = self.findings()
        self.assertEqual(
            [(finding.path, finding.rule) for finding in findings],
            [
                (".agents/commands/extra.md", "command-frontmatter"),
                (".agents/commands/extra.md", "command-body"),
            ],
        )

    def test_malformed_frontmatter_is_flagged(self) -> None:
        cases = [
            "---\nname: helper\ndescription: Use when testing.\nmodel: inherit\n",
            "---\nname: helper\nnot a valid line\ndescription: Use when testing.\n"
            "model: inherit\n---\n\nPrompt.\n",
            "name: helper\n",
        ]
        for content in cases:
            with self.subTest(content=content):
                self.write(".agents/agents/helper.md", content)
                self.assertIn("agent-frontmatter", self.rules())

    def test_specialist_missing_coordination_tools_is_flagged(self) -> None:
        cases = [
            ("Read", ["SendMessage", "TaskCreate", "TaskGet", "TaskList", "TaskUpdate"]),
            (
                "Read, TaskCreate, TaskGet, TaskList, TaskUpdate",
                ["SendMessage"],
            ),
            ("Read, SendMessage, TaskGet, TaskList", ["TaskCreate", "TaskUpdate"]),
        ]
        for tools, missing in cases:
            with self.subTest(tools=tools):
                self.write_agent("helper", tools)
                findings = self.findings()
                self.assertEqual(
                    [finding.rule for finding in findings], ["agent-coordination"]
                )
                self.assertEqual(
                    findings[0].message,
                    "specialist must list coordination tools: " + ", ".join(missing),
                )

    def test_team_lead_is_exempt_from_coordination_requirement(self) -> None:
        for tools in ("Read, Write", "Read, Skill, Agent(helper)"):
            with self.subTest(tools=tools):
                self.write_agent("team-lead", tools)
                self.assertEqual(self.rules(), [])

    def test_report_only_roles_cannot_list_edit_or_notebookedit(self) -> None:
        base_tools = f"Read, Write, {COORDINATION}"
        for role in sorted(checker.REPORT_ONLY_ROLES):
            path = self.root / f".agents/agents/{role}.md"
            with self.subTest(role=role, allowed=True):
                self.write_agent(role, base_tools)
                self.assertEqual(self.rules(), [])
            for tool in ("Edit", "NotebookEdit"):
                with self.subTest(role=role, tool=tool):
                    self.write_agent(role, f"{base_tools}, {tool}")
                    findings = self.findings()
                    self.assertEqual(
                        [finding.rule for finding in findings], ["agent-readonly"]
                    )
                    self.assertIn(tool, findings[0].message)
            path.unlink()

    def test_bash_cannot_be_combined_with_grep_or_glob(self) -> None:
        base = f"Read, {COORDINATION}"
        for tool in ("Grep", "Glob"):
            with self.subTest(tool=tool):
                self.write_agent("helper", f"{base}, Bash, {tool}")
                findings = self.findings()
                self.assertEqual(
                    [finding.rule for finding in findings], ["agent-tool-conflict"]
                )
                self.assertEqual(
                    findings[0].message, f"Bash cannot be combined with {tool}"
                )
        self.write_agent("helper", base)
        self.write_agent("verifier", f"{base}, Bash")
        self.assertEqual(self.rules(), [])

    def test_flow_list_skills_are_supported(self) -> None:
        self.write(
            ".agents/agents/team-lead.md",
            "---\nname: team-lead\ndescription: Use when coordinating a team.\n"
            "tools: Read, Skill, Agent(helper)\n"
            "skills: [brainstorming, writing-plans]\n"
            "model: inherit\n---\n\nLead prompt.\n",
        )
        self.assertEqual(self.rules(), [])

    def test_flow_list_quoted_items_and_trailing_comment_are_supported(self) -> None:
        self.write_agent(
            "helper",
            f"Read, Skill, {COORDINATION}",
            skills_block=(
                "skills: [\"receiving-code-review\", "
                "'verification-before-completion'] # note\n"
            ),
        )
        self.assertEqual(self.rules(), [])

    def test_empty_flow_list_is_supported(self) -> None:
        self.write_agent("helper", COORDINATION, skills_block="skills: []\n")
        self.assertEqual(self.rules(), [])

    def test_block_list_comments_blank_lines_quotes_and_trailing_comments_are_supported(
        self,
    ) -> None:
        self.write_agent(
            "helper",
            f"Read, Skill, {COORDINATION}",
            skills_block=(
                "skills:\n"
                "  # leading comment\n"
                '  - "receiving-code-review" # inline note\n'
                "\n"
                "  - 'verification-before-completion' # quoted note\n"
                "  - brainstorming # plain note\n"
                "# trailing comment\n"
            ),
        )
        self.assertEqual(self.rules(), [])
        self.write_agent(
            "helper",
            f"Read, Skill, {COORDINATION}",
            skills_block=(
                "skills:\n"
                "- brainstorming\n"
                "- writing-plans\n"
            ),
        )
        self.assertEqual(self.rules(), [])

    def test_invalid_skills_lists_are_rejected_clearly(self) -> None:
        cases = [
            ("scalar", "skills: brainstorming\n", "skills must be a YAML list"),
            ("null scalar", "skills: null\n", "skills must be a YAML list"),
            ("empty block", "skills:\n", "use `[]` for an empty list"),
            (
                "empty block with comment",
                "skills:\n  # nothing\n",
                "use `[]` for an empty list",
            ),
            ("unclosed flow", "skills: [brainstorming\n", "unclosed flow list"),
            (
                "multiline flow",
                "skills: [brainstorming,\n  receiving-code-review]\n",
                "unclosed flow list",
            ),
            ("trailing comma", "skills: [brainstorming,]\n", "empty item"),
            (
                "empty flow item",
                "skills: [brainstorming, , writing-plans]\n",
                "empty item",
            ),
            ("leading empty flow item", "skills: [, brainstorming]\n", "empty item"),
            (
                "nested list",
                "skills: [[brainstorming]]\n",
                "nested values are not supported",
            ),
            (
                "nested mapping",
                "skills: [{a: b}]\n",
                "nested values are not supported",
            ),
            (
                "flow mapping item",
                "skills: [a: b]\n",
                "mappings are not supported",
            ),
            (
                "comment inside flow",
                "skills: [brainstorming # note]\n",
                "comments inside flow lists are not supported",
            ),
            (
                "unterminated double quote",
                'skills: ["brainstorming]\n',
                "unterminated quoted item",
            ),
            (
                "unterminated block quote",
                'skills:\n  - "brainstorming\n',
                "unterminated double-quoted item",
            ),
            (
                "trailing junk after quote",
                'skills: ["brainstorming" junk]\n',
                "trailing content after quoted item",
            ),
            (
                "trailing junk after block quote",
                'skills:\n  - "brainstorming" junk\n',
                "trailing content after quoted item",
            ),
            ("empty block item dash", "skills:\n  -\n", "empty item"),
            ("empty block item dash space", "skills:\n  - \n", "empty item"),
        ]
        for label, skills_block, expected in cases:
            with self.subTest(label=label):
                self.write(
                    ".agents/agents/team-lead.md",
                    "---\nname: team-lead\ndescription: Use when coordinating a team.\n"
                    "tools: Read, Skill, Agent(helper)\n"
                    f"{skills_block}"
                    "model: inherit\n---\n\nLead prompt.\n",
                )
                findings = self.findings()
                self.assertEqual(
                    [(finding.path, finding.rule) for finding in findings],
                    [(".agents/agents/team-lead.md", "agent-skills")],
                    msg=f"unexpected findings: {findings}",
                )
                self.assertIn(expected, findings[0].message)

    def test_skills_must_be_a_yaml_list(self) -> None:
        self.write(
            ".agents/agents/team-lead.md",
            "---\nname: team-lead\ndescription: Use when coordinating a team.\n"
            "tools: Read, Skill, Agent(helper)\n"
            "skills: brainstorming\n"
            "model: inherit\n---\n\nLead prompt.\n",
        )
        self.assertIn("agent-skills", self.rules())

    def test_assigned_skills_exist_and_require_skill_tool(self) -> None:
        self.write(
            ".agents/agents/helper.md",
            "---\nname: helper\ndescription: Use when assisting the team.\n"
            f"tools: Read, {COORDINATION}\n"
            "skills:\n  - missing-skill\n"
            "model: inherit\n---\n\nHelper prompt.\n",
        )
        rules = self.rules()
        self.assertIn("agent-skill", rules)
        self.assertIn("agent-skill-tool", rules)

    def test_missing_template_section_is_flagged(self) -> None:
        self.write(
            ".agents/templates/handoff.md",
            "# Handoff\n\n## Goal and deliverable\n",
        )
        self.assertIn("template-section", self.rules())

    def test_missing_template_file_is_flagged(self) -> None:
        (self.root / ".agents/templates/release.md").unlink()
        findings = self.findings()
        self.assertEqual([finding.rule for finding in findings], ["template-missing"])
        self.assertEqual(findings[0].path, ".agents/templates/release.md")

    def test_missing_gitignore_file_is_flagged(self) -> None:
        (self.root / ".gitignore").unlink()
        findings = self.findings()
        self.assertEqual([finding.rule for finding in findings], ["gitignore"])
        self.assertIn("missing", findings[0].message)

    def test_missing_gitignore_entry_is_flagged(self) -> None:
        self.write(".gitignore", ".plans/\n")
        self.assertIn("gitignore", self.rules())

    def test_gitignore_requires_all_scratch_entries(self) -> None:
        entries = [
            ".agents-runs/",
            ".plans/",
            ".superpowers/",
            ".playwright-mcp/",
        ]
        self.assertEqual(list(checker.GITIGNORE_ENTRIES), entries)
        for missing in entries:
            with self.subTest(missing=missing):
                lines = ["# scratch"] + [entry for entry in entries if entry != missing]
                self.write(".gitignore", "\n".join(lines) + "\n")
                findings = self.findings()
                self.assertEqual([finding.rule for finding in findings], ["gitignore"])
                self.assertIn(f"must ignore {missing}", findings[0].message)

    def test_gitignore_rejects_unignore_negations(self) -> None:
        base = (
            ".agents-runs/\n"
            ".plans/\n"
            ".superpowers/\n"
            ".playwright-mcp/\n"
        )
        self.write(".gitignore", base + "!keep.txt\n")
        self.assertEqual(self.rules(), [])
        negations = [
            "!.agents-runs/",
            "!.agents-runs/**",
            "!.agents-runs/run.md",
            "!.plans",
            "!.plans/**",
            "!/.superpowers/",
            "!**/.playwright-mcp/",
        ]
        for negation in negations:
            with self.subTest(negation=negation):
                self.write(".gitignore", base + negation + "\n")
                findings = self.findings()
                self.assertEqual([finding.rule for finding in findings], ["gitignore"])
                self.assertIn("must not unignore", findings[0].message)

    def test_required_skills_license_lock_and_symlinks(self) -> None:
        (self.root / ".agents/skills/writing-plans/SKILL.md").unlink()
        (self.root / ".claude/skills").unlink()
        (self.root / ".claude/skills").mkdir()
        (self.root / ".agents/skills/LICENSE").unlink()
        rules = self.rules()
        for rule in ("skill-missing", "symlink", "skill-license", "skills-lock"):
            self.assertIn(rule, rules)

    def test_skill_frontmatter_name_is_checked(self) -> None:
        self.write(
            ".agents/skills/brainstorming/SKILL.md",
            "---\nname: wrong\ndescription: Use when testing.\n---\n\nPrompt.\n",
        )
        self.assertIn("skill-frontmatter", self.rules())

    def test_modified_vendored_skill_fails_hash(self) -> None:
        self.write(
            ".agents/skills/brainstorming/SKILL.md",
            "---\nname: brainstorming\ndescription: Use when testing brainstorming.\n---\n\nTampered.\n",
        )
        self.assertIn("skills-lock", self.rules())

    def test_project_skill_is_required(self) -> None:
        rel = ".agents/skills/golang-skills-maintainer/SKILL.md"
        (self.root / rel).unlink()
        findings = self.findings()
        self.assertEqual(
            [(finding.path, finding.rule) for finding in findings],
            [(rel, "skill-missing")],
        )

    def test_project_skill_frontmatter_is_validated(self) -> None:
        rel = ".agents/skills/golang-skills-maintainer/SKILL.md"
        cases = [
            (
                "missing frontmatter",
                "# No frontmatter\n",
                "missing or invalid frontmatter",
            ),
            (
                "wrong name",
                "---\nname: wrong\ndescription: Use when testing.\n---\n\nBody.\n",
                "name must be 'golang-skills-maintainer'",
            ),
            (
                "bad description prefix",
                "---\nname: golang-skills-maintainer\n"
                "description: Testing helper.\n---\n\nBody.\n",
                "description must start with 'Use when'",
            ),
            (
                "long description",
                "---\nname: golang-skills-maintainer\n"
                "description: Use when "
                + "x" * 1016
                + "\n---\n\nBody.\n",
                "description exceeds 1024 characters",
            ),
            (
                "invalid metadata mapping",
                "---\nname: golang-skills-maintainer\n"
                "description: Use when testing.\n"
                "metadata:\n  internal: [true]\n"
                "---\n\nBody.\n",
                "missing or invalid frontmatter",
            ),
        ]
        for label, text, expected in cases:
            with self.subTest(label=label):
                self.write(rel, text)
                findings = self.findings()
                self.assertEqual(
                    [(finding.path, finding.rule) for finding in findings],
                    [(rel, "skill-frontmatter")],
                )
                self.assertIn(expected, findings[0].message)

    def test_project_skill_required_references_are_validated(self) -> None:
        for name in PROJECT_SKILLS:
            for reference in PROJECT_SKILL_REFERENCES[name]:
                rel = f".agents/skills/{name}/references/{reference}"
                with self.subTest(skill=name, reference=reference):
                    (self.root / rel).unlink()
                    findings = self.findings()
                    self.assertEqual(
                        [(finding.path, finding.rule) for finding in findings],
                        [(rel, "skill-reference")],
                    )
                    self.write(rel, self.reference_fixture_text(reference))

    def test_project_skill_must_not_be_in_lock(self) -> None:
        baseline = self.load_lock()
        for name in PROJECT_SKILLS:
            with self.subTest(skill=name):
                data = copy.deepcopy(baseline)
                data["skills"][name] = {
                    "commit": COMMIT,
                    "computedHash": checker.computed_skill_hash(
                        self.root / ".agents/skills" / name
                    ),
                    "ref": COMMIT,
                    "skillPath": f"skills/{name}/SKILL.md",
                    "source": "obra/superpowers",
                    "sourceType": "github",
                }
                self.write_lock(data)
                findings = self.findings()
                self.assertEqual(
                    [(finding.path, finding.rule) for finding in findings],
                    [("skills-lock.json", "skills-lock")],
                )
                self.assertEqual(
                    findings[0].message,
                    f"unexpected skill entries: {name}",
                )

    def test_project_skill_cannot_be_assigned_to_agents(self) -> None:
        helper = ".agents/agents/helper.md"
        original = (self.root / helper).read_text(encoding="utf-8")
        for name in PROJECT_SKILLS:
            with self.subTest(skill=name):
                self.write_agent(
                    "helper",
                    f"Read, Skill, {COORDINATION}",
                    skills_block=f"skills:\n  - {name}\n",
                )
                findings = self.findings()
                self.assertEqual(
                    [(finding.path, finding.rule) for finding in findings],
                    [(helper, "agent-skill-project")],
                )
                self.write(helper, original)

    def test_unlisted_skill_directory_still_fails_after_allowlist(self) -> None:
        self.write(
            ".agents/skills/extra/SKILL.md",
            "---\nname: extra\ndescription: Use when testing extra.\n---\n\nExtra.\n",
        )
        findings = self.findings()
        self.assertEqual(
            [(finding.path, finding.rule) for finding in findings],
            [(".agents/skills/extra", "skill-extra")],
        )

    def test_malformed_lock_json_is_flagged(self) -> None:
        self.write("skills-lock.json", "{")
        findings = self.findings()
        self.assertEqual([finding.rule for finding in findings], ["skills-lock"])
        self.assertIn("invalid JSON", findings[0].message)

    def test_non_object_and_non_dict_lock_are_flagged(self) -> None:
        base = self.load_lock()
        non_dict_entry = copy.deepcopy(base)
        non_dict_entry["skills"]["brainstorming"] = "not-an-object"
        cases = [
            ("top-level list", [], "must be a JSON object"),
            (
                "skills list",
                {"version": 2, "skills": []},
                "must contain a skills object",
            ),
            ("missing skills", {"version": 2}, "must contain a skills object"),
            (
                "non-dict entry",
                non_dict_entry,
                "entry for 'brainstorming' must be an object",
            ),
        ]
        for label, data, expected in cases:
            with self.subTest(label=label):
                self.write_lock(data)
                findings = self.findings()
                self.assertEqual([finding.rule for finding in findings], ["skills-lock"])
                self.assertIn(expected, findings[0].message)

    def test_lock_version_and_top_level_keys_are_strict(self) -> None:
        base = self.load_lock()
        missing_version = copy.deepcopy(base)
        missing_version.pop("version")
        cases = [
            ("missing version", missing_version, "version must be 2"),
            ("version 1", {**base, "version": 1}, "version must be 2"),
            ("version string", {**base, "version": "2"}, "version must be 2"),
            ("version float", {**base, "version": 2.0}, "version must be 2"),
            ("version bool", {**base, "version": True}, "version must be 2"),
            ("version null", {**base, "version": None}, "version must be 2"),
            (
                "extra top-level key",
                {**base, "extra": True},
                "unexpected top-level keys: extra",
            ),
        ]
        for label, data, expected in cases:
            with self.subTest(label=label):
                self.write_lock(data)
                findings = self.findings()
                self.assertEqual([finding.rule for finding in findings], ["skills-lock"])
                self.assertIn(expected, findings[0].message)

    def test_lock_missing_required_fields_and_unknown_entry_fields(self) -> None:
        base = self.load_lock()
        for field in ("ref", "sourceType", "commit"):
            with self.subTest(missing=field):
                data = copy.deepcopy(base)
                del data["skills"]["brainstorming"][field]
                self.write_lock(data)
                findings = self.findings()
                self.assertEqual([finding.rule for finding in findings], ["skills-lock"])
                self.assertTrue(
                    any(
                        "missing fields" in finding.message and field in finding.message
                        for finding in findings
                    ),
                    findings,
                )
        with self.subTest(extra="extra"):
            data = copy.deepcopy(base)
            data["skills"]["brainstorming"]["extra"] = "x"
            self.write_lock(data)
            findings = self.findings()
            self.assertEqual([finding.rule for finding in findings], ["skills-lock"])
            self.assertIn("unexpected fields: extra", findings[0].message)

    def test_lock_provenance_fields_are_validated(self) -> None:
        base = self.load_lock()
        cases = [
            (
                "unsafe source",
                {"source": "bad source"},
                "source must be a safe owner/repo string",
            ),
            (
                "empty source",
                {"source": ""},
                "source must be a non-empty string",
            ),
            (
                "unsafe sourceType",
                {"sourceType": "git lab"},
                "sourceType must be a safe string",
            ),
            (
                "empty sourceType",
                {"sourceType": ""},
                "sourceType must be a non-empty string",
            ),
            (
                "short commit",
                {"commit": "522986d", "ref": "522986d"},
                "must pin a full 40-hex commit SHA",
            ),
            (
                "uppercase commit",
                {"commit": COMMIT.upper(), "ref": COMMIT.upper()},
                "must pin a full 40-hex commit SHA",
            ),
            (
                "long commit",
                {"commit": COMMIT + "0", "ref": COMMIT + "0"},
                "must pin a full 40-hex commit SHA",
            ),
            ("ref mismatch", {"ref": OTHER_COMMIT}, "ref must equal commit"),
            ("empty ref", {"ref": ""}, "ref must be a non-empty string"),
            (
                "empty skillPath",
                {"skillPath": ""},
                "skillPath must be a non-empty string",
            ),
            (
                "short hash",
                {"computedHash": "a" * 63},
                "computedHash must be a full 64-hex string",
            ),
            (
                "non-hex hash",
                {"computedHash": "g" * 64},
                "computedHash must be a full 64-hex string",
            ),
            (
                "wrong hash",
                {"computedHash": "0" * 64},
                "content does not match computedHash",
            ),
        ]
        for label, changes, expected in cases:
            with self.subTest(label=label):
                data = copy.deepcopy(base)
                data["skills"]["brainstorming"].update(changes)
                self.write_lock(data)
                findings = self.findings()
                self.assertEqual([finding.rule for finding in findings], ["skills-lock"])
                self.assertTrue(
                    any(expected in finding.message for finding in findings),
                    findings,
                )

    def test_lock_dynamic_skill_and_source_are_accepted(self) -> None:
        skill_text = (
            "---\nname: extra\ndescription: Use when testing extra.\n---\n\nExtra.\n"
        )
        self.write(".agents/skills/extra/SKILL.md", skill_text)
        data = copy.deepcopy(self.load_lock())
        data["skills"]["extra"] = {
            "commit": COMMIT,
            "computedHash": checker.computed_skill_hash(
                self.root / ".agents/skills/extra"
            ),
            "ref": COMMIT,
            "skillPath": "vendor/extra/SKILL.md",
            "source": "other/skills",
            "sourceType": "gitlab",
        }
        self.write_lock(data)
        self.assertEqual(self.findings(), [])

    def test_lock_entries_share_one_commit(self) -> None:
        data = copy.deepcopy(self.load_lock())
        data["skills"]["writing-plans"]["commit"] = OTHER_COMMIT
        data["skills"]["writing-plans"]["ref"] = OTHER_COMMIT
        self.write_lock(data)
        findings = self.findings()
        self.assertEqual([finding.rule for finding in findings], ["skills-lock"])
        self.assertIn("all entries must pin the same commit", findings[0].message)

    def test_lock_extra_entry_and_extra_skill_directory_are_flagged(self) -> None:
        data = copy.deepcopy(self.load_lock())
        data["skills"]["extra"] = {
            "commit": COMMIT,
            "computedHash": "0" * 64,
            "ref": COMMIT,
            "skillPath": "skills/extra/SKILL.md",
            "source": "obra/superpowers",
            "sourceType": "github",
        }
        self.write_lock(data)
        self.write(
            ".agents/skills/extra/SKILL.md",
            "---\nname: extra\ndescription: Use when testing extra.\n---\n\nExtra.\n",
        )
        findings = self.findings()
        self.assertEqual(
            [(finding.path, finding.rule) for finding in findings],
            [("skills-lock.json", "skills-lock")],
        )
        self.assertIn("content does not match computedHash", findings[0].message)

    def test_lock_symlink_hash_matches_js_policy(self) -> None:
        self.write("hash-fixture/SKILL.md", "hello\n")
        self.write("outside.txt", "outside\n")
        os.symlink(
            self.root / "outside.txt",
            self.root / "hash-fixture/link.txt",
        )
        self.write("hash-fixture/.git/config", "ignored\n")
        self.write("hash-fixture/__pycache__/x.pyc", "ignored\n")
        self.write("hash-fixture/sub/.pypackages__/y", "ignored\n")
        self.write("hash-fixture/metadata.json", "ignored\n")
        self.assertEqual(
            checker.computed_skill_hash(self.root / "hash-fixture"),
            "e89a4e45e0c8e8d871d53ddcd2f899f4dcb559b83cfc1779a6f0557a88286f19",
        )

    def test_lock_rejects_computed_hash_mismatch(self) -> None:
        base = self.load_lock()
        data = copy.deepcopy(base)
        data["skills"]["brainstorming"]["computedHash"] = "0" * 64
        self.write_lock(data)
        findings = self.findings()
        self.assertEqual([finding.rule for finding in findings], ["skills-lock"])
        self.assertIn("content does not match computedHash", findings[0].message)
        self.write_lock(base)
        self.write(
            ".agents/skills/brainstorming/SKILL.md",
            "---\nname: brainstorming\ndescription: Use when testing brainstorming.\n---\n\nTampered.\n",
        )
        findings = self.findings()
        self.assertEqual([finding.rule for finding in findings], ["skills-lock"])
        self.assertIn("content does not match computedHash", findings[0].message)

    def test_lock_commit_must_match_readme_and_agent_teams(self) -> None:
        self.write(
            ".agents/skills/README.md",
            f"# Vendored\n\nPinned at `{OTHER_COMMIT}`.\n",
        )
        findings = self.findings()
        self.assertEqual([finding.rule for finding in findings], ["skills-lock"])
        self.assertEqual(findings[0].path, ".agents/skills/README.md")
        self.assertIn(
            f"pinned commit {COMMIT} is not recorded", findings[0].message
        )
        self.write(
            ".agents/skills/README.md",
            f"# Vendored\n\nPinned at `{COMMIT}`.\n",
        )
        self.write(
            "docs/agent-teams.md",
            f"# Agent teams\n\nPinned at `{OTHER_COMMIT}`.\n",
        )
        findings = self.findings()
        self.assertEqual([finding.rule for finding in findings], ["skills-lock"])
        self.assertEqual(findings[0].path, "docs/agent-teams.md")
        self.assertIn(
            f"pinned commit {COMMIT} is not recorded", findings[0].message
        )
        (self.root / "docs/agent-teams.md").unlink()
        findings = self.findings()
        self.assertEqual([finding.rule for finding in findings], ["skills-lock"])
        self.assertEqual(findings[0].path, "docs/agent-teams.md")
        self.assertIn(
            "unable to verify pinned commit: missing file", findings[0].message
        )
        self.write(
            "docs/agent-teams.md",
            f"# Agent teams\n\nPinned at `{COMMIT}`.\n",
        )
        (self.root / ".agents/skills/README.md").unlink()
        findings = self.findings()
        by_key = {(finding.path, finding.rule): finding for finding in findings}
        self.assertIn((".agents/skills/README.md", "skill-readme"), by_key)
        self.assertIn((".agents/skills/README.md", "skills-lock"), by_key)
        self.assertIn(
            "unable to verify pinned commit: missing file",
            by_key[(".agents/skills/README.md", "skills-lock")].message,
        )

    def test_computed_skill_hash_normalizes_crlf_and_ignores_metadata(self) -> None:
        self.write_bytes("hash/lf/a.txt", b"line1\nline2\n")
        self.write_bytes("hash/lf/b.bin", b"\x00line1\r\nline2\r\n")
        self.write_bytes("hash/crlf/a.txt", b"line1\r\nline2\r\n")
        self.write_bytes("hash/crlf/b.bin", b"\x00line1\r\nline2\r\n")
        self.write_bytes("hash/crlf/metadata.json", b'{"different": true}\n')
        self.write_bytes("hash/crlf/__pycache__/x.pyc", b"cache")
        self.write_bytes("hash/binary/a.txt", b"line1\nline2\n")
        self.write_bytes("hash/binary/b.bin", b"\x00line1\nline2\n")
        lf = checker.computed_skill_hash(self.root / "hash/lf")
        crlf = checker.computed_skill_hash(self.root / "hash/crlf")
        binary = checker.computed_skill_hash(self.root / "hash/binary")
        self.assertEqual(lf, crlf)
        self.assertNotEqual(lf, binary)

    def test_cli_exit_codes_and_output(self) -> None:
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(checker.main([str(self.root)]), 0)
        self.assertEqual(out.getvalue(), "")
        self.write(".gitignore", ".plans/\n")
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(checker.main([str(self.root)]), 1)
        self.assertIn(".gitignore: gitignore:", out.getvalue())
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            self.assertEqual(checker.main([str(self.root / "missing")]), 2)
        self.assertIn("not a directory", err.getvalue())

    def test_cli_relative_root_is_resolved(self) -> None:
        original = os.getcwd()
        self.addCleanup(os.chdir, original)
        os.chdir(self.root.parent)
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(checker.main([self.root.name]), 0)
        self.assertEqual(out.getvalue(), "")
        os.chdir(self.root)
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(checker.main(["."]), 0)
        self.assertEqual(out.getvalue(), "")

    def test_current_repository_agent_and_command_assets_pass_size_checks(
        self,
    ) -> None:
        self.assertEqual(check_agents(REPO_ROOT), [])
        self.assertEqual(check_commands(REPO_ROOT), [])

    def test_ceiling_maps_cover_explicit_roles_and_commands(self) -> None:
        self.assertEqual(
            set(AGENT_PROMPT_CEILINGS),
            {
                "team-lead",
                "skill-architect",
                "golang-author",
                "package-author",
                "source-researcher",
                "repo-steward",
                "verifier",
                "reviewer",
            },
        )
        self.assertEqual(set(COMMAND_CEILINGS), set(REQUIRED_COMMANDS))

    def test_agent_prompt_ceiling_boundary_for_role_ceilings(self) -> None:
        for role, ceiling in sorted(AGENT_PROMPT_CEILINGS.items()):
            rel = f".agents/agents/{role}.md"
            base = self.agent_fixture_text(role)
            with self.subTest(role=role, chars=ceiling):
                self.write_sized(rel, base, ceiling)
                self.assertEqual(raw_char_count(self.root / rel), ceiling)
                self.assertEqual(self.rules(), [])
            with self.subTest(role=role, chars=ceiling + 1):
                self.write_sized(rel, base, ceiling + 1)
                self.assertEqual(raw_char_count(self.root / rel), ceiling + 1)
                findings = self.findings()
                self.assertEqual(
                    [(finding.path, finding.rule) for finding in findings],
                    [(rel, "agent-prompt-size")],
                )
                self.assertIn(f"{ceiling + 1} chars", findings[0].message)
                self.assertIn(f"ceiling {ceiling}", findings[0].message)
                self.write_sized(rel, base, ceiling)

    def test_agent_prompt_ceiling_boundary_for_default_ceiling(self) -> None:
        self.assertNotIn("helper", AGENT_PROMPT_CEILINGS)
        rel = ".agents/agents/helper.md"
        base = self.agent_fixture_text("helper")
        with self.subTest(chars=AGENT_PROMPT_DEFAULT_CEILING):
            self.write_sized(rel, base, AGENT_PROMPT_DEFAULT_CEILING)
            self.assertEqual(
                raw_char_count(self.root / rel), AGENT_PROMPT_DEFAULT_CEILING
            )
            self.assertEqual(self.rules(), [])
        with self.subTest(chars=AGENT_PROMPT_DEFAULT_CEILING + 1):
            self.write_sized(rel, base, AGENT_PROMPT_DEFAULT_CEILING + 1)
            self.assertEqual(
                raw_char_count(self.root / rel), AGENT_PROMPT_DEFAULT_CEILING + 1
            )
            findings = self.findings()
            self.assertEqual(
                [(finding.path, finding.rule) for finding in findings],
                [(rel, "agent-prompt-size")],
            )
            self.assertIn(
                f"{AGENT_PROMPT_DEFAULT_CEILING + 1} chars", findings[0].message
            )
            self.assertIn(
                f"ceiling {AGENT_PROMPT_DEFAULT_CEILING}", findings[0].message
            )

    def test_command_ceiling_boundary_for_required_commands(self) -> None:
        for name, ceiling in sorted(COMMAND_CEILINGS.items()):
            rel = f".agents/commands/{name}"
            base = self.command_fixture_text()
            with self.subTest(command=name, chars=ceiling):
                self.write_sized(rel, base, ceiling)
                self.assertEqual(raw_char_count(self.root / rel), ceiling)
                self.assertEqual(self.rules(), [])
            with self.subTest(command=name, chars=ceiling + 1):
                self.write_sized(rel, base, ceiling + 1)
                self.assertEqual(raw_char_count(self.root / rel), ceiling + 1)
                findings = self.findings()
                self.assertEqual(
                    [(finding.path, finding.rule) for finding in findings],
                    [(rel, "command-size")],
                )
                self.assertIn(f"{ceiling + 1} chars", findings[0].message)
                self.assertIn(f"ceiling {ceiling}", findings[0].message)
                self.write_sized(rel, base, ceiling)

    def test_command_ceiling_boundary_for_default_ceiling(self) -> None:
        self.assertNotIn("extra.md", COMMAND_CEILINGS)
        rel = ".agents/commands/extra.md"
        base = self.command_fixture_text()
        with self.subTest(chars=COMMAND_DEFAULT_CEILING):
            self.write_sized(rel, base, COMMAND_DEFAULT_CEILING)
            self.assertEqual(
                raw_char_count(self.root / rel), COMMAND_DEFAULT_CEILING
            )
            self.assertEqual(self.rules(), [])
        with self.subTest(chars=COMMAND_DEFAULT_CEILING + 1):
            self.write_sized(rel, base, COMMAND_DEFAULT_CEILING + 1)
            self.assertEqual(
                raw_char_count(self.root / rel), COMMAND_DEFAULT_CEILING + 1
            )
            findings = self.findings()
            self.assertEqual(
                [(finding.path, finding.rule) for finding in findings],
                [(rel, "command-size")],
            )
            self.assertIn(
                f"{COMMAND_DEFAULT_CEILING + 1} chars", findings[0].message
            )
            self.assertIn(
                f"ceiling {COMMAND_DEFAULT_CEILING}", findings[0].message
            )

    def test_project_skill_constants(self) -> None:
        self.assertEqual(checker.PROJECT_SKILLS, PROJECT_SKILLS)
        self.assertEqual(PROJECT_SKILLS, ("golang-skills-maintainer", "git-workflow"))
        self.assertEqual(checker.PROJECT_SKILL_REFERENCES, PROJECT_SKILL_REFERENCES)
        self.assertEqual(
            PROJECT_SKILL_REFERENCES,
            {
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
            },
        )
        self.assertEqual(AGENTS_MD_CEILING, 9000)
        self.assertEqual(PROJECT_SKILL_CEILING, 2500)
        self.assertEqual(PROJECT_REFERENCE_CEILING, 8000)

    def test_agents_md_missing_is_flagged(self) -> None:
        (self.root / "AGENTS.md").unlink()
        self.assertEqual(self.rules(), ["agents-md-missing"])

    def test_agents_md_size_boundary(self) -> None:
        base = self.agents_md_fixture_text()
        with self.subTest(chars=AGENTS_MD_CEILING):
            self.write_sized("AGENTS.md", base, AGENTS_MD_CEILING)
            self.assertEqual(raw_char_count(self.root / "AGENTS.md"), AGENTS_MD_CEILING)
            self.assertEqual(self.rules(), [])
        with self.subTest(chars=AGENTS_MD_CEILING + 1):
            self.write_sized("AGENTS.md", base, AGENTS_MD_CEILING + 1)
            self.assertEqual(
                raw_char_count(self.root / "AGENTS.md"), AGENTS_MD_CEILING + 1
            )
            findings = self.findings()
            self.assertEqual(
                [(finding.path, finding.rule) for finding in findings],
                [("AGENTS.md", "agents-md-size")],
            )
            self.assertIn(f"{AGENTS_MD_CEILING + 1} chars", findings[0].message)
            self.assertIn(f"ceiling {AGENTS_MD_CEILING}", findings[0].message)

    def test_project_skill_size_boundary(self) -> None:
        for name in PROJECT_SKILLS:
            rel = f".agents/skills/{name}/SKILL.md"
            base = self.project_skill_fixture_text(name)
            with self.subTest(skill=name, chars=PROJECT_SKILL_CEILING):
                self.write_sized(rel, base, PROJECT_SKILL_CEILING)
                self.assertEqual(raw_char_count(self.root / rel), PROJECT_SKILL_CEILING)
                self.assertEqual(self.rules(), [])
            with self.subTest(skill=name, chars=PROJECT_SKILL_CEILING + 1):
                self.write_sized(rel, base, PROJECT_SKILL_CEILING + 1)
                self.assertEqual(
                    raw_char_count(self.root / rel), PROJECT_SKILL_CEILING + 1
                )
                findings = self.findings()
                self.assertEqual(
                    [(finding.path, finding.rule) for finding in findings],
                    [(rel, "project-skill-size")],
                )
                self.assertIn(
                    f"{PROJECT_SKILL_CEILING + 1} chars", findings[0].message
                )
                self.assertIn(f"ceiling {PROJECT_SKILL_CEILING}", findings[0].message)
                self.write(rel, base)

    def test_project_reference_size_boundary(self) -> None:
        for name, references in PROJECT_SKILL_REFERENCES.items():
            for reference in references:
                rel = f".agents/skills/{name}/references/{reference}"
                base = self.reference_fixture_text(reference)
                with self.subTest(
                    skill=name, reference=reference, chars=PROJECT_REFERENCE_CEILING
                ):
                    self.write_sized(rel, base, PROJECT_REFERENCE_CEILING)
                    self.assertEqual(
                        raw_char_count(self.root / rel), PROJECT_REFERENCE_CEILING
                    )
                    self.assertEqual(self.rules(), [])
                with self.subTest(
                    skill=name,
                    reference=reference,
                    chars=PROJECT_REFERENCE_CEILING + 1,
                ):
                    self.write_sized(rel, base, PROJECT_REFERENCE_CEILING + 1)
                    self.assertEqual(
                        raw_char_count(self.root / rel), PROJECT_REFERENCE_CEILING + 1
                    )
                    findings = self.findings()
                    self.assertEqual(
                        [(finding.path, finding.rule) for finding in findings],
                        [(rel, "project-reference-size")],
                    )
                    self.assertIn(
                        f"{PROJECT_REFERENCE_CEILING + 1} chars",
                        findings[0].message,
                    )
                    self.assertIn(
                        f"ceiling {PROJECT_REFERENCE_CEILING}", findings[0].message
                    )
                    self.write(rel, base)

    def test_current_repository_size_guardrails_pass(self) -> None:
        self.assertEqual(check_sizes(REPO_ROOT), [])

    def test_current_repository_agent_prompts_have_no_agents_line_anchors(self) -> None:
        for path in sorted((REPO_ROOT / ".agents/agents").glob("*.md")):
            with self.subTest(role=path.stem):
                self.assertIsNone(
                    re.search(r"AGENTS\.md:\d+", path.read_text(encoding="utf-8")),
                    f"{path} references AGENTS.md by line number",
                )


class StaticGatePreservationTest(unittest.TestCase):
    """Static gate-preservation checks against the final repository assets."""

    STATE_TABLE_HEADER = (
        "Gate step",
        "Writer(s)",
        "`run.md` `Design approval`",
        "`design.md` `Status`",
        "`design.md` `User approval`",
    )
    STATE_TABLE_ROWS = [
        [
            "Run initialized",
            "lead (`run.md`); architect (`design.md`)",
            "`pending`",
            "`draft`",
            "`pending`",
        ],
        [
            "Draft / clarification rounds",
            "architect; lead relays answers",
            "`pending`",
            "`draft`",
            "`pending`",
        ],
        [
            "Ready for user decision",
            "architect sets design; lead presents",
            "`pending`",
            "`proposed`",
            "`pending`",
        ],
        [
            "User approves",
            "architect updates; lead records",
            "`approved`",
            "`approved`",
            "`approved`",
        ],
        [
            "User requests changes",
            "lead records; architect updates",
            "`changes_requested`",
            "`draft`",
            "`changes_requested`",
        ],
        [
            "Re-proposed after revision",
            "architect updates; lead records",
            "`pending`",
            "`proposed`",
            "`pending`",
        ],
        [
            "User stops",
            "lead records; architect updates",
            "`stopped`",
            "`rejected`",
            "`stopped`",
        ],
        [
            "`/team` reuses approved design",
            "lead verifies both files",
            "`approved` (unchanged)",
            "`approved`",
            "`approved`",
        ],
        [
            "Mid-build scope change re-gate",
            "lead + architect",
            "`pending`",
            "`proposed`",
            "`pending`",
        ],
    ]
    EXPECTED_TEMPLATE_SECTIONS = {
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

    @staticmethod
    def normalize(text: str) -> str:
        return " ".join(text.split())

    def read_normalized(self, relative_path: str) -> str:
        return self.normalize(
            (REPO_ROOT / relative_path).read_text(encoding="utf-8")
        )

    def assert_markers(self, relative_path: str, *markers: str) -> None:
        text = self.read_normalized(relative_path)
        for marker in markers:
            normalized_marker = self.normalize(marker)
            with self.subTest(
                path=relative_path, marker=normalized_marker[:120]
            ):
                self.assertIn(normalized_marker, text)

    @staticmethod
    def table_cells(line: str) -> list[str]:
        normalized = " ".join(line.strip().split())
        if normalized.startswith("|"):
            normalized = normalized[1:]
        if normalized.endswith("|"):
            normalized = normalized[:-1]
        return [" ".join(cell.split()) for cell in normalized.split("|")]

    def table_rows(
        self, relative_path: str, header: tuple[str, ...]
    ) -> list[list[str]]:
        lines = (REPO_ROOT / relative_path).read_text(
            encoding="utf-8"
        ).splitlines()
        expected_header = tuple(self.normalize(cell) for cell in header)
        for index, line in enumerate(lines):
            if not line.lstrip().startswith("|"):
                continue
            if tuple(self.table_cells(line)) != expected_header:
                continue
            rows: list[list[str]] = []
            for row_line in lines[index + 1 :]:
                if not row_line.lstrip().startswith("|"):
                    break
                cells = self.table_cells(row_line)
                if all(
                    cell and set(cell) <= {"-", ":", " "} for cell in cells
                ):
                    continue
                rows.append(cells)
            return rows
        return []

    @classmethod
    def frontmatter_field(cls, text: str, key: str) -> str | None:
        lines = text.splitlines()
        if not lines or lines[0].strip() != "---":
            return None
        end = next(
            (
                index
                for index in range(1, len(lines))
                if lines[index].strip() == "---"
            ),
            None,
        )
        if end is None:
            return None
        prefix = f"{key}:"
        for index in range(1, end):
            if not lines[index].startswith(prefix):
                continue
            parts = [lines[index][len(prefix) :].strip()]
            for continuation in lines[index + 1 : end]:
                if not continuation[:1].isspace():
                    break
                value = continuation.strip()
                if value and not value.startswith("#"):
                    parts.append(value)
            return cls.normalize(" ".join(parts))
        return None

    @staticmethod
    def split_tools(value: str) -> list[str]:
        items: list[str] = []
        parts: list[str] = []
        depth = 0
        for char in value:
            if char == "(":
                depth += 1
            elif char == ")":
                depth -= 1
            if char == "," and depth == 0:
                items.append("".join(parts).strip())
                parts = []
            else:
                parts.append(char)
        remainder = "".join(parts).strip()
        if remainder:
            items.append(remainder)
        return items

    def test_static_state_table_and_approval_rules_unchanged(self) -> None:
        rows = self.table_rows(
            ".agents/README.md", self.STATE_TABLE_HEADER
        )
        self.assertEqual(rows, self.STATE_TABLE_ROWS)
        self.assert_markers(
            ".agents/README.md",
            "`Design approval` is `pending` while the design is drafted, clarified, proposed, or re-proposed; `changes_requested` only while revising after a change request; `approved` unlocks build; `stopped` ends the run.",
            "`design.md` `Status` values are `draft`, `proposed`, `approved`, and `rejected`; `User approval` values are `pending`, `approved`, `changes_requested`, and `stopped`.",
        )

    def test_static_run_and_design_templates_keep_state_values(self) -> None:
        self.assert_markers(
            ".agents/templates/run.md",
            "`Design approval` values: `pending`, `changes_requested`, `approved`, `stopped`.",
            "| Design approval | pending |",
            "Decision: <pending / approved / changes_requested / stopped>",
            "Status presented: <draft / proposed>",
            "`Status: completed`; stop sets `Status: stopped`; `/team` reuse reopens `Current stage: build`, `Status: in_progress`.",
        )
        self.assert_markers(
            ".agents/templates/design.md",
            "| Status | draft / proposed / approved / rejected |",
            "| User approval | pending / approved / changes_requested / stopped |",
            "Only `skill-architect` writes `Status` and `User approval`; the lead relays user decisions and records the matching `Design approval` in `run.md` (`pending`, `approved`, `changes_requested`, or `stopped`).",
            "Approval is valid only when `Status: approved`, `User approval: approved`, and `run.md` `Design approval: approved` agree",
        )

    def test_static_approval_before_build_and_design_only_markers(self) -> None:
        self.assert_markers(
            ".agents/commands/team.md",
            "No build tasks, build authors, or tracked edits before explicit approval in both `run.md` and `design.md`.",
            "Never infer approval from the request, clarification answers, a draft, or an ambiguous/combined answer; only unambiguous approval of `proposed` counts.",
            "design-only requests go to `/team-discuss <idea>`.",
        )
        self.assert_markers(
            ".agents/commands/team-discuss.md",
            "Adopt `.agents/agents/team-lead.md` as facilitator for a design-only discussion",
            "`/team-discuss` is design-only: never create build tasks, spawn build authors, edit tracked files, commit, push, or open a PR.",
            "Never record `approved` without an unambiguous approval answer; treat ambiguous or combined answers as not approved.",
            "**Stop without build.** On approval, record stage history, shut down spawned teammates, report the run and design paths, and stop.",
            "If the user asks to implement, direct them to `/team <task>` with the approved run path.",
        )
        self.assert_markers(
            ".agents/README.md",
            "no build task, build-author spawn, tracked-file edit, commit, push, or pull request happens until the user explicitly approves a `Status: proposed` design",
            "The initial `/team` request, task text, clarification answers, file presence, and old runs that lack the approval fields are never approval.",
            "`/team-discuss` stops at approved design: the lead marks the design-only run `Status: completed`, shuts down spawned teammates, and reports the run and design paths.",
        )
        self.assert_markers(
            ".agents/agents/team-lead.md",
            "Only an unambiguous user approval of a `proposed` design unlocks build — never the initial request, task text, clarification answers, a draft's presence, or an ambiguous or combined answer.",
            "Never spawn build authors, create build tasks, expand the ownership map for build, edit tracked files, commit, push, or open a PR before both approval fields are recorded",
            "`/team-discuss` stops at an approved design without build; `/team` requires this gate before build.",
        )
        self.assert_markers(
            ".agents/agents/skill-architect.md",
            "`Status` is `draft`, `proposed`, `approved`, or `rejected`; `User approval` is `pending`, `approved`, `changes_requested`, or `stopped`.",
            "never set `approved` without an unambiguous relayed approval after `proposed`",
        )
        self.assert_markers(
            "docs/agent-teams.md",
            "`/team` must not create build tasks, spawn build authors, or edit tracked files until the user explicitly approves a `Status: proposed` design recorded in both `run.md` and `design.md`.",
            "`/team-discuss <idea>` is the design-only entry point.",
            "`/team-discuss` never builds.",
        )

    def test_static_regate_and_reuse_invalidation_markers(self) -> None:
        self.assert_markers(
            ".agents/commands/team.md",
            "**Mid-build scope change.** Freeze edits and re-gate; resume build only after fresh explicit approval.",
            "Reject stopped, missing, or mismatched fields, or new scope; no auto-discovery, never infer approval.",
        )
        self.assert_markers(
            ".agents/README.md",
            "**Mid-build re-gate.** A material scope or acceptance-criteria change after approval freezes edits and re-gates before build resumes",
            "and the lead resets `run.md` `Design approval: pending`; fresh explicit approval is required before build resumes",
            "Reuse invalidation: reuse requires an explicitly named path (no auto-discovery) and rejects stopped runs, missing or mismatched approval fields, and new scope",
            "unapproved, stopped, missing-field, mismatched, or scope-changed runs never build",
        )
        self.assert_markers(
            ".agents/agents/team-lead.md",
            "**Mid-build re-gate.** If a material scope or acceptance-criteria change emerges after approval, freeze edits, ask the user, have `skill-architect` reset `design.md` to `Status: proposed`, `User approval: pending` and `run.md` to `Design approval: pending`, and obtain fresh explicit approval before resuming build",
            "Only when the user names a `.agents-runs/<run>/` or design path (no auto-discovery)",
            "Reject reuse — never infer approval — for stopped runs, missing or mismatched approval fields, new scope, a design path without a verifiable approved run, or no named path",
        )
        self.assert_markers(
            "docs/agent-teams.md",
            "A material scope or acceptance-criteria change after approval freezes edits and re-gates before build resumes.",
            "No auto-discovery: without a named path, initialize a fresh run with `Design approval: pending`",
            "Reuse invalidation rejects stopped runs, missing fields, mismatched approval fields, and new scope; re-enter the gate or create a fresh run and never auto-discover runs",
        )

    def test_static_clarification_and_user_channel_markers(self) -> None:
        self.assert_markers(
            ".agents/commands/team.md",
            "Ask with context in the user's terms, 2–4 options/trade-offs, one recommendation, and blocking impact",
            "Only the lead talks to the user and invokes `AskUserQuestion`; teammates route questions to `main`.",
        )
        self.assert_markers(
            ".agents/commands/team-discuss.md",
            "Consolidate open questions with context in the user's terms, 2–4 options and trade-offs, one recommendation, and blocking impact",
            "Only the lead talks to the user and invokes `AskUserQuestion`; teammates route questions to `main`.",
        )
        self.assert_markers(
            ".agents/README.md",
            "**Clarification format:** consolidate each question round with context in the user's terms, 2–4 concrete options and trade-offs, one recommendation, and blocking impact",
            "only `team-lead` invokes `AskUserQuestion`, and teammates route questions to `main`.",
            "`team-lead` is the only role that lists `AskUserQuestion` and is the sole user communicator; teammates never ask the user directly and route questions to `main`.",
        )
        self.assert_markers(
            ".agents/agents/team-lead.md",
            "each carries context in the user's terms, 2–4 options with trade-offs, one recommendation, and blocking impact (`blocking` or `non-blocking`).",
            "You are the sole user communicator and the only agent that invokes `AskUserQuestion`.",
            "Teammates never contact the user; they route questions to `main` and you consolidate them.",
        )
        self.assert_markers(
            ".agents/agents/skill-architect.md",
            "open questions (user terms, 2–4 options/trade-offs, one recommendation, blocking impact)",
            "route questions to `main` via `SendMessage`; never ask the user directly or invoke `AskUserQuestion`.",
        )
        self.assert_markers(
            "docs/agent-teams.md",
            "Consolidate open questions in the clarification format (context, 2–4 options and trade-offs, recommendation, blocking impact)",
            "Only `team-lead` talks to the user and invokes `AskUserQuestion`. Teammates route questions to `main`",
        )
        self.assert_markers(
            ".agents/templates/run.md",
            "Record each consolidated question round (context, options/trade-offs, recommendation, blocking impact), the user's answers, and timestamp.",
        )
        self.assert_markers(
            ".agents/templates/design.md",
            "Each open question carries context in the user's terms, 2–4 concrete options with trade-offs, one recommendation, blocking impact (`blocking` or `non-blocking`), and the answer recorded by the lead.",
        )
        for agent_path in sorted((REPO_ROOT / ".agents/agents").glob("*.md")):
            if agent_path.stem == "team-lead":
                continue
            with self.subTest(role=agent_path.stem):
                self.assertIn(
                    "route questions to `main`",
                    self.normalize(agent_path.read_text(encoding="utf-8")),
                )

    def test_static_architect_ownership_and_shutdown_markers(self) -> None:
        self.assert_markers(
            ".agents/README.md",
            "**Architect keep/respawn.** `skill-architect` is the sole `design.md` writer; keep/respawn it through the gate to apply state changes (the lead never edits `design.md`) and shut it down after approval unless a re-gate is likely.",
            "One writer per file set.",
            "For the user design gate, `team-lead` is the only writer of `run.md` and the only user communicator; `skill-architect` is the only writer of `design.md` and applies decisions relayed by the lead.",
            "Other roles stop as soon as their artifact is complete or read; `TaskStop` is the fallback and `release.md` records shutdown.",
        )
        self.assert_markers(
            ".agents/commands/team.md",
            "`skill-architect` is sole `design.md` writer (keep/respawn through the gate)",
            "Only the lead writes `run.md`",
            "disjoint ownership",
            "shut down teammates",
        )
        self.assert_markers(
            ".agents/commands/team-discuss.md",
            "it is the sole writer of `design.md` (keep or respawn the architect through the gate)",
            "Only the lead writes `run.md`",
            "shut down spawned teammates",
        )
        self.assert_markers(
            ".agents/agents/team-lead.md",
            "`skill-architect` is the sole writer of `design.md`; keep it available through the gate (respawn it to apply state changes) and shut it down after approval unless a re-gate is likely.",
            "You write `run.md`, handoffs, and `release.md`; never edit `design.md`.",
            "one writer per file set always.",
            "tell every teammate to shut down (`TaskStop` if needed); other roles stop once their artifact is complete or read.",
        )
        self.assert_markers(
            ".agents/agents/skill-architect.md",
            "keep it available through the gate (respawn if stopped) as the sole `design.md` writer.",
            "write only `.agents-runs/<run>/design.md`",
            "Never edit `run.md`, tracked files, or another artifact",
        )
        for role in ("golang-author", "package-author", "repo-steward"):
            with self.subTest(role=role):
                self.assert_markers(
                    f".agents/agents/{role}.md",
                    "Edit only the files named in your handoff.",
                )
        self.assert_markers(
            ".agents/agents/repo-steward.md",
            "Never edit `skills/**` guidance",
        )
        self.assert_markers(
            ".agents/agents/source-researcher.md",
            "You are read-only on tracked repository files.",
        )
        self.assert_markers(
            ".agents/agents/verifier.md",
            "Never edit tracked files or fix issues; use `Write` only for the assigned `.agents-runs/<run>/verification/verify-NN.md`",
        )
        self.assert_markers(
            ".agents/agents/reviewer.md",
            "You are read-only on tracked files; use `Write` only for the assigned `.agents-runs/<run>/reviews/review-NN.md`",
        )
        self.assert_markers(
            "docs/agent-teams.md",
            "`skill-architect` is the sole writer of `design.md`; the lead keeps or respawns it through the gate.",
            "One writer per file set and an ownership map covering every changed path and area report.",
            "shut down finished teammates (`TaskStop` fallback; `release.md` records shutdown)",
        )
        self.assert_markers(
            ".agents/templates/design.md",
            "Only `skill-architect` writes `Status` and `User approval`; the lead relays user decisions and records the matching `Design approval` in `run.md`",
        )
        self.assert_markers(
            ".agents/templates/run.md",
            "one writer per file set.",
        )
        self.assert_markers(
            ".agents/templates/handoff.md",
            "One writer per file set; keep allowed and out-of-scope paths exact.",
        )
        self.assert_markers(
            ".agents/templates/release.md",
            "All teammates shut down or stopped",
        )

    def test_static_git_and_tool_scope_markers(self) -> None:
        for role in ("golang-author", "package-author", "repo-steward"):
            with self.subTest(role=role):
                self.assert_markers(
                    f".agents/agents/{role}.md",
                    "Never commit, push, merge, rewrite history, or run destructive Git (`reset --hard`, `rebase`, `clean -f`, force-push).",
                    "assigned reads (`rg`/`find`), formatting/self-checks",
                )
        self.assert_markers(
            ".agents/agents/source-researcher.md",
            "Never commit, push, merge, or rewrite history.",
        )
        self.assert_markers(
            ".agents/agents/skill-architect.md",
            "Never commit, push, merge, or rewrite history.",
        )
        self.assert_markers(
            ".agents/agents/verifier.md",
            "Run read-only checks only; never edit tracked files, commit, push, merge, rewrite history, or run destructive Git",
        )
        self.assert_markers(
            ".agents/agents/reviewer.md",
            "Never edit tracked files, commit, push, merge, or rewrite history",
        )
        self.assert_markers(
            ".agents/README.md",
            "Writers and `repo-steward` never commit, push, merge, rewrite history, or run destructive/history-mutating Git (`reset --hard`, `rebase`, `clean -f`, force-push); they run only assigned formatting/self-checks. `verifier` runs read-only checks and never edits tracked files.",
            "The lead follows the `git-workflow` project skill: `git add`/`git commit` only when the user explicitly asks, and push, merge, or open a PR only when explicitly asked; never rewrite published history or run destructive Git.",
        )
        self.assert_markers(
            ".agents/agents/team-lead.md",
            "Run `git add`/`git commit` only when the user explicitly asks; push, merge, or open a pull request only when explicitly asked; never rewrite published history or run destructive Git (`reset --hard`, `rebase`, `clean -f`, force-push)",
        )
        self.assert_markers(
            ".agents/commands/team.md",
            "Commit only when the user asks; push, merge, or open a PR only when explicitly asked; never rewrite published history.",
        )
        self.assert_markers(
            ".agents/commands/team-discuss.md",
            "never create build tasks, spawn build authors, edit tracked files, commit, push, or open a PR.",
        )
        self.assert_markers(
            "docs/agent-teams.md",
            "**Scoped Git.** Writers and `repo-steward` never commit, push, merge, rewrite history, or run destructive Git; `verifier` runs read-only checks. The lead runs `git add`/`git commit` only when the user explicitly asks and pushes, merges, or opens a PR only when explicitly asked.",
            "Writers and `repo-steward` never commit, push, merge, rewrite history, or run destructive Git; `verifier` is read-only. Only `team-lead` stages/commits when the user explicitly asks, and pushes, merges, or opens a PR only when explicitly asked",
        )
        self.assert_markers(
            "AGENTS.md",
            "| Git workflow, branches, commits, PRs, recovery | [git-workflow project skill](.agents/skills/git-workflow/SKILL.md) |",
        )
        self.assert_markers(
            ".agents/skills/git-workflow/SKILL.md",
            "Commit, push, merge, open a pull request, rewrite history, or run destructive Git only when the user explicitly asks. In agent teams, writers and `repo-steward` never mutate Git; `verifier` is read-only.",
            "Never commit on `main`; always create a new branch from latest `origin/main` (`git fetch origin`). No worktrees unless asked. Never commit scratch, secrets, personal data, or edits under vendored `.agents/skills/<name>/**`; use `<redacted>`.",
            "Every commit uses a conventional subject and a non-empty body explaining why and the verification evidence.",
        )
        self.assert_markers(
            ".agents/templates/release.md",
            "Git scope: commit only when the user asks; push, merge, or open a PR only when explicitly asked.",
        )
        self.assert_markers(
            ".agents/templates/review.md",
            "Git/tool scope: <writers and stewards never commit, push, merge, or rewrite history; the lead stages or commits only when the user asks and pushes, merges, or opens a PR only when explicitly asked>",
        )

    def test_static_only_team_lead_lists_ask_user_question(self) -> None:
        agent_paths = sorted((REPO_ROOT / ".agents/agents").glob("*.md"))
        self.assertGreater(len(agent_paths), 1)
        self.assertIn("team-lead", {path.stem for path in agent_paths})
        for agent_path in agent_paths:
            text = agent_path.read_text(encoding="utf-8")
            tools_value = self.frontmatter_field(text, "tools")
            with self.subTest(role=agent_path.stem):
                self.assertIsNotNone(tools_value)
                tools = set(self.split_tools(tools_value or ""))
                if agent_path.stem == "team-lead":
                    self.assertIn("AskUserQuestion", tools)
                else:
                    self.assertNotIn("AskUserQuestion", tools)

    def test_static_template_sections_unchanged_and_covered(self) -> None:
        from tools.check_agent_assets.templates import check_templates

        self.assertEqual(
            checker.TEMPLATE_SECTIONS, self.EXPECTED_TEMPLATE_SECTIONS
        )
        self.assertEqual(check_templates(REPO_ROOT), [])
        template_files = sorted(
            path.name
            for path in (REPO_ROOT / ".agents/templates").glob("*.md")
        )
        self.assertEqual(
            template_files, sorted(self.EXPECTED_TEMPLATE_SECTIONS)
        )


if __name__ == "__main__":
    unittest.main()
