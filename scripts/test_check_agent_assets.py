#!/usr/bin/env python3
"""Tests for repository agent asset checks."""

from __future__ import annotations

import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import check_agent_assets as checker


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
        self.write(".agents/skills/README.md", "# Vendored agent skills\n")
        self.write(
            "skills-lock.json",
            json.dumps(
                {
                    "version": 2,
                    "skills": {
                        name: {
                            "commit": "522986dabe61efd8bee711a6ffe30df679cf6195",
                            "computedHash": checker.computed_skill_hash(
                                self.root / ".agents/skills" / name
                            ),
                            "source": "obra/superpowers",
                            "skillPath": f"skills/{name}/SKILL.md",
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
        for filename, sections in checker.TEMPLATE_SECTIONS.items():
            self.write(
                f".agents/templates/{filename}",
                "# Template\n\n" + "\n\n".join(sections) + "\n",
            )
        self.write(".gitignore", ".agents/runs/\n")
        (self.root / ".claude").mkdir(parents=True, exist_ok=True)
        os.symlink("../.agents/agents", self.root / ".claude/agents")
        os.symlink("../.agents/commands", self.root / ".claude/commands")
        os.symlink("../.agents/skills", self.root / ".claude/skills")

    def rules(self) -> list[str]:
        return [finding.rule for finding in checker.check_root(self.root)]

    def test_valid_fixture_passes(self) -> None:
        self.assertEqual(self.rules(), [])

    def test_bad_symlink_is_flagged(self) -> None:
        (self.root / ".claude/agents").unlink()
        (self.root / ".claude/agents").mkdir()
        self.assertIn("symlink", self.rules())

    def test_invalid_and_incomplete_settings_are_flagged(self) -> None:
        self.write(".claude/settings.json", "{")
        self.assertIn("settings", self.rules())
        self.write(
            ".claude/settings.json",
            json.dumps({"env": {"CLAUDE_CODE_ENABLE_TODO_TOOLS": "1"}}),
        )
        self.assertIn("settings", self.rules())

    def test_agent_name_description_and_model_are_checked(self) -> None:
        self.write(
            ".agents/agents/helper.md",
            "---\nname: wrong\ndescription: Helps the team.\n"
            "tools: Read\nmodel: sonnet\n---\n\nPrompt.\n",
        )
        rules = self.rules()
        for rule in ("agent-name", "agent-description", "agent-model"):
            self.assertIn(rule, rules)

    def test_unknown_tool_and_unknown_handle_are_flagged(self) -> None:
        self.write(
            ".agents/agents/team-lead.md",
            "---\nname: team-lead\ndescription: Use when coordinating a team.\n"
            "tools: Read, Teleport, Agent(missing)\nmodel: inherit\n---\n\nPrompt.\n",
        )
        rules = self.rules()
        self.assertIn("agent-tool", rules)
        self.assertIn("agent-handle", rules)

    def test_only_team_lead_may_invoke_agent(self) -> None:
        self.write(
            ".agents/agents/helper.md",
            "---\nname: helper\ndescription: Use when assisting the team.\n"
            "tools: Read, Agent(team-lead)\nmodel: inherit\n---\n\nPrompt.\n",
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
            "tools: Read\nmodel: inherit\n---\n\nHelper prompt.\n",
        )
        self.assertEqual(self.rules(), [])

    def test_required_team_lead_agent_and_team_command(self) -> None:
        (self.root / ".agents/agents/team-lead.md").unlink()
        self.write(
            ".agents/agents/helper.md",
            "---\nname: helper\ndescription: Use when assisting the team.\n"
            "tools: Read\nmodel: inherit\n---\n\nHelper prompt.\n",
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

    def test_missing_template_section_is_flagged(self) -> None:
        self.write(
            ".agents/templates/handoff.md",
            "# Handoff\n\n## Goal and deliverable\n",
        )
        self.assertIn("template-section", self.rules())

    def test_missing_gitignore_entry_is_flagged(self) -> None:
        self.write(".gitignore", ".plans/\n")
        self.assertIn("gitignore", self.rules())

    def test_required_skills_license_lock_and_symlinks(self) -> None:
        (self.root / ".agents/skills/writing-plans/SKILL.md").unlink()
        (self.root / ".claude/skills").unlink()
        (self.root / ".claude/skills").mkdir()
        (self.root / ".agents/skills/LICENSE").unlink()
        self.write("skills-lock.json", json.dumps({"version": 2, "skills": {}}))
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

    def test_assigned_skills_exist_and_require_skill_tool(self) -> None:
        self.write(
            ".agents/agents/helper.md",
            "---\nname: helper\ndescription: Use when assisting the team.\n"
            "tools: Read, SendMessage\n"
            "skills:\n  - missing-skill\n"
            "model: inherit\n---\n\nHelper prompt.\n",
        )
        rules = self.rules()
        self.assertIn("agent-skill", rules)
        self.assertIn("agent-skill-tool", rules)

    def test_skills_must_be_a_yaml_list(self) -> None:
        self.write(
            ".agents/agents/team-lead.md",
            "---\nname: team-lead\ndescription: Use when coordinating a team.\n"
            "tools: Read, Skill, Agent(helper)\n"
            "skills: brainstorming\n"
            "model: inherit\n---\n\nLead prompt.\n",
        )
        self.assertIn("agent-skills", self.rules())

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


if __name__ == "__main__":
    unittest.main()
