// Shared fixtures and helpers for vendored-skill refresh tests.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { TestContext } from "node:test";

import { RefreshError } from "../errors.ts";
import { PINNED_COMMIT_DOCS } from "../finalize.ts";
import { computedSkillHash } from "../hash.ts";

export { PINNED_COMMIT_DOCS };
export const OLD_COMMIT = "522986dabe61efd8bee711a6ffe30df679cf6195";
export const NEW_COMMIT = "a".repeat(40);
export const OTHER_COMMIT = "b".repeat(40);
export const FIXTURE_SKILLS = [
  "brainstorming",
  "receiving-code-review",
  "verification-before-completion",
  "writing-plans",
];

/** Loose lock shape for mutating deliberately invalid fixtures. */
export interface MutableLock {
  version: number;
  skills: Record<string, Record<string, unknown>>;
  [key: string]: unknown;
}

export function write(root: string, relative: string, text: string): void {
  const path = join(root, relative);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, "utf8");
}

export function makeLock(commit: string, names: string[] = FIXTURE_SKILLS): MutableLock {
  const skills: Record<string, Record<string, unknown>> = {};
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

export function writeValidLock(root: string, commit: string, names: string[] = FIXTURE_SKILLS): void {
  const skills: Record<string, Record<string, unknown>> = {};
  for (const name of names) {
    write(root, `.agents/skills/${name}/SKILL.md`, `---\nname: ${name}\n---\n\nBody.\n`);
    skills[name] = {
      commit,
      computedHash: computedSkillHash(join(root, ".agents/skills", name)),
      ref: commit,
      skillPath: `skills/${name}/SKILL.md`,
      source: "obra/superpowers",
      sourceType: "github",
    };
  }
  write(root, "skills-lock.json", JSON.stringify({ version: 2, skills }));
}

export function setup(t: TestContext, names: string[] = FIXTURE_SKILLS): string {
  const root = mkdtempSync(join(tmpdir(), "refresh-skills-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeValidLock(root, OLD_COMMIT, names);
  for (const doc of PINNED_COMMIT_DOCS) {
    write(root, doc, `Pinned at \`${OLD_COMMIT}\`.\n`);
  }
  write(root, ".agents/skills/LICENSE", "MIT\n");
  return root;
}

export function makeGitTemp(t: TestContext): string {
  const root = mkdtempSync(join(tmpdir(), "refresh-git-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q"], { cwd: root });
  return root;
}

export function initGitRepo(root: string): void {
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
}

export function assertRefreshError(fn: () => unknown, expected: string): void {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof RefreshError, `expected RefreshError, got ${error}`);
    assert.ok(error.message.includes(expected), `expected message to include "${expected}", got "${error.message}"`);
    return true;
  });
}
