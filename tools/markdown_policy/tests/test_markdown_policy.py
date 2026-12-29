#!/usr/bin/env python3
"""Tests for repository Markdown policy rules."""

from __future__ import annotations

import contextlib
import io
import json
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

    def test_default_paths_cover_declared_markdown_scope(self) -> None:
        self.assertEqual(
            policy_cli.DEFAULT_PATHS, ("skills", "docs", "examples")
        )

    def test_examples_prompts_are_indexed_and_md041_exemption_is_scoped(self) -> None:
        examples = REPO_ROOT / "examples"
        readme = (examples / "README.md").read_text(encoding="utf-8")
        prompt_files = sorted(
            path.name for path in examples.glob("*.md") if path.name != "README.md"
        )
        self.assertTrue(prompt_files)
        for name in prompt_files:
            self.assertTrue(
                any(
                    line.startswith("| ") and f"]({name})" in line
                    for line in readme.splitlines()
                ),
                name,
            )
        nested = sorted(
            path.relative_to(examples).as_posix()
            for path in examples.rglob("*.md")
            if path.parent != examples
        )
        self.assertEqual(nested, [])
        config = json.loads(
            (REPO_ROOT / ".markdownlint-cli2.jsonc").read_text(encoding="utf-8")
        )
        self.assertEqual(
            config.get("overrides"),
            [
                {
                    "filter": ["examples/*.md", "!examples/README.md"],
                    "config": {"MD041": False},
                    "combine": "merge",
                }
            ],
        )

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
                str(REPO_ROOT / "examples"),
            ],
            cwd=self.root,
            env=env,
            capture_output=True,
            text=True,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    _PACKAGE_TOP_HEADINGS = {
        "golang-echo": "## Top v4 mistakes to avoid",
        "golang-cobra": "## Top Cobra mistakes to avoid",
        "golang-jose": "## Top go-jose mistakes to avoid",
        "golang-pgx": "## Top pgx mistakes to avoid",
    }
    _MIGRATION_LEAVES = (
        "language-and-compiler.md",
        "runtime-and-platform.md",
        "standard-library.md",
        "toolchain-and-modules.md",
        "security-and-compatibility.md",
        "deprecations-and-removals.md",
    )
    _MIGRATION_HOP_FILES = (
        "coverage.md",
        "checklist.md",
        *_MIGRATION_LEAVES,
    )
    _ECHO_MIGRATION_LEAVES = (
        "module-routing-and-context.md",
        "requests-and-binding.md",
        "responses-errors-and-templates.md",
        "middleware-security-and-trust.md",
        "server-operations-and-testing.md",
        "deprecations-and-removals.md",
    )

    def _package_skill_text(
        self,
        name: str,
        ref_names: list[str] | None = None,
        *,
        headings: list[str] | None = None,
        routes: list[str] | None = None,
    ) -> str:
        ref_names = ref_names or ["routing.md", "other.md"]
        top = self._PACKAGE_TOP_HEADINGS.get(
            name, "## Top package mistakes to avoid"
        )
        ordered = headings or [
            "## Version policy",
            "## Project check",
            "## Route the task",
            "## Hard rules",
            top,
            "## Workflow",
            "## Verify",
            "## Red flags",
            "## Sources",
        ]
        route_targets = routes if routes is not None else ref_names
        rows = "\n".join(
            f"| Task {index} | `{target}` |"
            for index, target in enumerate(route_targets)
        )
        parts = [
            "---",
            f"name: {name}",
            "description: Use when testing package skills.",
            "---",
            "",
            f"# {name}",
            "",
        ]
        for heading in ordered:
            parts.extend([heading, ""])
            if heading == "## Route the task":
                parts.extend(
                    [
                        "| Request | Read |",
                        "| --- | --- |",
                        rows,
                        "",
                    ]
                )
            else:
                parts.extend(["Content.", ""])
        return "\n".join(parts)

    def _package_reference_text(
        self,
        title: str = "Reference",
        *,
        example: str | None = "## Bad to good",
        paired_go: bool = True,
        related: str = "`other.md`",
        version_line: bool = True,
        checklist: str = "## Checklist",
    ) -> str:
        parts = [f"# {title}", "", "## Read this when", "", "Read this.", ""]
        if version_line:
            parts.extend(["**Version:** Go 1.27.x.", ""])
        parts.extend(
            ["## Hard rules", "", "- Rule.", "", "## Details", "", "Content.", ""]
        )
        if example == "## Bad to good":
            if paired_go:
                parts.extend(
                    [
                        "## Bad to good",
                        "",
                        "```go",
                        "// Bad",
                        "```",
                        "",
                        "```go",
                        "// Good",
                        "```",
                        "",
                    ]
                )
            else:
                parts.extend(
                    ["## Bad to good", "", "```go", "// Only one", "```", ""]
                )
        elif example == "## Common mistakes":
            parts.extend(
                [
                    "## Common mistakes",
                    "",
                    "| Do not | Do |",
                    "| --- | --- |",
                    "| bad | good |",
                    "",
                ]
            )
        parts.extend(
            [
                checklist,
                "",
                "- [ ] Done.",
                "",
                "## Related references",
                "",
                f"- Read {related} for context.",
                "",
                "## Sources",
                "",
                "- [Go 1.27 release notes](https://go.dev/doc/go1.27)",
                "",
            ]
        )
        return "\n".join(parts)

    def _write_package_tree(
        self,
        name: str,
        ref_names: tuple[str, ...] = ("routing.md", "other.md"),
    ) -> None:
        self.write(
            f"skills/{name}/SKILL.md",
            self._package_skill_text(name, list(ref_names)),
        )
        example = (
            "## Common mistakes" if name == "golang-cobra" else "## Bad to good"
        )
        for ref in ref_names:
            other = next((item for item in ref_names if item != ref), "../SKILL.md")
            self.write(
                f"skills/{name}/references/{ref}",
                self._package_reference_text(
                    ref, example=example, related=f"`{other}`"
                ),
            )

    def _migration_leaf_text(
        self,
        title: str = "Leaf",
        *,
        related: str = "`index.md`",
        before_fences: int | None = 2,
        body_go_fence: bool = False,
        topic_after_before: bool = False,
        checklist: str = "## Checklist",
        extra_heading: str | None = None,
        version_line: bool = True,
    ) -> str:
        parts = [f"# {title}", "", "## Read this when", "", "Read this leaf.", ""]
        if version_line:
            parts.extend(["**Version:** Go 1.25.x to 1.26.x.", ""])
        parts.extend(
            ["## Hard rules", "", "- Follow the rule.", "", "## Details", "", "Leaf details.", ""]
        )
        if body_go_fence:
            parts.extend(["```go", "// Source example", "```", ""])
        if before_fences is not None:
            fences = [
                f"```go\n// Example {index}\n```"
                for index in range(before_fences)
            ]
            parts.extend(
                [
                    "## Before and after",
                    "",
                    "\n\n".join(fences) if fences else "No code.",
                    "",
                ]
            )
        if topic_after_before:
            parts.extend(["## Later details", "", "More.", ""])
        if extra_heading:
            parts.extend([extra_heading, "", "Content.", ""])
        parts.extend(
            [
                checklist,
                "",
                "- [ ] Done.",
                "",
                "## Related references",
                "",
                f"- Read {related} for context.",
                "",
                "## Sources",
                "",
                "- [Go 1.26 release notes](https://go.dev/doc/go1.26)",
                "",
            ]
        )
        return "\n".join(parts)

    def _migration_support_text(
        self,
        title: str = "Support",
        *,
        related: str = "`../SKILL.md`",
        include_before: bool = False,
        extra_heading: str | None = None,
    ) -> str:
        parts = [
            f"# {title}",
            "",
            "## Read this when",
            "",
            "Read this.",
            "",
            "**Version:** Go 1.25.x to 1.26.x.",
            "",
            "## Hard rules",
            "",
            "- Rule.",
            "",
            "## Details",
            "",
            "Content.",
            "",
        ]
        if include_before:
            parts.extend(
                [
                    "## Before and after",
                    "",
                    "```go",
                    "// Bad",
                    "```",
                    "",
                    "```go",
                    "// Good",
                    "```",
                    "",
                ]
            )
        if extra_heading:
            parts.extend([extra_heading, "", "Content.", ""])
        parts.extend(
            [
                "## Checklist",
                "",
                "- [ ] Done.",
                "",
                "## Related references",
                "",
                f"- Read {related} for context.",
                "",
                "## Sources",
                "",
                "- [Go 1.26 release notes](https://go.dev/doc/go1.26)",
                "",
            ]
        )
        return "\n".join(parts)

    def _migration_hop_index_text(
        self,
        hop: str,
        *,
        routed: list[str] | None = None,
        default_files: tuple[str, ...] | None = None,
    ) -> str:
        if routed is not None:
            targets = list(routed)
        elif default_files is not None:
            targets = list(default_files)
        else:
            targets = list(self._MIGRATION_HOP_FILES)
        rows = "\n".join(
            f"| Task {index} | `{target}` |"
            for index, target in enumerate(targets)
        )
        return (
            f"# Hop {hop}\n\n"
            "## Read this when\n\n"
            "Read this hop.\n\n"
            "**Version:** Go 1.25.x to 1.26.x.\n\n"
            "## Hard rules\n\n"
            "- Rule.\n\n"
            "## Route this hop\n\n"
            "| Task | Read |\n| --- | --- |\n"
            f"{rows}\n\n"
            "## Related references\n\n"
            "- Read `../../workflow.md` for shared procedure.\n\n"
            "## Sources\n\n"
            "- [Go 1.26 release notes](https://go.dev/doc/go1.26)\n"
        )

    def _migration_skill_text(
        self,
        hops: tuple[str, ...],
        *,
        routes: list[str] | None = None,
        headings: list[str] | None = None,
        skill_name: str = "golang-migration",
    ) -> str:
        route_targets = (
            routes
            if routes is not None
            else ["workflow.md"] + [f"hops/{hop}/index.md" for hop in hops]
        )
        rows = "\n".join(
            f"| Task {index} | `{target}` |"
            for index, target in enumerate(route_targets)
        )
        ordered = headings or [
            "## Version policy",
            "## Project check",
            "## Route the task",
            "## Hard rules",
            "## Verify",
            "## Red flags",
            "## Sources",
        ]
        parts = [
            "---",
            f"name: {skill_name}",
            "description: Use when testing migration.",
            "---",
            "",
            "# Migration",
            "",
        ]
        for heading in ordered:
            parts.extend([heading, ""])
            if heading == "## Route the task":
                parts.extend(
                    ["| Request | Read |", "| --- | --- |", rows, ""]
                )
            else:
                parts.extend(["Content.", ""])
        return "\n".join(parts)

    def _write_migration_tree(
        self,
        hops: tuple[str, ...] = ("go-1.25-to-1.26",),
        *,
        skill_name: str = "golang-migration",
        leaves: tuple[str, ...] | None = None,
    ) -> None:
        leaves = leaves or self._MIGRATION_LEAVES
        hop_files = ("coverage.md", "checklist.md", *leaves)
        base = f"skills/{skill_name}"
        self.write(
            f"{base}/SKILL.md",
            self._migration_skill_text(hops, skill_name=skill_name),
        )
        self.write(
            f"{base}/references/workflow.md",
            self._migration_support_text("Workflow", related="`../SKILL.md`"),
        )
        for hop in hops:
            hop_base = f"{base}/references/hops/{hop}"
            self.write(
                f"{hop_base}/index.md",
                self._migration_hop_index_text(hop, default_files=hop_files),
            )
            self.write(
                f"{hop_base}/coverage.md",
                self._migration_support_text("Coverage", related="`index.md`"),
            )
            self.write(
                f"{hop_base}/checklist.md",
                self._migration_support_text("Checklist", related="`index.md`"),
            )
            self.write(
                f"{hop_base}/{leaves[0]}",
                self._migration_leaf_text(leaves[0], before_fences=2),
            )
            for leaf in leaves[1:]:
                self.write(
                    f"{hop_base}/{leaf}",
                    self._migration_leaf_text(leaf, before_fences=None),
                )

    def _write_echo_migration_tree(
        self, hops: tuple[str, ...] = ("echo-v4-to-v5",)
    ) -> None:
        self._write_migration_tree(
            hops,
            skill_name="golang-echo-migration",
            leaves=self._ECHO_MIGRATION_LEAVES,
        )

    @staticmethod
    def _rules(findings) -> list[str]:
        return [finding.rule for finding in findings]

    def test_package_skills_valid_trees_pass(self) -> None:
        for name in ("golang-echo", "golang-cobra", "golang-jose", "golang-pgx"):
            self._write_package_tree(name)
        self.assertEqual(policy.check_package_skills(self.root), [])

    def test_package_skill_heading_order_and_version(self) -> None:
        self._write_package_tree("golang-echo")
        skill = self.root / "skills/golang-echo/SKILL.md"
        missing_top = self._package_skill_text(
            "golang-echo",
            ["routing.md", "other.md"],
            headings=[
                "## Version policy",
                "## Project check",
                "## Route the task",
                "## Hard rules",
                "## Workflow",
                "## Verify",
                "## Red flags",
                "## Sources",
            ],
        )
        self.write("skills/golang-echo/SKILL.md", missing_top)
        findings = policy.check_package_skills(self.root, {"golang-echo"})
        self.assertIn("package-heading-order", self._rules(findings))

        with_related = missing_top.replace(
            "## Red flags\n\nContent.\n\n## Sources",
            "## Red flags\n\nContent.\n\n## Related references\n\nContent.\n\n## Sources",
        )
        self.write("skills/golang-echo/SKILL.md", with_related)
        findings = policy.check_package_skills(self.root, {"golang-echo"})
        self.assertTrue(
            any(
                finding.rule == "package-heading-order"
                and "Related references" in finding.message
                for finding in findings
            ),
            findings,
        )

        self.write("skills/golang-echo/SKILL.md", self._package_skill_text("golang-echo"))
        bad_ref = self._package_reference_text(
            "routing.md", example=None, version_line=False
        )
        self.write("skills/golang-echo/references/routing.md", bad_ref)
        findings = policy.check_package_skills(self.root, {"golang-echo"})
        rules = self._rules(findings)
        self.assertIn("package-heading-order", rules)
        self.assertIn("guide-version", rules)
        self.assertTrue(skill.exists())

    def test_package_skill_routes_and_examples(self) -> None:
        self._write_package_tree("golang-echo")
        cases = [
            (["routing.md"], "missing route for reference: other.md"),
            (["routing.md", "other.md", "ghost.md"], "unknown route target: ghost.md"),
            (["routing.md", "routing.md", "other.md"], "duplicate route for reference: routing.md"),
        ]
        for routes, message in cases:
            self.write(
                "skills/golang-echo/SKILL.md",
                self._package_skill_text("golang-echo", routes=routes),
            )
            findings = policy.check_package_skills(self.root, {"golang-echo"})
            self.assertTrue(
                any(
                    finding.rule == "package-route" and message in finding.message
                    for finding in findings
                ),
                (routes, findings),
            )

        self.write(
            "skills/golang-echo/SKILL.md", self._package_skill_text("golang-echo")
        )
        self.write(
            "skills/golang-echo/references/routing.md",
            self._package_reference_text(
                "routing.md", example="## Common mistakes", related="`other.md`"
            ),
        )
        findings = policy.check_package_skills(self.root, {"golang-echo"})
        self.assertIn("package-example", self._rules(findings))
        self.assertTrue(
            any("Bad to good" in finding.message for finding in findings)
        )

        self.write(
            "skills/golang-echo/references/routing.md",
            self._package_reference_text(
                "routing.md", paired_go=False, related="`other.md`"
            ),
        )
        findings = policy.check_package_skills(self.root, {"golang-echo"})
        self.assertTrue(
            any(
                finding.rule == "package-example" and "paired" in finding.message
                for finding in findings
            ),
            findings,
        )

        self._write_package_tree("golang-cobra")
        self.write(
            "skills/golang-cobra/references/routing.md",
            self._package_reference_text(
                "routing.md", example="## Bad to good", related="`other.md`"
            ),
        )
        findings = policy.check_package_skills(self.root, {"golang-cobra"})
        rules = self._rules(findings)
        self.assertIn("package-heading-order", rules)
        self.assertIn("package-example", rules)

    def test_package_related_references_and_budgets(self) -> None:
        self._write_package_tree("golang-jose")
        self.write(
            "skills/golang-jose/references/routing.md",
            self._package_reference_text(
                "routing.md",
                related="`other.md`, `missing.md`, `../SKILL.md`",
            ),
        )
        findings = policy.check_package_skills(self.root, {"golang-jose"})
        self.assertIn("related-references", self._rules(findings))

        self.write(
            "skills/golang-jose/references/routing.md",
            self._package_reference_text("routing.md", related="`missing.md`"),
        )
        findings = policy.check_package_skills(self.root, {"golang-jose"})
        self.assertTrue(
            any(
                finding.rule == "related-references"
                and "missing target" in finding.message
                for finding in findings
            ),
            findings,
        )

        boundaries = [
            ("skills/golang-echo/SKILL.md", 7000, 9500),
            ("skills/golang-echo/references/routing.md", 3500, 9000),
        ]
        for relative, low, high in boundaries:
            for length, expected in (
                (low - 1, ["normalized-budget"]),
                (low, []),
                (high, []),
                (high + 1, ["normalized-budget"]),
            ):
                text = "x" * (length - 1) + "\n"
                path = self.write(relative, text)
                self.assertEqual(policy.normalized_length(text), length)
                findings = policy.check_budget(path, text, self.root)
                self.assertEqual(
                    self._rules(findings), expected, (relative, length)
                )

    def test_migration_valid_tree_passes(self) -> None:
        self._write_migration_tree(("go-1.25-to-1.26", "go-1.26-to-1.27"))
        self.assertEqual(policy.check_migration_skill(self.root), [])

    def test_migration_rejects_non_adjacent_and_duplicate_hops(self) -> None:
        self._write_migration_tree(("go-1.25-to-1.27",))
        findings = policy.check_migration_skill(self.root)
        self.assertTrue(
            any(
                finding.rule == "migration-hop-name"
                and "adjacent" in finding.message
                for finding in findings
            ),
            findings,
        )

        self._write_migration_tree(("go-1.25-to-1.26",))
        self._write_migration_tree(("go-1.25-to-1.26", "go-1.025-to-1.026"))
        findings = policy.check_migration_skill(self.root)
        rules = self._rules(findings)
        self.assertIn("migration-hop-name", rules)
        self.assertIn("migration-hop-duplicate", rules)

    def test_migration_requires_required_hop_artifacts(self) -> None:
        self._write_migration_tree()
        artifact = (
            self.root
            / "skills/golang-migration/references/hops/go-1.25-to-1.26/standard-library.md"
        )
        artifact.unlink()
        findings = policy.check_migration_skill(self.root)
        self.assertTrue(
            any(
                finding.rule == "migration-artifact"
                and "standard-library.md" in finding.message
                for finding in findings
            ),
            findings,
        )

    def test_migration_skill_routing_rules(self) -> None:
        hops = ("go-1.25-to-1.26",)
        self._write_migration_tree(hops)
        cases = [
            (
                ["hops/go-1.25-to-1.26/index.md"],
                "missing route for workflow.md",
            ),
            (["workflow.md"], "missing route for hop: hops/go-1.25-to-1.26/index.md"),
            (
                ["workflow.md", "workflow.md", "hops/go-1.25-to-1.26/index.md"],
                "duplicate route: workflow.md",
            ),
            (
                ["workflow.md", "hops/go-1.25-to-1.26/index.md", "coverage.md"],
                "unexpected route target: coverage.md",
            ),
            (
                ["workflow.md", "hops/go-1.25-to-1.27/index.md"],
                "non-adjacent hop route: hops/go-1.25-to-1.27/index.md",
            ),
        ]
        for routes, message in cases:
            self.write(
                "skills/golang-migration/SKILL.md",
                self._migration_skill_text(hops, routes=routes),
            )
            findings = policy.check_migration_skill(self.root)
            self.assertTrue(
                any(
                    finding.rule == "migration-route"
                    and message in finding.message
                    for finding in findings
                ),
                (routes, findings),
            )

    def test_migration_hop_index_routing_and_extra_leaves(self) -> None:
        hop = "go-1.25-to-1.26"
        self._write_migration_tree((hop,))
        hop_base = f"skills/golang-migration/references/hops/{hop}"
        routes = list(self._MIGRATION_HOP_FILES)
        cases = [
            (routes[1:], f"missing route for hop file: {routes[0]}"),
            (routes + [routes[0]], f"duplicate hop route: {routes[0]}"),
            (
                routes + ["../workflow.md"],
                "hop route must be a hop-relative filename: ../workflow.md",
            ),
            (routes + ["ghost.md"], "unknown hop route target: ghost.md"),
        ]
        for hop_routes, message in cases:
            self.write(
                f"{hop_base}/index.md",
                self._migration_hop_index_text(hop, routed=hop_routes),
            )
            findings = policy.check_migration_skill(self.root)
            self.assertTrue(
                any(
                    finding.rule == "migration-route"
                    and message in finding.message
                    for finding in findings
                ),
                (hop_routes, findings),
            )

        self.write(f"{hop_base}/extra-leaf.md", self._migration_leaf_text("Extra", before_fences=None))
        self.write(
            f"{hop_base}/index.md",
            self._migration_hop_index_text(hop, routed=routes + ["extra-leaf.md"]),
        )
        self.assertEqual(policy.check_migration_skill(self.root), [])

    def test_migration_heading_orders_and_versions(self) -> None:
        hops = ("go-1.25-to-1.26",)
        self._write_migration_tree(hops)
        self.write(
            "skills/golang-migration/SKILL.md",
            self._migration_skill_text(
                hops,
                headings=[
                    "## Version policy",
                    "## Project check",
                    "## Route the task",
                    "## Hard rules",
                    "## Verify",
                    "## Red flags",
                    "## Related references",
                    "## Sources",
                ],
            ),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertIn("migration-heading-order", self._rules(findings))

        self._write_migration_tree(hops)
        hop_base = f"skills/golang-migration/references/hops/{hops[0]}"
        index_text = self._migration_hop_index_text(hops[0]).replace(
            "## Route this hop", "## Route this topic"
        )
        self.write(f"{hop_base}/index.md", index_text)
        findings = policy.check_migration_skill(self.root)
        self.assertIn("migration-heading-order", self._rules(findings))

        self._write_migration_tree(hops)
        self.write(
            f"{hop_base}/standard-library.md",
            self._migration_leaf_text("Standard library", before_fences=None, checklist="## Steps"),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertIn("migration-heading-order", self._rules(findings))

        self.write(
            f"{hop_base}/runtime-and-platform.md",
            self._migration_leaf_text("Runtime", before_fences=None, version_line=False),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertIn("guide-version", self._rules(findings))

    def test_migration_before_and_after_rules(self) -> None:
        hops = ("go-1.25-to-1.26",)
        self._write_migration_tree(hops)
        hop_base = f"skills/golang-migration/references/hops/{hops[0]}"
        leaf = f"{hop_base}/language-and-compiler.md"

        self.write(
            leaf,
            self._migration_leaf_text(
                "Language", before_fences=None, body_go_fence=True
            ),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertTrue(
            any(
                finding.rule == "migration-before-and-after"
                and "requires a paired" in finding.message
                for finding in findings
            ),
            findings,
        )

        self.write(leaf, self._migration_leaf_text("Language", before_fences=1))
        findings = policy.check_migration_skill(self.root)
        self.assertTrue(
            any(
                finding.rule == "migration-before-and-after"
                and "paired Go examples" in finding.message
                for finding in findings
            ),
            findings,
        )

        self.write(
            leaf,
            self._migration_leaf_text("Language", before_fences=2, topic_after_before=True),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertIn("migration-heading-order", self._rules(findings))

        self.write(leaf, self._migration_leaf_text("Language", before_fences=2))
        self.write(
            f"{hop_base}/coverage.md",
            self._migration_support_text("Coverage", related="`index.md`", include_before=True),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertIn("migration-before-and-after", self._rules(findings))

        self.write(
            f"{hop_base}/coverage.md",
            self._migration_support_text("Coverage", related="`index.md`"),
        )
        self.write(
            leaf,
            self._migration_leaf_text(
                "Language", before_fences=2, extra_heading="## Bad to good"
            ),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertIn("migration-before-and-after", self._rules(findings))

    def test_migration_cross_hop_links_and_related_references(self) -> None:
        hops = ("go-1.25-to-1.26", "go-1.26-to-1.27")
        self._write_migration_tree(hops)
        hop_base = f"skills/golang-migration/references/hops/{hops[0]}"
        self.write(
            f"{hop_base}/runtime-and-platform.md",
            self._migration_leaf_text(
                "Runtime",
                related="`../go-1.26-to-1.27/index.md`",
                before_fences=None,
            ),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertTrue(
            any(
                finding.rule == "migration-cross-hop"
                and "go-1.26-to-1.27" in finding.message
                for finding in findings
            ),
            findings,
        )

        workflow = self.root / "skills/golang-migration/references/workflow.md"
        self.write(
            workflow.relative_to(self.root).as_posix(),
            self._migration_support_text("Workflow", related="`missing.md`"),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertTrue(
            any(
                finding.rule == "related-references"
                and "missing target" in finding.message
                for finding in findings
            ),
            findings,
        )

        self.write(
            workflow.relative_to(self.root).as_posix(),
            self._migration_support_text(
                "Workflow",
                related="`../SKILL.md`, `../references/workflow.md`, `../references/hops/go-1.25-to-1.26/index.md`",
            ),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertTrue(
            any(
                finding.rule == "related-references"
                and "expected 1-2" in finding.message
                for finding in findings
            ),
            findings,
        )

    def test_migration_budget_classification_and_boundaries(self) -> None:
        cases = {
            "skills/golang-migration/SKILL.md": (3500, 7000),
            "skills/golang-migration/references/workflow.md": (1500, 7000),
            "skills/golang-migration/references/hops/go-1.25-to-1.26/index.md": (
                1500,
                4000,
            ),
            "skills/golang-migration/references/hops/go-1.25-to-1.26/coverage.md": (
                1500,
                7000,
            ),
            "skills/golang-migration/references/hops/go-1.25-to-1.26/checklist.md": (
                1500,
                7000,
            ),
            "skills/golang-migration/references/hops/go-1.25-to-1.26/standard-library.md": (
                1500,
                9000,
            ),
            "skills/golang-echo-migration/SKILL.md": (3500, 7000),
            "skills/golang-echo-migration/references/workflow.md": (1500, 7000),
            "skills/golang-echo-migration/references/hops/echo-v4-to-v5/index.md": (
                1500,
                4000,
            ),
            "skills/golang-echo-migration/references/hops/echo-v4-to-v5/coverage.md": (
                1500,
                7000,
            ),
            "skills/golang-echo-migration/references/hops/echo-v4-to-v5/checklist.md": (
                1500,
                7000,
            ),
            "skills/golang-echo-migration/references/hops/echo-v4-to-v5/requests-and-binding.md": (
                1500,
                9000,
            ),
        }
        for relative, expected in cases.items():
            path = self.write(relative, "placeholder\n")
            self.assertEqual(policy.budget_for(path, self.root), expected, relative)

        boundaries = [
            ("skills/golang-migration/SKILL.md", 3500, 7000),
            ("skills/golang-migration/references/workflow.md", 1500, 7000),
            (
                "skills/golang-migration/references/hops/go-1.25-to-1.26/index.md",
                1500,
                4000,
            ),
            (
                "skills/golang-migration/references/hops/go-1.25-to-1.26/standard-library.md",
                1500,
                9000,
            ),
            ("skills/golang-echo-migration/SKILL.md", 3500, 7000),
            ("skills/golang-echo-migration/references/workflow.md", 1500, 7000),
            (
                "skills/golang-echo-migration/references/hops/echo-v4-to-v5/index.md",
                1500,
                4000,
            ),
            (
                "skills/golang-echo-migration/references/hops/echo-v4-to-v5/requests-and-binding.md",
                1500,
                9000,
            ),
        ]
        for relative, low, high in boundaries:
            for length, expected in (
                (low - 1, ["normalized-budget"]),
                (low, []),
                (high, []),
                (high + 1, ["normalized-budget"]),
            ):
                text = "x" * (length - 1) + "\n"
                path = self.write(relative, text)
                self.assertEqual(policy.normalized_length(text), length)
                findings = policy.check_budget(path, text, self.root)
                self.assertEqual(
                    self._rules(findings), expected, (relative, length)
                )

    def test_migration_configuration_covers_both_skills(self) -> None:
        configs = policy.MIGRATION_CONFIGS
        self.assertEqual(
            set(configs), {"golang-migration", "golang-echo-migration"}
        )
        echo = configs["golang-echo-migration"]
        self.assertEqual(echo.target_stack, "Go 1.27.x + Echo v5.5.0")
        self.assertEqual(
            set(echo.required_leaves), set(self._ECHO_MIGRATION_LEAVES)
        )
        self.assertEqual(echo.canonical_hop(4, 5), "echo-v4-to-v5")
        self.assertIsNotNone(echo.hop_regex.match("echo-v4-to-v5"))
        self.assertIsNone(echo.hop_regex.match("go-1.25-to-1.26"))
        go_config = configs["golang-migration"]
        self.assertIn("go1.26.12", go_config.target_stack)
        self.assertIn("go1.27.5", go_config.target_stack)
        self.assertEqual(
            set(go_config.required_leaves), set(self._MIGRATION_LEAVES)
        )

    def test_echo_migration_valid_tree_passes(self) -> None:
        self._write_echo_migration_tree()
        self.assertEqual(policy.check_migration_skill(self.root), [])
        self.assertEqual(policy.check_package_skills(self.root), [])
        skill = self.root / "skills/golang-echo-migration/SKILL.md"
        self.assertEqual(policy.budget_for(skill, self.root), (3500, 7000))
        workflow = (
            self.root
            / "skills/golang-echo-migration/references/workflow.md"
        )
        self.assertEqual(policy.budget_for(workflow, self.root), (1500, 7000))
        self._write_migration_tree()
        self.assertEqual(policy.check_migration_skill(self.root), [])

    def test_echo_migration_rejects_non_adjacent_hop(self) -> None:
        self._write_echo_migration_tree(("echo-v4-to-v6",))
        findings = policy.check_migration_skill(self.root)
        self.assertTrue(
            any(
                finding.rule == "migration-hop-name"
                and "adjacent Echo major" in finding.message
                for finding in findings
            ),
            findings,
        )

    def test_echo_migration_rejects_duplicate_and_invalid_hop_names(self) -> None:
        self._write_echo_migration_tree(("echo-v4-to-v5", "echo-v04-to-v05"))
        findings = policy.check_migration_skill(self.root)
        rules = self._rules(findings)
        self.assertIn("migration-hop-name", rules)
        self.assertIn("migration-hop-duplicate", rules)

    def test_echo_migration_requires_echo_leaves(self) -> None:
        self._write_echo_migration_tree()
        leaf = (
            self.root
            / "skills/golang-echo-migration/references/hops/echo-v4-to-v5/requests-and-binding.md"
        )
        leaf.unlink()
        findings = policy.check_migration_skill(self.root)
        self.assertTrue(
            any(
                finding.rule == "migration-artifact"
                and "requests-and-binding.md" in finding.message
                for finding in findings
            ),
            findings,
        )

    def test_echo_migration_direct_route_and_hop_index_routing(self) -> None:
        hop = "echo-v4-to-v5"
        self._write_echo_migration_tree((hop,))
        skill_path = "skills/golang-echo-migration/SKILL.md"
        routes = ["workflow.md", f"hops/{hop}/index.md"]
        cases = [
            (
                ["workflow.md", "hops/echo-v4-to-v6/index.md"],
                "non-adjacent hop route: hops/echo-v4-to-v6/index.md",
            ),
            (
                ["workflow.md"],
                f"missing route for hop: hops/{hop}/index.md",
            ),
            (
                routes + ["coverage.md"],
                "unexpected route target: coverage.md",
            ),
            (
                routes + [f"hops/{hop}/index.md"],
                f"duplicate route: hops/{hop}/index.md",
            ),
        ]
        for bad_routes, message in cases:
            self.write(
                skill_path,
                self._migration_skill_text(
                    (hop,),
                    routes=bad_routes,
                    skill_name="golang-echo-migration",
                ),
            )
            findings = policy.check_migration_skill(self.root)
            self.assertTrue(
                any(
                    finding.rule == "migration-route"
                    and message in finding.message
                    for finding in findings
                ),
                (bad_routes, findings),
            )
        self.write(
            skill_path,
            self._migration_skill_text(
                (hop,), skill_name="golang-echo-migration"
            ),
        )
        hop_base = (
            f"skills/golang-echo-migration/references/hops/{hop}"
        )
        files = ["coverage.md", "checklist.md", *self._ECHO_MIGRATION_LEAVES]
        hop_cases = [
            (files[1:], f"missing route for hop file: {files[0]}"),
            (files + [files[0]], f"duplicate hop route: {files[0]}"),
            (
                files + ["../workflow.md"],
                "hop route must be a hop-relative filename: ../workflow.md",
            ),
            (files + ["ghost.md"], "unknown hop route target: ghost.md"),
        ]
        for bad_routes, message in hop_cases:
            self.write(
                f"{hop_base}/index.md",
                self._migration_hop_index_text(hop, routed=bad_routes),
            )
            findings = policy.check_migration_skill(self.root)
            self.assertTrue(
                any(
                    finding.rule == "migration-route"
                    and message in finding.message
                    for finding in findings
                ),
                (bad_routes, findings),
            )
        self.write(
            f"{hop_base}/extra-echo-split.md",
            self._migration_leaf_text("Extra", before_fences=None),
        )
        self.write(
            f"{hop_base}/index.md",
            self._migration_hop_index_text(
                hop, routed=files + ["extra-echo-split.md"]
            ),
        )
        self.assertEqual(policy.check_migration_skill(self.root), [])

    def test_echo_migration_shared_heading_and_before_after_rules(self) -> None:
        hop = "echo-v4-to-v5"
        self._write_echo_migration_tree((hop,))
        skill_path = "skills/golang-echo-migration/SKILL.md"
        self.write(
            skill_path,
            self._migration_skill_text(
                (hop,),
                headings=[
                    "## Version policy",
                    "## Project check",
                    "## Route the task",
                    "## Hard rules",
                    "## Verify",
                    "## Red flags",
                    "## Related references",
                    "## Sources",
                ],
                skill_name="golang-echo-migration",
            ),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertIn("migration-heading-order", self._rules(findings))

        self.write(
            skill_path,
            self._migration_skill_text(
                (hop,), skill_name="golang-echo-migration"
            ),
        )
        hop_base = (
            f"skills/golang-echo-migration/references/hops/{hop}"
        )
        leaf = f"{hop_base}/module-routing-and-context.md"
        self.write(
            leaf,
            self._migration_leaf_text(
                "Module", before_fences=None, body_go_fence=True
            ),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertIn("migration-before-and-after", self._rules(findings))

        self.write(leaf, self._migration_leaf_text("Module", before_fences=2))
        self.write(
            f"{hop_base}/coverage.md",
            self._migration_support_text(
                "Coverage", related="`index.md`", include_before=True
            ),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertIn("migration-before-and-after", self._rules(findings))

        self.write(
            f"{hop_base}/requests-and-binding.md",
            self._migration_leaf_text(
                "Requests", before_fences=None, version_line=False
            ),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertIn("guide-version", self._rules(findings))

    def test_echo_migration_cross_hop_links_and_future_hop(self) -> None:
        hops = ("echo-v4-to-v5", "echo-v5-to-v6")
        self._write_echo_migration_tree(hops)
        self.assertEqual(policy.check_migration_skill(self.root), [])
        hop_base = "skills/golang-echo-migration/references/hops/echo-v4-to-v5"
        self.write(
            f"{hop_base}/module-routing-and-context.md",
            self._migration_leaf_text(
                "Module",
                related="`../echo-v5-to-v6/index.md`",
                before_fences=None,
            ),
        )
        findings = policy.check_migration_skill(self.root)
        self.assertTrue(
            any(
                finding.rule == "migration-cross-hop"
                and "echo-v5-to-v6" in finding.message
                for finding in findings
            ),
            findings,
        )

    def test_check_paths_wires_package_and_migration_checks(self) -> None:
        self._write_package_tree("golang-echo")
        self.write(
            "skills/golang-echo/SKILL.md",
            self._package_skill_text(
                "golang-echo",
                headings=[
                    "## Version policy",
                    "## Project check",
                    "## Route the task",
                    "## Hard rules",
                    "## Workflow",
                    "## Verify",
                    "## Red flags",
                    "## Sources",
                ],
            ),
        )
        findings = policy.check_paths(
            [str(self.root / "skills")], root=self.root
        )
        self.assertIn("package-heading-order", self._rules(findings))

        self._write_migration_tree()
        self.write(
            "skills/golang-migration/references/workflow.md",
            self._migration_support_text(
                "Workflow", related="`../SKILL.md`", include_before=True
            ),
        )
        findings = policy.check_paths(
            [str(self.root / "skills")], root=self.root
        )
        self.assertIn("migration-before-and-after", self._rules(findings))

        self._write_echo_migration_tree()
        self.write(
            "skills/golang-echo-migration/references/workflow.md",
            self._migration_support_text(
                "Workflow", related="`../SKILL.md`", include_before=True
            ),
        )
        findings = policy.check_paths(
            [str(self.root / "skills")], root=self.root
        )
        self.assertIn("migration-before-and-after", self._rules(findings))


if __name__ == "__main__":
    unittest.main()
