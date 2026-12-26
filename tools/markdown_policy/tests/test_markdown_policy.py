#!/usr/bin/env python3
"""Tests for repository Markdown policy rules."""

from __future__ import annotations

import contextlib
import io
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT))

from tools import markdown_policy as policy
from tools.markdown_policy import cli as policy_cli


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

    def test_ascii_diagram_variants_and_annotations(self) -> None:
        cases = {
            "double_arrow": "A => B\n",
            "ascii_box": "+-----+\n| A   |\n+-----+\n",
            "unicode_arrow": "A ──> B\n",
            "pipe_row": "| A | B |\n",
        }
        for name, body in cases.items():
            path = self.write(f"docs/{name}.md", f"```text\n{body}```\n")
            self.assertEqual(
                [finding.rule for finding in policy.check_ascii_diagrams(path, path.read_text())],
                ["mermaid-over-ascii"],
                name,
            )

        tilde = self.write("docs/tilde.md", "~~~text\nA -> B\n~~~\n")
        self.assertEqual(
            [finding.rule for finding in policy.check_ascii_diagrams(tilde, tilde.read_text())],
            ["mermaid-over-ascii"],
        )

        long_fence = self.write("docs/long.md", "````text\n```\nA -> B\n````\n")
        self.assertEqual(
            [finding.rule for finding in policy.check_ascii_diagrams(long_fence, long_fence.read_text())],
            ["mermaid-over-ascii"],
        )

        allowed = self.write(
            "docs/allowed.md",
            "<!-- markdown-policy: allow-text -->\n\n```text\nbuild -> test\n```\n",
        )
        self.assertEqual(policy.check_ascii_diagrams(allowed, allowed.read_text()), [])

        tree = self.write("docs/tree.md", "~~~text\napp/\n  main.go\n~~~\n")
        self.assertEqual(policy.check_ascii_diagrams(tree, tree.read_text()), [])

    def test_quoted_folded_and_multiline_frontmatter(self) -> None:
        cases = {
            "skills/quoted/SKILL.md": (
                '---\nname: "quoted"\ndescription: "Use when testing quotes."\n---\n'
            ),
            "skills/single/SKILL.md": (
                "---\nname: 'single'\ndescription: 'Use when testing single quotes.'\n---\n"
            ),
            "skills/folded/SKILL.md": (
                "---\nname: folded\ndescription: >-\n  Use when testing folded\n  descriptions.\n---\n"
            ),
            "skills/literal/SKILL.md": (
                "---\nname: literal\ndescription: |-\n  Use when testing.\n---\n"
            ),
            "skills/multiline/SKILL.md": (
                "---\nname: multiline\n"
                "description: Use when testing\n  multiline plain scalars.\n---\n"
            ),
        }
        for relative, text in cases.items():
            path = self.write(relative, text)
            self.assertEqual(policy.check_frontmatter(path, path.read_text()), [], relative)

    def test_frontmatter_rejects_bad_shapes(self) -> None:
        quoted_mismatch = self.write(
            "skills/quoted-mismatch/SKILL.md",
            '---\nname: "wrong"\ndescription: "Use when testing."\n---\n',
        )
        self.assertTrue(policy.check_frontmatter(quoted_mismatch, quoted_mismatch.read_text()))

        colon = self.write(
            "skills/colon/SKILL.md",
            "---\nname: colon\ndescription: Use when testing: broken.\n---\n",
        )
        self.assertTrue(policy.check_frontmatter(colon, colon.read_text()))

        extra = self.write(
            "skills/extra/SKILL.md",
            "---\nname: extra\ndescription: Use when testing.\nlicense: nope\n---\n",
        )
        self.assertTrue(policy.check_frontmatter(extra, extra.read_text()))

        wrong_order = self.write(
            "skills/wrong-order/SKILL.md",
            "---\ndescription: Use when testing.\nname: wrong-order\n---\n",
        )
        self.assertTrue(policy.check_frontmatter(wrong_order, wrong_order.read_text()))

        oversized = self.write(
            "skills/oversized/SKILL.md",
            f'---\nname: oversized\ndescription: "Use when {"x" * 1020}"\n---\n',
        )
        self.assertTrue(policy.check_frontmatter(oversized, oversized.read_text()))

        oversized_multiline = self.write(
            "skills/oversized-multiline/SKILL.md",
            "---\nname: oversized-multiline\n"
            f"description: Use when {'x' * 800}\n  {'y' * 300}\n---\n",
        )
        findings = policy.check_frontmatter(
            oversized_multiline, oversized_multiline.read_text()
        )
        self.assertTrue(any("1024" in finding.message for finding in findings))

    def test_duplicate_anchors_inline_links_and_images(self) -> None:
        self.write("docs/target.md", "# Target\n\n## Examples\n\n## Examples\n\n## [Foo](other.md)\n")
        self.write("docs/other.md", "# Other\n")
        self.write("docs/pic.png", "image")
        source = self.write(
            "docs/source.md",
            "[first](target.md#examples)\n"
            "[second](target.md#examples-1)\n"
            "[third](target.md#examples-2)\n"
            "[inline](target.md#foo)\n"
            "![missing image](missing.png)\n"
            "![present image](pic.png)\n",
        )
        findings = policy.check_links(source, source.read_text())
        links = [finding for finding in findings if finding.rule == "relative-link"]
        anchors = [finding for finding in findings if finding.rule == "anchor"]
        self.assertEqual(len(links), 1)
        self.assertIn("missing.png", links[0].message)
        self.assertEqual(len(anchors), 1)
        self.assertIn("examples-2", anchors[0].message)

    def test_normalized_budget_blockquotes_and_tilde_fences(self) -> None:
        wrapped = "> alpha beta gamma\n> delta epsilon\n"
        unwrapped = "> alpha beta gamma delta epsilon\n"
        self.assertEqual(policy.normalized_length(wrapped), policy.normalized_length(unwrapped))

        tilde_a = "~~~go\na  b\n~~~\n"
        tilde_b = "~~~go\na b\n~~~\n"
        self.assertNotEqual(
            policy.normalized_length(tilde_a), policy.normalized_length(tilde_b)
        )

    def test_package_skill_reference_budgets(self) -> None:
        future = self.write(
            "skills/golang-viper/references/config.md",
            f"{'x' * 4000}\n",
        )
        self.assertEqual(policy.budget_for(future, self.root), (3500, 9000))
        self.assertEqual(policy.check_budget(future, future.read_text(), self.root), [])

        short = self.write("skills/golang-echo/references/routing.md", "short\n")
        findings = policy.check_budget(short, short.read_text(), self.root)
        self.assertEqual([finding.rule for finding in findings], ["normalized-budget"])

        findings = policy.check_paths([str(self.root / "skills")], root=self.root)
        self.assertEqual(
            sorted(finding.rule for finding in findings), ["normalized-budget"]
        )

    def _standard_guide(self, title: str, related: str = "`demo.md`") -> str:
        return (
            f"# {title}\n\n"
            "## Read this when\n\n"
            "Testing the guide contract.\n\n"
            "**Version:** Go 1.27.x.\n\n"
            "## Hard rules\n\n"
            "- Follow the rule.\n\n"
            "## Details\n\n"
            "Content.\n\n"
            "## Checklist\n\n"
            "- [ ] Done.\n\n"
            "## Related references\n\n"
            f"- Read {related} for context.\n\n"
            "## Sources\n\n"
            "- [Go 1.27 release notes](https://go.dev/doc/go1.27)\n"
        )

    def _hub_guide(self, routes: tuple[str, ...] = ("a.md", "b.md")) -> str:
        rows = "\n".join(f"| Task {name} | [label]({name}) |" for name in routes)
        return (
            "# Demo\n\n"
            "## Read this when\n\n"
            "Testing a guide hub.\n\n"
            "**Version:** Go 1.27.x.\n\n"
            "## Hard rules\n\n"
            "- Follow the rule.\n\n"
            "## Route this topic\n\n"
            "| Task | Read |\n| --- | --- |\n"
            f"{rows}\n\n"
            "## Related references\n\n"
            "- Read `a.md` for context.\n\n"
            "## Sources\n\n"
            "- [Go 1.27 release notes](https://go.dev/doc/go1.27)\n"
        )

    def test_guide_structure_contracts_pass_for_valid_tree(self) -> None:
        hub = self.write("skills/golang/guides/demo/demo.md", self._hub_guide())
        leaf_a = self.write("skills/golang/guides/demo/a.md", self._standard_guide("A"))
        leaf_b = self.write("skills/golang/guides/demo/b.md", self._standard_guide("B"))
        single = self.write(
            "skills/golang/guides/other/other.md",
            self._standard_guide("Other", "`../demo/demo.md`"),
        )
        for path in (hub, leaf_a, leaf_b, single):
            self.assertEqual(
                policy.check_guide_file(path, path.read_text(), self.root), [], path
            )

    def test_hub_route_coverage_is_enforced(self) -> None:
        hub = self.write("skills/golang/guides/demo/demo.md", self._hub_guide(("a.md",)))
        self.write("skills/golang/guides/demo/a.md", self._standard_guide("A"))
        self.write("skills/golang/guides/demo/b.md", self._standard_guide("B"))
        findings = policy.check_guide_file(hub, hub.read_text(), self.root)
        self.assertTrue(
            any(
                finding.rule == "hub-route" and "b.md" in finding.message
                for finding in findings
            ),
            findings,
        )

    def test_guide_contract_rejects_shape_and_example_violations(self) -> None:
        leaf = self.write(
            "skills/golang/guides/demo/a.md",
            self._standard_guide("A").replace(
                "## Checklist",
                "## Bad to good\n\n```go\n// bad\n```\n\n## Checklist",
            ),
        )
        self.write("skills/golang/guides/demo/demo.md", self._hub_guide(("a.md",)))
        self.write("skills/golang/guides/demo/b.md", self._standard_guide("B"))
        findings = policy.check_guide_file(leaf, leaf.read_text(), self.root)
        self.assertIn("bad-to-good", [finding.rule for finding in findings])

        bad_refs = self.write(
            "skills/golang/guides/demo/c.md",
            self._standard_guide(
                "C",
                "`demo.md`, `a.md`, and `b.md`",
            ),
        )
        findings = policy.check_guide_file(bad_refs, bad_refs.read_text(), self.root)
        self.assertIn("related-references", [finding.rule for finding in findings])

        missing_ref = self.write(
            "skills/golang/guides/demo/d.md",
            self._standard_guide("D", "`missing.md`"),
        )
        findings = policy.check_guide_file(
            missing_ref, missing_ref.read_text(), self.root
        )
        self.assertIn("backtick-link", [finding.rule for finding in findings])

        no_version = self.write(
            "skills/golang/guides/demo/e.md",
            self._standard_guide("E").replace("**Version:** Go 1.27.x.\n\n", ""),
        )
        findings = policy.check_guide_file(no_version, no_version.read_text(), self.root)
        self.assertIn("guide-version", [finding.rule for finding in findings])

    def test_required_bad_to_good_is_enforced(self) -> None:
        guide = self.write(
            "skills/golang/guides/errors/errors.md",
            self._standard_guide("Errors", "`../demo/demo.md`"),
        )
        self.write("skills/golang/guides/demo/demo.md", self._hub_guide(("a.md",)))
        self.write("skills/golang/guides/demo/a.md", self._standard_guide("A"))
        self.write("skills/golang/guides/demo/b.md", self._standard_guide("B"))
        findings = policy.check_guide_file(guide, guide.read_text(), self.root)
        self.assertIn("bad-to-good", [finding.rule for finding in findings])

        fixed = self.write(
            "skills/golang/guides/errors/errors.md",
            self._standard_guide("Errors", "`../demo/demo.md`").replace(
                "## Checklist",
                "## Bad to good\n\n```go\n// bad\n```\n\n## Checklist",
            ),
        )
        findings = policy.check_guide_file(fixed, fixed.read_text(), self.root)
        self.assertNotIn("bad-to-good", [finding.rule for finding in findings])

    def test_skill_route_table_coverage_is_enforced(self) -> None:
        skill = self.write(
            "skills/golang/SKILL.md",
            "---\nname: golang\ndescription: Use when testing.\n---\n\n"
            "# Go\n\n## Route the task\n\n"
            "| Request | Read |\n| --- | --- |\n"
            "| Demo | `demo.md` |\n"
            "| Other | `other.md` |\n",
        )
        self.write("skills/golang/guides/demo/demo.md", self._hub_guide(("a.md",)))
        self.write("skills/golang/guides/demo/a.md", self._standard_guide("A"))
        self.write("skills/golang/guides/demo/b.md", self._standard_guide("B"))
        self.write("skills/golang/guides/other/other.md", self._standard_guide("Other"))
        self.assertEqual(
            policy.check_skill_routes(skill, skill.read_text(), self.root), []
        )

        stale = self.write(
            "skills/golang/SKILL.md",
            skill.read_text().replace(
                "| Other | `other.md` |", "| Other | `other.md` |\n| Ghost | `ghost.md` |"
            ),
        )
        findings = policy.check_skill_routes(stale, stale.read_text(), self.root)
        self.assertTrue(
            any(
                finding.rule == "skill-route" and "ghost.md" in finding.message
                for finding in findings
            ),
            findings,
        )

        missing = self.write(
            "skills/golang/SKILL.md",
            skill.read_text().replace("| Other | `other.md` |\n", ""),
        )
        findings = policy.check_skill_routes(missing, missing.read_text(), self.root)
        self.assertTrue(
            any(
                finding.rule == "skill-route" and "other.md" in finding.message
                for finding in findings
            ),
            findings,
        )

    def test_guide_layout_requires_entry_files(self) -> None:
        skill = self.write(
            "skills/golang/SKILL.md",
            "---\nname: golang\ndescription: Use when testing.\n---\n\n"
            "# Go\n\n## Route the task\n\n| Request | Read |\n| --- | --- |\n",
        )
        (self.root / "skills/golang/guides/empty").mkdir(parents=True)
        findings = policy.check_skill_routes(skill, skill.read_text(), self.root)
        self.assertTrue(
            any(
                finding.rule == "skill-route" and "empty.md" in finding.message
                for finding in findings
            ),
            findings,
        )

    def test_cli_exit_codes_and_input_errors(self) -> None:
        def run(args: list[str]) -> tuple[int, str, str]:
            out, err = io.StringIO(), io.StringIO()
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
                code = policy.main(args)
            return code, out.getvalue(), err.getvalue()

        missing = self.root / "missing"
        code, _, err = run(["check", str(missing)])
        self.assertEqual(code, 2)
        self.assertIn("does not exist", err)

        empty = self.root / "empty"
        empty.mkdir()
        code, _, err = run(["check", str(empty)])
        self.assertEqual(code, 2)
        self.assertIn("no Markdown files", err)

        note = self.write("docs/note.txt", "x\n")
        code, _, err = run(["check", str(note)])
        self.assertEqual(code, 2)
        self.assertIn("not a Markdown file", err)

        bad_dir = self.root / "bad"
        self.write("bad/page.md", "```text\nA -> B\n```\n")
        code, out, _ = run(["check", str(bad_dir)])
        self.assertEqual(code, 1)
        self.assertIn("mermaid-over-ascii", out)

        good_dir = self.root / "good"
        self.write("good/page.md", "# Good\n")
        code, out, err = run(["check", str(good_dir)])
        self.assertEqual(code, 0, out + err)

        with self.assertRaises(policy.InputError):
            policy.check_paths([str(missing)], root=self.root)

    def test_policy_runs_from_another_working_directory(self) -> None:
        self.assertEqual(policy_cli.REPO_ROOT, REPO_ROOT)
        env = os.environ.copy()
        env["PYTHONPATH"] = os.pathsep.join(
            filter(None, [str(REPO_ROOT), env.get("PYTHONPATH")])
        )
        result = subprocess.run(
            [
                sys.executable,
                "-m",
                "tools.markdown_policy",
                "check",
                str(REPO_ROOT / "skills"),
                str(REPO_ROOT / "docs"),
            ],
            cwd=self.root,
            env=env,
            capture_output=True,
            text=True,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
