// Tests for skill-upgrades: guard.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { SkillUpgradeError } from "../errors.ts";
import { guardChanges, guardPatch, parseNameStatus } from "../guard.ts";
import { applyPins } from "../pending.ts";

import {
  LATER,
  LOCK_PATH,
  SCHEMA_PATH,
  TS,
  cobraUpdate,
  goUpdate,
  makeLock,
  makePending,
  setupRepo,
  viperUpdate,
  write,
} from "./helpers.ts";

test("parseNameStatus reads modified, added, deleted, and renamed paths", () => {
  const parsed = parseNameStatus(
    "M\tskills/golang/SKILL.md\nA\tskills/golang/new.md\nD\tskills/golang/old.md\nR100\told.md\tnew.md\n",
  );
  assert.deepEqual(parsed, [
    { status: "M", path: "skills/golang/SKILL.md" },
    { status: "A", path: "skills/golang/new.md" },
    { status: "D", path: "skills/golang/old.md" },
    { status: "R100", path: "new.md", from: "old.md" },
  ]);
});

test("guardChanges accepts modified pending-owned files and the lock with target versions", (t: TestContext) => {
  const root = setupRepo(t);
  const base = makeLock();
  const pending = makePending("golang", [goUpdate()]);
  const next = applyPins(base, "golang", pending, LATER, { lockPath: LOCK_PATH });
  write(root, "skills/golang/SKILL.md", "Go 1.27.6 and Viper v1.21.0.\n");
  write(root, "skills/golang-migration/SKILL.md", "Destination go1.27.6.\n");
  const changes = parseNameStatus(`M\tskills/golang/SKILL.md\nM\tskills/golang-migration/SKILL.md\nM\t${LOCK_PATH}\n`);
  assert.doesNotThrow(() =>
    guardChanges(next, "golang", pending, changes, {
      root,
      lockPath: LOCK_PATH,
      baseLock: base,
    }),
  );
});

test("guardChanges rejects lock tampering, other-scope changes, and timestamp violations", (t: TestContext) => {
  const root = setupRepo(t);
  const base = makeLock();
  const pending = makePending("golang", [goUpdate()]);
  const next = applyPins(base, "golang", pending, LATER, { lockPath: LOCK_PATH });
  write(root, "skills/golang/SKILL.md", "Go 1.27.6 and Viper v1.21.0.\n");
  write(root, "skills/golang-migration/SKILL.md", "Destination go1.27.6.\n");
  const changes = parseNameStatus(`M\tskills/golang/SKILL.md\nM\tskills/golang-migration/SKILL.md\nM\t${LOCK_PATH}\n`);
  const options = { root, lockPath: LOCK_PATH, baseLock: base };

  const otherScope = structuredClone(next);
  otherScope.scopes.packages!.sources.cobra!.pinned = "v1.10.3";
  assert.throws(() => guardChanges(otherScope, "golang", pending, changes, options), /scope packages must not change/i);

  const extraField = structuredClone(next);
  extraField.scopes.golang!.sources["go-1.27"]!.name = "Go2";
  assert.throws(
    () => guardChanges(extraField, "golang", pending, changes, options),
    /changed fields other than pinned\/lastUpdatedAt/i,
  );

  const wrongPin = structuredClone(next);
  wrongPin.scopes.golang!.sources["go-1.27"]!.pinned = "1.27.7";
  assert.throws(() => guardChanges(wrongPin, "golang", pending, changes, options), /pin must advance/i);

  const older = structuredClone(next);
  older.scopes.golang!.sources["go-1.27"]!.lastUpdatedAt = "2026-12-26T14:00:00Z";
  older.scopes.golang!.lastUpdatedAt = TS;
  assert.throws(() => guardChanges(older, "golang", pending, changes, options), /must not move backwards/i);

  const twoPending = makePending("golang", [goUpdate(), viperUpdate()]);
  const twoNext = applyPins(base, "golang", twoPending, LATER, { lockPath: LOCK_PATH });
  const differentTimes = structuredClone(twoNext);
  differentTimes.scopes.golang!.sources.viper!.lastUpdatedAt = "2026-12-26T17:30:00Z";
  differentTimes.scopes.golang!.lastUpdatedAt = LATER;
  assert.throws(
    () => guardChanges(differentTimes, "golang", twoPending, changes, options),
    /share one publish timestamp/i,
  );

  const baseMoved = structuredClone(base);
  baseMoved.scopes.golang!.sources["go-1.27"]!.pinned = "1.27.4";
  assert.throws(
    () => guardChanges(next, "golang", pending, changes, { ...options, baseLock: baseMoved }),
    /does not match pinned/i,
  );
});

