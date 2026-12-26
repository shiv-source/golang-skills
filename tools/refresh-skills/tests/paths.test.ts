// Tests for vendored-skill refresh: paths.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { checkChangedPaths, gitChangedPaths, isAllowedChange, parsePorcelainZ } from "../paths.ts";
import { FIXTURE_SKILLS, assertRefreshError, makeGitTemp, write } from "./helpers.ts";

test("parsePorcelainZ handles renames, untracked, spaces, and deletes", () => {
  const data = Buffer.from(
    " M skills-lock.json\0" +
      "R  .agents/skills/brainstorming/new.md\0" +
      ".agents/skills/brainstorming/old.md\0" +
      "?? docs/new file.md\0" +
      " D .agents/skills/writing-plans/gone.md\0",
  );
  assert.deepEqual(parsePorcelainZ(data), [
    "skills-lock.json",
    ".agents/skills/brainstorming/new.md",
    ".agents/skills/brainstorming/old.md",
    "docs/new file.md",
    ".agents/skills/writing-plans/gone.md",
  ]);
  assert.deepEqual(parsePorcelainZ(Buffer.alloc(0)), []);
});

test("parsePorcelainZ rejects malformed records", () => {
  assertRefreshError(() => parsePorcelainZ(Buffer.from("bad\0")), "unexpected git status record");
  assertRefreshError(() => parsePorcelainZ(Buffer.from("R  new.md\0")), "missing its source path");
});

test("isAllowedChange accepts shared metadata and lock-listed skill files", () => {
  const allowed = [
    "skills-lock.json",
    ".agents/skills/LICENSE",
    ".agents/skills/README.md",
    "docs/agent-teams.md",
    ".agents/skills/brainstorming/SKILL.md",
    ".agents/skills/writing-plans/new/helper.md",
  ];
  for (const path of allowed) {
    assert.equal(isAllowedChange(path, FIXTURE_SKILLS), true, path);
  }
});

test("isAllowedChange rejects paths outside the lock's skill list", () => {
  const rejected = [
    ".agents/skills/golang-skills-maintainer/SKILL.md",
    ".agents/skills/golang-skills-maintainer/references/verification.md",
    ".agents/skills/extra/SKILL.md",
    ".agents/skills/brainstorming",
    ".agents/skills/brainstorming/",
    ".claude/skills",
    ".github/workflows/refresh-skills.yml",
    "AGENTS.md",
    "skills-lock.json.bak",
    "docs/other.md",
  ];
  for (const path of rejected) {
    assert.equal(isAllowedChange(path, FIXTURE_SKILLS), false, path);
  }
});

test("isAllowedChange accepts a custom skill only when listed in the lock", () => {
  assert.equal(isAllowedChange(".agents/skills/custom-skill/SKILL.md", ["custom-skill"]), true);
  assert.equal(isAllowedChange(".agents/skills/brainstorming/SKILL.md", ["custom-skill"]), false);
});

test("checkChangedPaths lists unexpected paths", () => {
  checkChangedPaths(["skills-lock.json", ".agents/skills/brainstorming/SKILL.md"], FIXTURE_SKILLS);
  assertRefreshError(
    () => checkChangedPaths(["skills-lock.json", ".claude/skills", "docs/agent-teams.md"], FIXTURE_SKILLS),
    "unexpected changed paths: .claude/skills",
  );
});

test("gitChangedPaths lists untracked files in a new skill directory", (t: TestContext) => {
  const root = makeGitTemp(t);
  write(root, ".agents/skills/news/SKILL.md", "new skill\n");
  const paths = gitChangedPaths(root);
  assert.deepEqual(paths, [".agents/skills/news/SKILL.md"]);
  assert.equal(isAllowedChange(paths[0]!, ["news"]), true);
});

test("gitChangedPaths fails clearly outside a git repository", (t: TestContext) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-nogit-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assertRefreshError(() => gitChangedPaths(root), "git status failed");
});

test("isAllowedChange rejects traversal and empty path segments", () => {
  for (const path of [
    ".agents/skills/brainstorming/../other/file",
    ".agents/skills/brainstorming/./file",
    ".agents/skills/brainstorming//file",
    ".agents/skills/../other/file",
  ]) {
    assert.equal(isAllowedChange(path, FIXTURE_SKILLS), false, path);
  }
});
