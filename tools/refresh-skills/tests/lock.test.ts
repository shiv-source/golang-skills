// Tests for vendored-skill refresh: lock.

import assert from "node:assert/strict";
import test from "node:test";

import { lockState, sharedCommit } from "../lock.ts";
import { FIXTURE_SKILLS, NEW_COMMIT, OTHER_COMMIT, assertRefreshError, makeLock } from "./helpers.ts";

test("lockState derives the shared commit, sorted skills, and sources", () => {
  assert.deepEqual(lockState(makeLock(NEW_COMMIT)), {
    commit: NEW_COMMIT,
    skills: [...FIXTURE_SKILLS].sort(),
    sources: [{ source: "obra/superpowers", sourceType: "github" }],
  });
  assert.equal(sharedCommit(makeLock(NEW_COMMIT)), NEW_COMMIT);
  assert.deepEqual(lockState(makeLock(NEW_COMMIT, ["zeta", "alpha"])), {
    commit: NEW_COMMIT,
    skills: ["alpha", "zeta"],
    sources: [{ source: "obra/superpowers", sourceType: "github" }],
  });
});

test("lockState derives multiple sources from lock entries", () => {
  const lock = makeLock(NEW_COMMIT, ["zeta", "alpha"]);
  lock.skills.zeta!.source = "other/repo";
  lock.skills.zeta!.sourceType = "gitlab";
  assert.deepEqual(lockState(lock).sources, [
    { source: "obra/superpowers", sourceType: "github" },
    { source: "other/repo", sourceType: "gitlab" },
  ]);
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
  (nonObject.skills as Record<string, unknown>).brainstorming = "not-an-object";
  assertRefreshError(() => lockState(nonObject), "must be an object");

  const shortSha = makeLock(NEW_COMMIT);
  shortSha.skills.brainstorming!.commit = "abc";
  assertRefreshError(() => lockState(shortSha), "full 40-hex");

  const mixed = makeLock(NEW_COMMIT);
  mixed.skills.brainstorming!.commit = OTHER_COMMIT;
  assertRefreshError(() => lockState(mixed), "must all pin the same commit");
});

test("lockState rejects unsafe skill names", () => {
  for (const name of ["", ".", "..", "a/b", "a\\b", "bad\nname", " leading", "-leading"]) {
    const unsafe = { version: 2, skills: { [name]: { commit: NEW_COMMIT } } };
    assertRefreshError(() => lockState(unsafe), "unsafe skill name");
  }
});

test("lockState rejects extra top-level keys and unsafe metadata", () => {
  const extra = makeLock(NEW_COMMIT);
  extra.extra = true;
  assertRefreshError(() => lockState(extra), "unexpected top-level keys: extra");

  const unsafeSource = makeLock(NEW_COMMIT);
  unsafeSource.skills.brainstorming!.source = "bad source";
  assertRefreshError(() => lockState(unsafeSource), "safe owner/repo string");

  const unsafeType = makeLock(NEW_COMMIT);
  unsafeType.skills.brainstorming!.sourceType = "git lab";
  assertRefreshError(() => lockState(unsafeType), "sourceType must be a safe string");

  const wrongRef = makeLock(NEW_COMMIT);
  wrongRef.skills.brainstorming!.ref = OTHER_COMMIT;
  assertRefreshError(() => lockState(wrongRef), "ref must equal commit");
});
