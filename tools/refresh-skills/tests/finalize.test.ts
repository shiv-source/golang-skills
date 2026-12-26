// Tests for vendored-skill refresh: finalize.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { finalize, syncPinnedCommit, verify } from "../finalize.ts";
import {
  NEW_COMMIT,
  OLD_COMMIT,
  PINNED_COMMIT_DOCS,
  assertRefreshError,
  initGitRepo,
  setup,
  write,
  writeValidLock,
} from "./helpers.ts";

test("loadLock reports missing and invalid JSON", (t: TestContext) => {
  const root = setup(t);
  write(root, "skills-lock.json", "{");
  assertRefreshError(() => finalize(root, OLD_COMMIT), "not valid JSON");
  rmSync(join(root, "skills-lock.json"));
  assertRefreshError(() => finalize(root, OLD_COMMIT), "unable to read");
});

test("syncPinnedCommit updates every occurrence", (t: TestContext) => {
  const root = setup(t);
  write(root, PINNED_COMMIT_DOCS[0], `Old ${OLD_COMMIT}; again ${OLD_COMMIT}.\n`);
  syncPinnedCommit(root, OLD_COMMIT, NEW_COMMIT);
  for (const doc of PINNED_COMMIT_DOCS) {
    const text = readFileSync(join(root, doc), "utf8");
    assert.ok(text.includes(NEW_COMMIT), doc);
    assert.ok(!text.includes(OLD_COMMIT), doc);
  }
});

test("syncPinnedCommit requires the old SHA in every doc without partial writes", (t: TestContext) => {
  const root = setup(t);
  const before = readFileSync(join(root, PINNED_COMMIT_DOCS[0]), "utf8");
  write(root, PINNED_COMMIT_DOCS[1], "No pinned commit here.\n");
  assertRefreshError(() => syncPinnedCommit(root, OLD_COMMIT, NEW_COMMIT), "docs/agent-teams.md does not record");
  assert.equal(readFileSync(join(root, PINNED_COMMIT_DOCS[0]), "utf8"), before);
});

test("syncPinnedCommit rejects equal or invalid commits", (t: TestContext) => {
  const root = setup(t);
  assertRefreshError(() => syncPinnedCommit(root, OLD_COMMIT, OLD_COMMIT), "must differ");
  assertRefreshError(() => syncPinnedCommit(root, OLD_COMMIT, "not-a-sha"), "full 40-hex");
});

test("finalize updates docs and returns the new commit", (t: TestContext) => {
  const root = setup(t);
  writeValidLock(root, NEW_COMMIT);
  assert.equal(finalize(root, OLD_COMMIT, ["skills-lock.json"]), NEW_COMMIT);
  for (const doc of PINNED_COMMIT_DOCS) {
    const text = readFileSync(join(root, doc), "utf8");
    assert.ok(text.includes(NEW_COMMIT), doc);
    assert.ok(!text.includes(OLD_COMMIT), doc);
  }
});

test("finalize rejects unexpected paths before editing docs", (t: TestContext) => {
  const root = setup(t);
  writeValidLock(root, NEW_COMMIT);
  assertRefreshError(() => finalize(root, OLD_COMMIT, ["skills-lock.json", ".claude/skills"]), ".claude/skills");
  for (const doc of PINNED_COMMIT_DOCS) {
    assert.ok(readFileSync(join(root, doc), "utf8").includes(OLD_COMMIT), doc);
  }
});

test("finalize limits skill folders to those listed in the lock", (t: TestContext) => {
  const root = setup(t, ["alpha"]);
  writeValidLock(root, NEW_COMMIT, ["alpha"]);
  assertRefreshError(
    () => finalize(root, OLD_COMMIT, ["skills-lock.json", ".agents/skills/brainstorming/SKILL.md"]),
    ".agents/skills/brainstorming/SKILL.md",
  );
  assert.equal(finalize(root, OLD_COMMIT, ["skills-lock.json", ".agents/skills/alpha/SKILL.md"]), NEW_COMMIT);
  for (const doc of PINNED_COMMIT_DOCS) {
    assert.ok(readFileSync(join(root, doc), "utf8").includes(NEW_COMMIT), doc);
  }
});

test("finalize never touches custom or project skills", (t: TestContext) => {
  const root = setup(t);
  writeValidLock(root, NEW_COMMIT);
  const customPaths = [
    ".agents/skills/golang-skills-maintainer/SKILL.md",
    "skills/golang/SKILL.md",
    "skills/golang-echo/SKILL.md",
  ];
  for (const path of customPaths) {
    assertRefreshError(() => finalize(root, OLD_COMMIT, ["skills-lock.json", path]), path);
  }
  for (const doc of PINNED_COMMIT_DOCS) {
    assert.ok(readFileSync(join(root, doc), "utf8").includes(OLD_COMMIT), doc);
  }
});

test("finalize rejects an unchanged commit", (t: TestContext) => {
  const root = setup(t);
  assertRefreshError(() => finalize(root, OLD_COMMIT), "still pins");
});

test("verify checks lock, hashes, pinned docs, and staged paths", (t: TestContext) => {
  const root = setup(t);
  initGitRepo(root);
  writeValidLock(root, NEW_COMMIT);
  finalize(root, OLD_COMMIT);
  execFileSync("git", ["add", "-A"], { cwd: root });
  assert.equal(verify(root).commit, NEW_COMMIT);

  write(root, ".claude/skills", "unexpected\n");
  execFileSync("git", ["add", "-A"], { cwd: root });
  assertRefreshError(() => verify(root), ".claude/skills");
});
