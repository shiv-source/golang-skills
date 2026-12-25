#!/usr/bin/env python3
"""Tests for repository agent asset checks."""

from __future__ import annotations

import contextlib
import copy
import io
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT))

from tools import check_agent_assets as checker

COMMIT = "522986dabe61efd8bee711a6ffe30df679cf6195"
OTHER_COMMIT = "b" * 40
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

    def build_valid_fixture(self) -> None:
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
        for name in checker.REQUIRED_SKILLS:
            self.write(
                f".agents/skills/{name}/SKILL.md",
                f"---\nname: {name}\ndescription: Use when testing {name}.\n---\n\nSkill prompt.\n",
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
                        for name in checker.REQUIRED_SKILLS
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
            ".agents/runs/\n"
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
            ".agents/runs/",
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
            ".agents/runs/\n"
            ".plans/\n"
            ".superpowers/\n"
            ".playwright-mcp/\n"
        )
        self.write(".gitignore", base + "!keep.txt\n")
        self.assertEqual(self.rules(), [])
        negations = [
            "!.agents/runs/",
            "!.agents/runs/**",
            "!.agents/runs/run.md",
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
        self.write_lock({"version": 2, "skills": {}})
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
                "wrong source",
                {"source": "other/skills"},
                "source must be 'obra/superpowers'",
            ),
            (
                "wrong sourceType",
                {"sourceType": "gitlab"},
                "sourceType must be 'github'",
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
            (
                "wrong skillPath",
                {"skillPath": "skills/brainstorming/OTHER.md"},
                "skillPath must be 'skills/brainstorming/SKILL.md'",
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
            sorted(finding.rule for finding in findings),
            ["skill-extra", "skills-lock"],
        )
        self.assertTrue(
            any(
                finding.path == ".agents/skills/extra"
                and finding.rule == "skill-extra"
                for finding in findings
            )
        )
        self.assertTrue(
            any(
                "unexpected skill entries: extra" in finding.message
                for finding in findings
            )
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


if __name__ == "__main__":
    unittest.main()