test("guardChanges requires list of lock changes and rejects tooling and other scopes", (t: TestContext) => {
  const root = setupRepo(t);
  const base = makeLock();
  const pending = makePending("golang", [goUpdate()]);
  const next = applyPins(base, "golang", pending, LATER, { lockPath: LOCK_PATH });
  write(root, "skills/golang/SKILL.md", "Go 1.27.6 and Viper v1.21.0.\n");
  write(root, "skills/golang-migration/SKILL.md", "Destination go1.27.6.\n");
  const options = { root, lockPath: LOCK_PATH, baseLock: base };
  const skillChanges = parseNameStatus("M\tskills/golang/SKILL.md\nM\tskills/golang-migration/SKILL.md\n");

  assert.throws(() => guardChanges(next, "golang", pending, skillChanges, options), /lock change is not listed/i);
  for (const path of [
    "tools/skill-upgrades/cli.ts",
    "package.json",
    ".prettierrc.json",
    "tools/markdown_policy/__main__.py",
    SCHEMA_PATH,
    "skills/golang-echo/SKILL.md",
  ]) {
    assert.throws(
      () => guardChanges(next, "golang", pending, parseNameStatus(`M\t${path}\n`), options),
      /outside owned skills/i,
    );
  }
});

test("guardChanges allows only pending update skills, not all scope skills", (t: TestContext) => {
  const root = setupRepo(t);
  const base = makeLock();
  const pending = makePending("golang", [viperUpdate()]);
  const next = applyPins(base, "golang", pending, LATER, { lockPath: LOCK_PATH });
  write(root, "skills/golang/SKILL.md", "Go 1.27.5 and Viper v1.21.1.\n");
  const options = { root, lockPath: LOCK_PATH, baseLock: base };
  assert.doesNotThrow(() =>
    guardChanges(next, "golang", pending, parseNameStatus(`M\tskills/golang/SKILL.md\nM\t${LOCK_PATH}\n`), options),
  );
  assert.throws(
    () =>
      guardChanges(
        next,
        "golang",
        pending,
        parseNameStatus(`M\tskills/golang/SKILL.md\nM\tskills/golang-migration/SKILL.md\nM\t${LOCK_PATH}\n`),
        options,
      ),
    /outside owned skills/i,
  );
});

test("guardChanges rejects paths outside owned skills, additions, deletions, and traversal", (t: TestContext) => {
  const root = setupRepo(t);
  const lock = makeLock();
  const pending = makePending("golang", []);
  const options = { root, lockPath: LOCK_PATH };
  assert.throws(
    () => guardChanges(lock, "golang", pending, parseNameStatus("M\tskills/golang-echo/SKILL.md\n"), options),
    /outside owned skills/i,
  );
  assert.throws(
    () => guardChanges(lock, "golang", pending, parseNameStatus("A\tskills/golang/new.md\n"), options),
    /only modifications/i,
  );
  assert.throws(
    () => guardChanges(lock, "golang", pending, parseNameStatus("D\tskills/golang/old.md\n"), options),
    /only modifications/i,
  );
  assert.throws(
    () => guardChanges(lock, "golang", pending, parseNameStatus("M\tskills/golang/../golang-echo/SKILL.md\n"), options),
    /path traversal/i,
  );
  assert.throws(
    () => guardChanges(lock, "golang", pending, parseNameStatus("M\tREADME.md\n"), options),
    /outside owned skills/i,
  );
});

