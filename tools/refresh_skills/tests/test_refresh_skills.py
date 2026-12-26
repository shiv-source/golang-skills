#!/usr/bin/env python3
"""Tests for vendored-skill refresh finalization."""

from __future__ import annotations

import copy
import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest import mock

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT))

from tools.refresh_skills import cli
from tools.refresh_skills.core import (
    PINNED_COMMIT_DOCS,
    REQUIRED_SKILLS,
    RefreshError,
    check_changed_paths,
    finalize,
    is_allowed_change,
    parse_porcelain_z,
    shared_commit,
    sync_pinned_commit,
)

OLD_COMMIT = "522986dabe61efd8bee711a6ffe30df679cf6195"
NEW_COMMIT = "a" * 40
OTHER_COMMIT = "b" * 40


class RefreshSkillsTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.write("skills-lock.json", json.dumps(self.lock(OLD_COMMIT)))
        for doc in PINNED_COMMIT_DOCS:
            self.write(doc, f"Pinned at `{OLD_COMMIT}`.\n")
        self.write(".agents/skills/LICENSE", "MIT\n")

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def write(self, relative: str, text: str) -> Path:
        path = self.root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return path

    def lock(self, commit: str) -> dict:
        skills = {}
        for name in REQUIRED_SKILLS:
            skills[name] = {
                "commit": commit,
                "computedHash": "0" * 64,
                "ref": commit,
                "skillPath": f"skills/{name}/SKILL.md",
                "source": "obra/superpowers",
                "sourceType": "github",
            }
        return {"version": 2, "skills": skills}

    def write_new_lock(self) -> None:
        self.write("skills-lock.json", json.dumps(self.lock(NEW_COMMIT)))

    def test_parse_porcelain_z_handles_renames_untracked_spaces_and_deletes(self) -> None:
        data = (
            b" M skills-lock.json\0"
            b"R  .agents/skills/brainstorming/new.md\0"
            b".agents/skills/brainstorming/old.md\0"
            b"?? docs/new file.md\0"
            b" D .agents/skills/writing-plans/gone.md\0"
        )
        self.assertEqual(
            parse_porcelain_z(data),
            [
                "skills-lock.json",
                ".agents/skills/brainstorming/new.md",
                ".agents/skills/brainstorming/old.md",
                "docs/new file.md",
                ".agents/skills/writing-plans/gone.md",
            ],
        )
        self.assertEqual(parse_porcelain_z(b""), [])

    def test_parse_porcelain_z_rejects_malformed_records(self) -> None:
        with self.assertRaises(RefreshError):
            parse_porcelain_z(b"bad\0")
        with self.assertRaises(RefreshError):
            parse_porcelain_z(b"R  new.md\0")

    def test_allowed_changes(self) -> None:
        allowed = (
            "skills-lock.json",
            ".agents/skills/LICENSE",
            ".agents/skills/README.md",
            "docs/agent-teams.md",
            ".agents/skills/brainstorming/SKILL.md",
            ".agents/skills/writing-plans/new/helper.md",
        )
        rejected = (
            ".agents/skills/golang-skills-maintainer/SKILL.md",
            ".agents/skills/golang-skills-maintainer/references/verification.md",
            ".agents/skills/extra/SKILL.md",
            ".agents/skills/brainstorming",
            ".claude/skills",
            ".github/workflows/refresh-skills.yml",
            "AGENTS.md",
            "skills-lock.json.bak",
            "docs/other.md",
        )
        for path in allowed:
            with self.subTest(path=path):
                self.assertTrue(is_allowed_change(path))
        for path in rejected:
            with self.subTest(path=path):
                self.assertFalse(is_allowed_change(path))

    def test_check_changed_paths_lists_unexpected_paths(self) -> None:
        check_changed_paths(
            ["skills-lock.json", ".agents/skills/brainstorming/SKILL.md"]
        )
        with self.assertRaises(RefreshError) as raised:
            check_changed_paths(
                ["skills-lock.json", ".claude/skills", "docs/agent-teams.md"]
            )
        self.assertIn("unexpected changed paths: .claude/skills", str(raised.exception))

    def test_shared_commit_validates_lock_shape(self) -> None:
        self.assertEqual(shared_commit(self.lock(NEW_COMMIT)), NEW_COMMIT)

        cases = []
        mixed = self.lock(NEW_COMMIT)
        mixed["skills"]["brainstorming"]["commit"] = OTHER_COMMIT
        cases.append(("mixed commits", mixed, "must all pin the same commit"))

        missing = self.lock(NEW_COMMIT)
        del missing["skills"]["writing-plans"]
        cases.append(("missing skill", missing, "missing: writing-plans"))

        extra = self.lock(NEW_COMMIT)
        extra["skills"]["extra"] = copy.deepcopy(extra["skills"]["brainstorming"])
        cases.append(("extra skill", extra, "unexpected: extra"))

        short = self.lock(NEW_COMMIT)
        short["skills"]["brainstorming"]["commit"] = "abc"
        cases.append(("short sha", short, "full 40-hex"))

        version = self.lock(NEW_COMMIT)
        version["version"] = 1
        cases.append(("bad version", version, "version must be 2"))

        non_object = self.lock(NEW_COMMIT)
        non_object["skills"]["brainstorming"] = "not-an-object"
        cases.append(("non-object entry", non_object, "must be an object"))

        for label, data, expected in cases:
            with self.subTest(label=label):
                with self.assertRaises(RefreshError) as raised:
                    shared_commit(data)
                self.assertIn(expected, str(raised.exception))

        with self.assertRaises(RefreshError):
            shared_commit([])
        with self.assertRaises(RefreshError):
            shared_commit({"version": 2, "skills": []})

    def test_load_lock_reports_missing_and_invalid_json(self) -> None:
        self.write("skills-lock.json", "{")
        with self.assertRaises(RefreshError) as raised:
            finalize(self.root, OLD_COMMIT)
        self.assertIn("not valid JSON", str(raised.exception))
        (self.root / "skills-lock.json").unlink()
        with self.assertRaises(RefreshError) as raised:
            finalize(self.root, OLD_COMMIT)
        self.assertIn("unable to read", str(raised.exception))

    def test_sync_pinned_commit_updates_every_occurrence(self) -> None:
        self.write(PINNED_COMMIT_DOCS[0], f"Old {OLD_COMMIT}; again {OLD_COMMIT}.\n")
        sync_pinned_commit(self.root, OLD_COMMIT, NEW_COMMIT)
        for doc in PINNED_COMMIT_DOCS:
            text = (self.root / doc).read_text(encoding="utf-8")
            self.assertIn(NEW_COMMIT, text)
            self.assertNotIn(OLD_COMMIT, text)

    def test_sync_pinned_commit_requires_old_sha_in_every_doc(self) -> None:
        self.write(PINNED_COMMIT_DOCS[1], "No pinned commit here.\n")
        before = (self.root / PINNED_COMMIT_DOCS[0]).read_text(encoding="utf-8")
        with self.assertRaises(RefreshError) as raised:
            sync_pinned_commit(self.root, OLD_COMMIT, NEW_COMMIT)
        self.assertIn("docs/agent-teams.md does not record", str(raised.exception))
        after = (self.root / PINNED_COMMIT_DOCS[0]).read_text(encoding="utf-8")
        self.assertEqual(before, after)

    def test_sync_pinned_commit_rejects_equal_or_invalid_commits(self) -> None:
        with self.assertRaises(RefreshError):
            sync_pinned_commit(self.root, OLD_COMMIT, OLD_COMMIT)
        with self.assertRaises(RefreshError):
            sync_pinned_commit(self.root, OLD_COMMIT, "not-a-sha")

    def test_finalize_updates_docs_and_returns_new_commit(self) -> None:
        self.write_new_lock()
        with mock.patch(
            "tools.refresh_skills.core.git_changed_paths",
            return_value=["skills-lock.json"],
        ):
            new = finalize(self.root, OLD_COMMIT)
        self.assertEqual(new, NEW_COMMIT)
        for doc in PINNED_COMMIT_DOCS:
            text = (self.root / doc).read_text(encoding="utf-8")
            self.assertIn(NEW_COMMIT, text)
            self.assertNotIn(OLD_COMMIT, text)

    def test_finalize_rejects_unexpected_paths_before_editing_docs(self) -> None:
        self.write_new_lock()
        with mock.patch(
            "tools.refresh_skills.core.git_changed_paths",
            return_value=["skills-lock.json", ".claude/skills"],
        ):
            with self.assertRaises(RefreshError) as raised:
                finalize(self.root, OLD_COMMIT)
        self.assertIn(".claude/skills", str(raised.exception))
        for doc in PINNED_COMMIT_DOCS:
            self.assertIn(
                OLD_COMMIT, (self.root / doc).read_text(encoding="utf-8")
            )

    def test_finalize_rejects_unchanged_commit(self) -> None:
        with self.assertRaises(RefreshError) as raised:
            finalize(self.root, OLD_COMMIT)
        self.assertIn("still pins", str(raised.exception))

    def test_cli_finalize_prints_commit_and_reports_errors(self) -> None:
        self.write_new_lock()
        stdout = io.StringIO()
        stderr = io.StringIO()
        with mock.patch(
            "tools.refresh_skills.core.git_changed_paths",
            return_value=["skills-lock.json"],
        ):
            with redirect_stdout(stdout), redirect_stderr(stderr):
                code = cli.main(["finalize", "--old", OLD_COMMIT, str(self.root)])
        self.assertEqual(code, 0)
        self.assertIn(NEW_COMMIT, stdout.getvalue())
        self.assertEqual(stderr.getvalue(), "")

        stdout = io.StringIO()
        stderr = io.StringIO()
        with redirect_stdout(stdout), redirect_stderr(stderr):
            code = cli.main(["finalize", "--old", "not-a-sha", str(self.root)])
        self.assertEqual(code, 1)
        self.assertEqual(stdout.getvalue(), "")
        self.assertIn("refresh_skills: ", stderr.getvalue())


if __name__ == "__main__":
    unittest.main()
