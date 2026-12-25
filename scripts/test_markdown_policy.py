#!/usr/bin/env python3
"""Tests for repository Markdown policy rules."""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import markdown_policy as policy


class PolicyTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def write(self, relative: str, text: str) -> Path:
        path = self.root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return path

    def test_text_diagram_is_flagged_but_tree_and_mermaid_are_allowed(self) -> None:
        bad = self.write(
            "skills/demo/SKILL.md",
            "---\nname: demo\ndescription: Use when testing.\n---\n\n"
            "```text\nA -> B\n```\n",
        )
        tree = self.write("docs/tree.md", "```text\napp/\n  main.go\n```\n")
        mermaid = self.write("docs/flow.md", "```mermaid\nflowchart LR\n  A --> B\n```\n")
        findings = (
            policy.check_ascii_diagrams(bad, bad.read_text())
            + policy.check_ascii_diagrams(tree, tree.read_text())
            + policy.check_ascii_diagrams(mermaid, mermaid.read_text())
        )
        self.assertEqual([finding.rule for finding in findings], ["mermaid-over-ascii"])

    def test_skill_frontmatter_shape(self) -> None:
        good = self.write(
            "skills/demo/SKILL.md",
            "---\nname: demo\ndescription: Use when testing.\n---\n",
        )
        self.assertEqual(policy.check_frontmatter(good, good.read_text()), [])

        bad = self.write(
            "skills/bad/SKILL.md",
            "---\nname: wrong\ndescription: Not a trigger.\n---\n",
        )
        rules = [finding.rule for finding in policy.check_frontmatter(bad, bad.read_text())]
        self.assertIn("skill-frontmatter", rules)

        extra = self.write("docs/page.md", "---\ntitle: nope\n---\n")
        self.assertEqual(
            [finding.rule for finding in policy.check_frontmatter(extra, extra.read_text())],
            ["frontmatter-scope"],
        )

    def test_links_resolve_and_anchor_checks(self) -> None:
        self.write("docs/target.md", "# Target\n\n## Valid Heading\n")
        source = self.write(
            "docs/source.md",
            "[ok](target.md#valid-heading)\n"
            "[missing](missing.md)\n"
            "[bad anchor](target.md#nope)\n"
            "[external](https://example.com)\n"
            "```md\n[ignored](missing-in-code.md)\n```\n",
        )
        rules = [finding.rule for finding in policy.check_links(source, source.read_text())]
        self.assertEqual(rules.count("relative-link"), 1)
        self.assertEqual(rules.count("anchor"), 1)

    def test_normalized_budget_ignores_table_padding_and_wrapping(self) -> None:
        compact = "| A | B |\n| --- | --- |\n| x | y |\n"
        padded = "| A   | B   |\n| ----- | ----- |\n| x     | y     |\n"
        self.assertEqual(policy.normalized_length(compact), policy.normalized_length(padded))

        wrapped = "One two three\nfour five six\n"
        unwrapped = "One two three four five six\n"
        self.assertEqual(policy.normalized_length(wrapped), policy.normalized_length(unwrapped))

        code_a = "```go\na  b\n```\n"
        code_b = "```go\na b\n```\n"
        self.assertNotEqual(policy.normalized_length(code_a), policy.normalized_length(code_b))

    def test_budget_classification(self) -> None:
        cases = {
            "skills/golang/SKILL.md": (7000, 9500),
            "skills/golang/guides/time/time.md": (1500, 3500),
            "skills/golang/guides/time/clocks.md": (1500, 9000),
            "skills/golang/guides/errors/errors.md": (3500, 9000),
            "skills/golang/guides/popular-libraries/http-and-auth.md": (1500, 3500),
            "skills/golang-echo/SKILL.md": (7000, 9500),
            "skills/golang-echo/references/routing.md": (3500, 9000),
            "docs/design/markdown-formatting.md": None,
        }
        for relative, expected in cases.items():
            if relative == "skills/golang/guides/time/time.md":
                self.write("skills/golang/guides/time/clock.md", "sibling\n")
            path = self.write(relative, "placeholder\n")
            self.assertEqual(policy.budget_for(path, self.root), expected, relative)

    def test_check_paths_reports_sorted_findings(self) -> None:
        self.write("docs/a.md", "```text\nA -> B\n```\n")
        findings = policy.check_paths([str(self.root / "docs")], root=self.root)
        self.assertEqual(len(findings), 1)
        self.assertEqual(findings[0].rule, "mermaid-over-ascii")


if __name__ == "__main__":
    unittest.main()