test("guardChanges rejects a symlink that escapes the repository", (t: TestContext) => {
  const root = setupRepo(t);
  const base = makeLock();
  base.scopes.golang!.sources["go-1.27"]!.skills = ["golang"];
  const pending = makePending("golang", [goUpdate({ skills: ["golang"] })]);
  const next = applyPins(base, "golang", pending, LATER, { lockPath: LOCK_PATH });
  const outside = mkdtempSync(join(tmpdir(), "skill-upgrades-outside-"));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  write(outside, "SKILL.md", "Go 1.27.6 and Viper v1.21.0.\n");
  rmSync(join(root, "skills/golang/SKILL.md"));
  symlinkSync(join(outside, "SKILL.md"), join(root, "skills/golang/SKILL.md"));

  assert.throws(
    () =>
      guardChanges(next, "golang", pending, parseNameStatus(`M\tskills/golang/SKILL.md\nM\t${LOCK_PATH}\n`), {
        root,
        lockPath: LOCK_PATH,
        baseLock: base,
      }),
    /symlink/i,
  );
});

test("guardChanges requires every affected skill target and every scope source pin", (t: TestContext) => {
  const root = setupRepo(t);
  const base = makeLock();
  const pending = makePending("golang", [goUpdate()]);
  const next = applyPins(base, "golang", pending, LATER, { lockPath: LOCK_PATH });
  write(root, "skills/golang/SKILL.md", "Go 1.27.6 and Viper v1.21.0.\n");
  write(root, "skills/golang-migration/SKILL.md", "Destination go1.27.5.\n");
  const options = { root, lockPath: LOCK_PATH, baseLock: base };
  const changes = parseNameStatus(`M\tskills/golang/SKILL.md\nM\tskills/golang-migration/SKILL.md\nM\t${LOCK_PATH}\n`);
  assert.throws(
    () => guardChanges(next, "golang", pending, changes, options),
    /target version 1\.27\.6.*golang-migration/i,
  );

  const viperPending = makePending("golang", [viperUpdate()]);
  const viperNext = applyPins(base, "golang", viperPending, LATER, { lockPath: LOCK_PATH });
  write(root, "skills/golang/SKILL.md", "Viper v1.21.1.\n");
  write(root, "skills/golang-migration/SKILL.md", "Destination go1.27.5.\n");
  assert.throws(
    () =>
      guardChanges(
        viperNext,
        "golang",
        viperPending,
        parseNameStatus(`M\tskills/golang/SKILL.md\nM\t${LOCK_PATH}\n`),
        options,
      ),
    /golang\.go-1\.27.*golang.*1\.27\.5/i,
  );
});

test("guardChanges rejects pending scope, lockPath, lockVersion, and allowedPaths mismatches", (t: TestContext) => {
  const root = setupRepo(t);
  const base = makeLock();
  const pending = makePending("golang", [viperUpdate()]);
  const next = applyPins(base, "golang", pending, LATER, { lockPath: LOCK_PATH });
  const options = { root, lockPath: LOCK_PATH, baseLock: base };
  const widened = makePending("golang", [viperUpdate({ allowedPaths: ["skills/golang", "skills/golang-migration"] })]);
  assert.throws(() => guardChanges(next, "golang", widened, parseNameStatus(""), options), /allowedPaths must match/i);
  assert.throws(
    () => guardChanges(next, "golang", { ...pending, scope: "packages" }, parseNameStatus(""), options),
    /pending scope/i,
  );
  assert.throws(
    () => guardChanges(next, "golang", { ...pending, lockPath: "other-lock.json" }, parseNameStatus(""), options),
    /pending lockPath/i,
  );
  assert.throws(
    () => guardChanges(next, "golang", { ...pending, lockVersion: "1.0" }, parseNameStatus(""), options),
    /lockVersion/i,
  );
});

test("guardPatch accepts only modified pending-owned skill paths", (t: TestContext) => {
  const root = setupRepo(t);
  const base = makeLock();
  const pending = makePending("golang", [goUpdate()]);
  const options = { root, lockPath: LOCK_PATH };
  assert.doesNotThrow(() =>
    guardPatch(
      base,
      "golang",
      pending,
      parseNameStatus("M\tskills/golang/SKILL.md\nM\tskills/golang-migration/SKILL.md\n"),
      options,
    ),
  );
});

