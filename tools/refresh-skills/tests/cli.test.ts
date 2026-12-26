// Tests for vendored-skill refresh: cli.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { main } from "../cli.ts";
import { NEW_COMMIT, OLD_COMMIT, PINNED_COMMIT_DOCS, initGitRepo, setup, writeValidLock } from "./helpers.ts";

test("cli paths prints lock-derived pathspecs", (t: TestContext) => {
  const root = setup(t, ["zeta", "alpha"]);
  const stdout: string[] = [];
  const stderr: string[] = [];
  const io = {
    log: (message: string) => stdout.push(message),
    error: (message: string) => stderr.push(message),
  };
  assert.equal(main(["paths", root], io), 0);
  assert.deepEqual(stdout[0]!.split("\n"), [
    "skills-lock.json",
    ".agents/skills/LICENSE",
    ".agents/skills/README.md",
    "docs/agent-teams.md",
    ".agents/skills/alpha/",
    ".agents/skills/zeta/",
  ]);
  assert.deepEqual(stderr, []);
});

test("cli reports validation and usage errors", (t: TestContext) => {
  const root = setup(t);
  const stdout: string[] = [];
  const stderr: string[] = [];
  const io = {
    log: (message: string) => stdout.push(message),
    error: (message: string) => stderr.push(message),
  };
  assert.equal(main(["finalize", "--old", "not-a-sha", root], io), 1);
  assert.deepEqual(stdout, []);
  assert.match(stderr[0]!, /^refresh-skills: /);
  assert.equal(main(["unknown"], io), 2);
  assert.match(stderr[1]!, /^usage: /);
});

test("cli commit and info read the lock dynamically", (t: TestContext) => {
  const root = setup(t, ["alpha", "beta"]);
  const stdout: string[] = [];
  const stderr: string[] = [];
  const io = {
    log: (message: string) => stdout.push(message),
    error: (message: string) => stderr.push(message),
  };
  assert.equal(main(["commit", root], io), 0);
  assert.equal(stdout[0]!, OLD_COMMIT);
  assert.equal(main(["info", root], io), 0);
  assert.deepEqual(JSON.parse(stdout[1]!), {
    commit: OLD_COMMIT,
    skills: ["alpha", "beta"],
    sources: [{ source: "obra/superpowers", sourceType: "github" }],
  });
  assert.deepEqual(stderr, []);
});

test("cli finalize syncs docs in a git working tree", (t: TestContext) => {
  const root = setup(t);
  initGitRepo(root);
  writeValidLock(root, NEW_COMMIT);
  const stdout: string[] = [];
  const stderr: string[] = [];
  const io = {
    log: (message: string) => stdout.push(message),
    error: (message: string) => stderr.push(message),
  };
  assert.equal(main(["finalize", "--old", OLD_COMMIT, root], io), 0);
  assert.deepEqual(stderr, []);
  assert.ok(stdout[0]!.includes(NEW_COMMIT));
  for (const doc of PINNED_COMMIT_DOCS) {
    const text = readFileSync(join(root, doc), "utf8");
    assert.ok(text.includes(NEW_COMMIT), doc);
    assert.ok(!text.includes(OLD_COMMIT), doc);
  }
});
