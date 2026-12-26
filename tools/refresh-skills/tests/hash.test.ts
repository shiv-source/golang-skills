// Tests for vendored-skill refresh: hash.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import type { RefreshLockEntry } from "../types.ts";
import { computedSkillHash, verifyLock } from "../hash.ts";
import { FIXTURE_SKILLS, OLD_COMMIT, type MutableLock, assertRefreshError, setup, write } from "./helpers.ts";

test("computedSkillHash matches a known manifest", (t: TestContext) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-hash-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, "demo/SKILL.md", "hello\n");
  assert.equal(
    computedSkillHash(join(root, "demo")),
    "e89a4e45e0c8e8d871d53ddcd2f899f4dcb559b83cfc1779a6f0557a88286f19",
  );
});

test("computedSkillHash normalizes CRLF and ignores metadata and cache paths", (t: TestContext) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-hash-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, "demo/SKILL.md", "line1\r\nline2\r\n");
  write(root, "demo/metadata.json", "ignored");
  write(root, "demo/.git/config", "ignored");
  write(root, "demo/__pycache__/file.pyc", "ignored");
  write(root, "demo/sub/.pypackages__/file", "ignored");
  const crlf = computedSkillHash(join(root, "demo"));
  write(root, "demo/SKILL.md", "line1\nline2\n");
  assert.equal(computedSkillHash(join(root, "demo")), crlf);
});

test("computedSkillHash preserves CRLF in binary files containing NUL", (t: TestContext) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-hash-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "a"));
  mkdirSync(join(root, "b"));
  writeFileSync(join(root, "a/data.bin"), Buffer.from("a\r\nb\0"));
  writeFileSync(join(root, "b/data.bin"), Buffer.from("a\nb\0"));
  assert.notEqual(computedSkillHash(join(root, "a")), computedSkillHash(join(root, "b")));
});

test("computedSkillHash ignores symlinks consistently", (t: TestContext) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-hash-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, "demo/SKILL.md", "hello\n");
  write(root, "outside.txt", "outside\n");
  mkdirSync(join(root, "outside-dir"));
  write(root, "outside-dir/file.txt", "outside\n");
  symlinkSync(join(root, "outside.txt"), join(root, "demo/link.txt"));
  symlinkSync(join(root, "outside-dir"), join(root, "demo/link-dir"));
  assert.equal(
    computedSkillHash(join(root, "demo")),
    "e89a4e45e0c8e8d871d53ddcd2f899f4dcb559b83cfc1779a6f0557a88286f19",
  );
});

test("computedSkillHash normalizes CRLF across chunk boundaries", (t: TestContext) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-hash-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const prefix = "a".repeat(64 * 1024 - 1);
  write(root, "crlf/SKILL.md", `${prefix}\r\n${"b".repeat(10)}\r\n`);
  write(root, "lf/SKILL.md", `${prefix}\n${"b".repeat(10)}\n`);
  assert.equal(computedSkillHash(join(root, "crlf")), computedSkillHash(join(root, "lf")));
});

test("computedSkillHash matches the repository lock", () => {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
  const lock = JSON.parse(readFileSync(join(repoRoot, "skills-lock.json"), "utf8")) as {
    skills: Record<string, RefreshLockEntry>;
  };
  for (const [name, entry] of Object.entries(lock.skills)) {
    assert.equal(computedSkillHash(join(repoRoot, ".agents/skills", name)), entry.computedHash, name);
  }
});

test("verifyLock accepts a valid lock and skill folders", (t: TestContext) => {
  const root = setup(t);
  const lock = JSON.parse(readFileSync(join(root, "skills-lock.json"), "utf8")) as MutableLock;
  assert.deepEqual(verifyLock(root, lock), {
    commit: OLD_COMMIT,
    skills: [...FIXTURE_SKILLS].sort(),
    sources: [{ source: "obra/superpowers", sourceType: "github" }],
  });
});

test("verifyLock accepts sources and source types read from the lock", (t: TestContext) => {
  const root = setup(t);
  const lock = JSON.parse(readFileSync(join(root, "skills-lock.json"), "utf8")) as MutableLock;
  for (const entry of Object.values(lock.skills)) {
    entry.source = "other/skills";
    entry.sourceType = "gitlab";
    entry.skillPath = "vendor/custom/SKILL.md";
  }
  assert.deepEqual(verifyLock(root, lock), {
    commit: OLD_COMMIT,
    skills: [...FIXTURE_SKILLS].sort(),
    sources: [{ source: "other/skills", sourceType: "gitlab" }],
  });
});

test("verifyLock rejects entry field and metadata problems", (t: TestContext) => {
  const root = setup(t);
  const base = JSON.parse(readFileSync(join(root, "skills-lock.json"), "utf8")) as MutableLock;
  const cases: Array<[string, (lock: MutableLock) => void, string]> = [
    [
      "missing field",
      (lock) => {
        delete lock.skills.brainstorming!.source;
      },
      "invalid fields (missing: source)",
    ],
    [
      "extra field",
      (lock) => {
        lock.skills.brainstorming!.extra = true;
      },
      "unexpected: extra",
    ],
    [
      "empty source",
      (lock) => {
        lock.skills.brainstorming!.source = "";
      },
      "source must be a non-empty string",
    ],
    [
      "empty source type",
      (lock) => {
        lock.skills.brainstorming!.sourceType = "";
      },
      "sourceType must be a non-empty string",
    ],
    [
      "empty ref",
      (lock) => {
        lock.skills.brainstorming!.ref = "";
      },
      "ref must be a non-empty string",
    ],
    [
      "empty skill path",
      (lock) => {
        lock.skills.brainstorming!.skillPath = "";
      },
      "skillPath must be a non-empty string",
    ],
    [
      "bad hash format",
      (lock) => {
        lock.skills.brainstorming!.computedHash = "abc";
      },
      "full 64-hex",
    ],
  ];
  for (const [, mutate, expected] of cases) {
    const lock = structuredClone(base);
    mutate(lock);
    assertRefreshError(() => verifyLock(root, lock), expected);
  }
});

test("verifyLock rejects hash mismatches and missing skill folders", (t: TestContext) => {
  const root = setup(t);
  const valid = JSON.parse(readFileSync(join(root, "skills-lock.json"), "utf8")) as MutableLock;
  const tampered = structuredClone(valid);
  tampered.skills.brainstorming!.computedHash = "0".repeat(64);
  assertRefreshError(() => verifyLock(root, tampered), "content does not match computedHash");
  rmSync(join(root, ".agents/skills/writing-plans"), { recursive: true });
  assertRefreshError(() => verifyLock(root, valid), "unable to hash skill 'writing-plans'");
});

test("computedSkillHash returns the SHA-256 of empty content for an empty directory", (t: TestContext) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-hash-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "empty"));
  assert.equal(
    computedSkillHash(join(root, "empty")),
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  );
});

test("computedSkillHash preserves lone CR at EOF", (t: TestContext) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-hash-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, "lone/SKILL.md", "line\r");
  write(root, "crlf/SKILL.md", "line\r\n");
  assert.notEqual(computedSkillHash(join(root, "lone")), computedSkillHash(join(root, "crlf")));
});