test("guardPatch rejects lock, tooling, non-owned, added, deleted, traversal, and symlink paths", (t: TestContext) => {
  const root = setupRepo(t);
  const base = makeLock();
  const pending = makePending("golang", [viperUpdate()]);
  const options = { root, lockPath: LOCK_PATH };
  for (const statusPath of [
    `M\t${LOCK_PATH}`,
    "M\ttools/skill-upgrades/cli.ts",
    "M\tpackage.json",
    "M\t.prettierrc.json",
    `M\t${SCHEMA_PATH}`,
    "M\tREADME.md",
    "M\tskills/golang-migration/SKILL.md",
    "M\tskills/golang-echo/SKILL.md",
    "A\tskills/golang/new.md",
    "D\tskills/golang/SKILL.md",
  ]) {
    assert.throws(
      () => guardPatch(base, "golang", pending, parseNameStatus(`${statusPath}\n`), options),
      /outside owned skills|only modifications/i,
    );
  }
  assert.throws(
    () =>
      guardPatch(base, "golang", pending, parseNameStatus("M\tskills/golang/../golang-migration/SKILL.md\n"), options),
    /path traversal/i,
  );
  const outside = mkdtempSync(join(tmpdir(), "skill-upgrades-outside-"));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  write(outside, "SKILL.md", "Viper v1.21.1.\n");
  rmSync(join(root, "skills/golang/SKILL.md"));
  symlinkSync(join(outside, "SKILL.md"), join(root, "skills/golang/SKILL.md"));
  assert.throws(
    () => guardPatch(base, "golang", pending, parseNameStatus("M\tskills/golang/SKILL.md\n"), options),
    /symlink/i,
  );
});

test("guardPatch rejects pending scope, lockPath, lockVersion, notify, prerelease, from, and skills mismatches", (t: TestContext) => {
  const root = setupRepo(t);
  const base = makeLock();
  const options = { root, lockPath: LOCK_PATH };
  const notifyLock = structuredClone(base);
  notifyLock.scopes.golang!.sources.viper!.mode = "notify";
  assert.throws(
    () => guardPatch(notifyLock, "golang", makePending("golang", [viperUpdate()]), [], options),
    /notify-only/i,
  );
  assert.throws(
    () => guardPatch(base, "golang", makePending("packages", [cobraUpdate()]), [], options),
    /pending scope/i,
  );
  assert.throws(
    () =>
      guardPatch(base, "golang", makePending("golang", [viperUpdate()], { lockPath: "other-lock.json" }), [], options),
    /pending lockPath/i,
  );
  assert.throws(
    () =>
      guardPatch(base, "golang", makePending("golang", [viperUpdate()], { lockVersion: 1 }), [], {
        root,
        lockPath: LOCK_PATH,
      }),
    /lockVersion/i,
  );
  assert.throws(
    () => guardPatch(base, "golang", makePending("golang", [viperUpdate({ from: "v1.20.0" })]), [], options),
    /does not match pinned/i,
  );
  assert.throws(
    () => guardPatch(base, "golang", makePending("golang", [viperUpdate({ to: "v1.21.2-rc1" })]), [], options),
    /stable.*module version/i,
  );
  assert.throws(
    () =>
      guardPatch(
        base,
        "golang",
        makePending("golang", [viperUpdate({ skills: ["golang", "golang-migration"] })]),
        [],
        options,
      ),
    /skills must match source skills/i,
  );
  assert.throws(
    () => guardPatch(base, "golang", makePending("golang", [viperUpdate()]), [], { root }),
    /requires a lock path/i,
  );
  assert.throws(() => guardPatch(base, "missing", makePending("missing", []), [], options), /unknown scope/i);
});

test("guardChanges and guardPatch reject malformed change entries as SkillUpgradeError", (t: TestContext) => {
  const root = setupRepo(t);
  const base = makeLock();
  const pending = makePending("golang", [viperUpdate()]);
  const next = applyPins(base, "golang", pending, LATER, { lockPath: LOCK_PATH });
  for (const malformed of [[null], [42], [{}]]) {
    assert.throws(
      () => guardChanges(next, "golang", pending, malformed, { root, lockPath: LOCK_PATH, baseLock: base }),
      (error: unknown) => {
        assert.ok(error instanceof SkillUpgradeError);
        return true;
      },
    );
    assert.throws(
      () => guardPatch(base, "golang", pending, malformed, { root, lockPath: LOCK_PATH }),
      (error: unknown) => {
        assert.ok(error instanceof SkillUpgradeError);
        return true;
      },
    );
  }
});
