// Tests for the vendored-skill refresh finalizer.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import {
  PINNED_COMMIT_DOCS,
  RefreshError,
  checkChangedPaths,
  finalize,
  isAllowedChange,
  lockState,
  main,
  parsePorcelainZ,
  sharedCommit,
  syncPinnedCommit,
} from "./refresh-skills.mjs";

const OLD_COMMIT = "522986dabe61efd8bee711a6ffe30df679cf6195";
const NEW_COMMIT = "a".repeat(40);
const OTHER_COMMIT = "b".repeat(40);
const FIXTURE_SKILLS = ["brainstorming", "receiving-code-review", "verification-before-completion", "writing-plans"];

function write(root, relative, text) {
  const path = join(root, relative);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, "utf8");
}

function makeLock(commit, names = FIXTURE_SKILLS) {
  const skills = {};
  for (const name of names) {
    skills[name] = {
      commit,
      computedHash: "0".repeat(64),
      ref: commit,
      skillPath: `skills/${name}/SKILL.md`,
      source: "obra/superpowers",
      sourceType: "github",
    };
  }
  return { version: 2, skills };
}

function setup(t, names = FIXTURE_SKILLS) {
  const root = mkdtempSync(join(tmpdir(), "refresh-skills-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, "skills-lock.json", JSON.stringify(makeLock(OLD_COMMIT, names)));
  for (const doc of PINNED_COMMIT_DOCS) {
    write(root, doc, `Pinned at \`${OLD_COMMIT}\`.\n`);
  }
  write(root, ".agents/skills/LICENSE", "MIT\n");
  return root;
}

function assertRefreshError(fn, expected) {
  assert.throws(fn, (error) => {
    assert.ok(error instanceof RefreshError, `expected RefreshError, got ${error}`);
    assert.ok(error.message.includes(expected), `expected message to include "${expected}", got "${error.message}"`);
    return true;
  });
}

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

test("lockState derives the shared commit and sorted skills", () => {
  assert.deepEqual(lockState(makeLock(NEW_COMMIT)), {
    commit: NEW_COMMIT,
    skills: [...FIXTURE_SKILLS].sort(),
  });
  assert.equal(sharedCommit(makeLock(NEW_COMMIT)), NEW_COMMIT);
  assert.deepEqual(lockState(makeLock(NEW_COMMIT, ["zeta", "alpha"])), {
    commit: NEW_COMMIT,
    skills: ["alpha", "zeta"],
  });
});

test("lockState rejects an invalid lock envelope", () => {
  assertRefreshError(() => lockState([]), "must be a JSON object");
  const badVersion = makeLock(NEW_COMMIT);
  badVersion.version = 1;
  assertRefreshError(() => lockState(badVersion), "version must be 2");
  assertRefreshError(() => lockState({ version: 2, skills: [] }), "must contain a skills object");
});

test("lockState requires at least one vendored skill", () => {
  assertRefreshError(() => lockState({ version: 2, skills: {} }), "at least one vendored skill");
});

test("lockState rejects non-object entries and invalid or mixed commits", () => {
  const nonObject = makeLock(NEW_COMMIT);
  nonObject.skills.brainstorming = "not-an-object";
  assertRefreshError(() => lockState(nonObject), "must be an object");

  const shortSha = makeLock(NEW_COMMIT);
  shortSha.skills.brainstorming.commit = "abc";
  assertRefreshError(() => lockState(shortSha), "full 40-hex");

  const mixed = makeLock(NEW_COMMIT);
  mixed.skills.brainstorming.commit = OTHER_COMMIT;
  assertRefreshError(() => lockState(mixed), "must all pin the same commit");
});

test("lockState rejects unsafe skill names", () => {
  for (const name of ["", ".", "..", "a/b", "a\\b"]) {
    const unsafe = { version: 2, skills: { [name]: { commit: NEW_COMMIT } } };
    assertRefreshError(() => lockState(unsafe), "unsafe skill name");
  }
});

test("loadLock reports missing and invalid JSON", (t) => {
  const root = setup(t);
  write(root, "skills-lock.json", "{");
  assertRefreshError(() => finalize(root, OLD_COMMIT), "not valid JSON");
  rmSync(join(root, "skills-lock.json"));
  assertRefreshError(() => finalize(root, OLD_COMMIT), "unable to read");
});

test("syncPinnedCommit updates every occurrence", (t) => {
  const root = setup(t);
  write(root, PINNED_COMMIT_DOCS[0], `Old ${OLD_COMMIT}; again ${OLD_COMMIT}.\n`);
  syncPinnedCommit(root, OLD_COMMIT, NEW_COMMIT);
  for (const doc of PINNED_COMMIT_DOCS) {
    const text = readFileSync(join(root, doc), "utf8");
    assert.ok(text.includes(NEW_COMMIT), doc);
    assert.ok(!text.includes(OLD_COMMIT), doc);
  }
});

test("syncPinnedCommit requires the old SHA in every doc without partial writes", (t) => {
  const root = setup(t);
  const before = readFileSync(join(root, PINNED_COMMIT_DOCS[0]), "utf8");
  write(root, PINNED_COMMIT_DOCS[1], "No pinned commit here.\n");
  assertRefreshError(() => syncPinnedCommit(root, OLD_COMMIT, NEW_COMMIT), "docs/agent-teams.md does not record");
  assert.equal(readFileSync(join(root, PINNED_COMMIT_DOCS[0]), "utf8"), before);
});

test("syncPinnedCommit rejects equal or invalid commits", (t) => {
  const root = setup(t);
  assertRefreshError(() => syncPinnedCommit(root, OLD_COMMIT, OLD_COMMIT), "must differ");
  assertRefreshError(() => syncPinnedCommit(root, OLD_COMMIT, "not-a-sha"), "full 40-hex");
});

test("finalize updates docs and returns the new commit", (t) => {
  const root = setup(t);
  write(root, "skills-lock.json", JSON.stringify(makeLock(NEW_COMMIT)));
  assert.equal(finalize(root, OLD_COMMIT, ["skills-lock.json"]), NEW_COMMIT);
  for (const doc of PINNED_COMMIT_DOCS) {
    const text = readFileSync(join(root, doc), "utf8");
    assert.ok(text.includes(NEW_COMMIT), doc);
    assert.ok(!text.includes(OLD_COMMIT), doc);
  }
});

test("finalize rejects unexpected paths before editing docs", (t) => {
  const root = setup(t);
  write(root, "skills-lock.json", JSON.stringify(makeLock(NEW_COMMIT)));
  assertRefreshError(() => finalize(root, OLD_COMMIT, ["skills-lock.json", ".claude/skills"]), ".claude/skills");
  for (const doc of PINNED_COMMIT_DOCS) {
    assert.ok(readFileSync(join(root, doc), "utf8").includes(OLD_COMMIT), doc);
  }
});

test("finalize limits skill folders to those listed in the lock", (t) => {
  const root = setup(t, ["alpha"]);
  write(root, "skills-lock.json", JSON.stringify(makeLock(NEW_COMMIT, ["alpha"])));
  assertRefreshError(
    () => finalize(root, OLD_COMMIT, ["skills-lock.json", ".agents/skills/brainstorming/SKILL.md"]),
    ".agents/skills/brainstorming/SKILL.md",
  );
  assert.equal(finalize(root, OLD_COMMIT, ["skills-lock.json", ".agents/skills/alpha/SKILL.md"]), NEW_COMMIT);
  for (const doc of PINNED_COMMIT_DOCS) {
    assert.ok(readFileSync(join(root, doc), "utf8").includes(NEW_COMMIT), doc);
  }
});

test("finalize rejects an unchanged commit", (t) => {
  const root = setup(t);
  assertRefreshError(() => finalize(root, OLD_COMMIT), "still pins");
});

test("cli reports validation and usage errors", (t) => {
  const root = setup(t);
  const stdout = [];
  const stderr = [];
  const io = {
    log: (message) => stdout.push(message),
    error: (message) => stderr.push(message),
  };
  assert.equal(main(["finalize", "--old", "not-a-sha", root], io), 1);
  assert.deepEqual(stdout, []);
  assert.match(stderr[0], /^refresh-skills: /);
  assert.equal(main(["unknown"], io), 2);
  assert.match(stderr[1], /^usage: /);
});

test("cli finalize syncs docs in a git working tree", (t) => {
  const root = setup(t);
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["add", "-A"], { cwd: root });
  execFileSync(
    "git",
    [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-q",
      "-m",
      "fixture",
    ],
    { cwd: root },
  );
  write(root, "skills-lock.json", JSON.stringify(makeLock(NEW_COMMIT)));
  const stdout = [];
  const stderr = [];
  const io = {
    log: (message) => stdout.push(message),
    error: (message) => stderr.push(message),
  };
  assert.equal(main(["finalize", "--old", OLD_COMMIT, root], io), 0);
  assert.deepEqual(stderr, []);
  assert.ok(stdout[0].includes(NEW_COMMIT));
  for (const doc of PINNED_COMMIT_DOCS) {
    const text = readFileSync(join(root, doc), "utf8");
    assert.ok(text.includes(NEW_COMMIT), doc);
    assert.ok(!text.includes(OLD_COMMIT), doc);
  }
});
