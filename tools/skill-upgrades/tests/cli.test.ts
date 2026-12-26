// Tests for skill-upgrades: cli.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { main } from "../cli.ts";
import { loadLock, serializeLock } from "../lock.ts";
import { applyPins } from "../pending.ts";

import {
  GO_URL,
  LATER,
  LOCK_PATH,
  VIPER_LIST,
  VIPER_RELEASES,
  fixtureFetch,
  goPayload,
  goUpdate,
  makeLock,
  makePending,
  setupRepo,
  silentIo,
  write,
  type TestLock,
} from "./helpers.ts";

test("main returns exit code 2 for malformed commands and 1 for validation errors", async (t: TestContext) => {
  const root = setupRepo(t);
  for (const argv of [
    [],
    ["bogus"],
    ["validate"],
    ["validate", "--config", "x"],
    ["detect", "--lock", LOCK_PATH],
    ["guard-patch"],
    ["guard", "--lock", "x"],
  ]) {
    const { io } = silentIo();
    assert.equal(await main(argv, io), 2);
  }
  const invalid = silentIo();
  assert.equal(await main(["validate", "--lock", "missing.json", "--root", root], invalid.io), 1);
  assert.match(invalid.errors[0]!, /unable to read/);
});

test("main validates the lock, detects, apply-pins writes, and no-op leaves lock bytes unchanged", async (t: TestContext) => {
  const root = setupRepo(t);
  const lockFile = join(root, LOCK_PATH);
  const lockBefore = readFileSync(lockFile, "utf8");
  const io = silentIo();
  assert.equal(await main(["validate", "--lock", LOCK_PATH, "--root", root], io.io), 0);
  assert.match(io.logs[0]!, /Lock is valid \(2 scopes, 5 sources\)/);

  const originalFetch = globalThis.fetch;
  const originalOutput = process.env.GITHUB_OUTPUT;
  const outputPath = join(root, "github-output.txt");
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalOutput === undefined) {
      delete process.env.GITHUB_OUTPUT;
    } else {
      process.env.GITHUB_OUTPUT = originalOutput;
    }
  });
  globalThis.fetch = fixtureFetch({
    [GO_URL]: goPayload(["1.27.5", "1.27.6"]),
    [VIPER_LIST]: "v1.21.0\n",
    [VIPER_RELEASES]: [],
  }) as unknown as typeof fetch;
  process.env.GITHUB_OUTPUT = outputPath;
  const outPath = join(root, "pending-out.json");
  assert.equal(
    await main(["detect", "--lock", LOCK_PATH, "--scope", "golang", "--out", outPath, "--root", root], io.io),
    0,
  );
  const pending = JSON.parse(readFileSync(outPath, "utf8"));
  assert.equal(pending.scope, "golang");
  assert.equal(pending.lockPath, LOCK_PATH);
  assert.equal(pending.lockVersion, "1.0.0");
  assert.ok(pending.checkedAt);
  assert.equal(pending.updates[0]!.to, "1.27.6");
  const output = readFileSync(outputPath, "utf8");
  assert.match(output, /^scope=golang$/m);
  assert.match(output, /^lock_path=golang-lock\.json$/m);
  assert.match(output, /^lock_version=1\.0\.0$/m);
  assert.match(output, /^has_updates=true$/m);
  assert.match(output, /^has_notices=false$/m);
  assert.match(output, /^updates_count=1$/m);
  assert.match(output, /^notices_count=0$/m);
  assert.equal(readFileSync(lockFile, "utf8"), lockBefore);

  const pendingPath = join(root, "pending.json");
  write(root, "pending.json", `${JSON.stringify(makePending("golang", [goUpdate()]), null, 2)}\n`);
  assert.equal(
    await main(
      ["apply-pins", "--lock", LOCK_PATH, "--scope", "golang", "--pending", pendingPath, "--root", root],
      io.io,
    ),
    0,
  );
  const updated = JSON.parse(readFileSync(lockFile, "utf8"));
  assert.equal(updated.scopes.golang!.sources["go-1.27"]!.pinned, "1.27.6");
  assert.deepEqual(updated.scopes.packages!, makeLock().scopes.packages!);

  const noopPath = join(root, "noop.json");
  write(root, "noop.json", `${JSON.stringify(makePending("golang", []), null, 2)}\n`);
  const noopBefore = readFileSync(lockFile, "utf8");
  assert.equal(
    await main(["apply-pins", "--lock", LOCK_PATH, "--scope", "golang", "--pending", noopPath, "--root", root], io.io),
    0,
  );
  assert.equal(readFileSync(lockFile, "utf8"), noopBefore);
});

test("main detects control-character scopes without writing GITHUB_OUTPUT", async (t: TestContext) => {
  const root = setupRepo(t);
  const originalOutput = process.env.GITHUB_OUTPUT;
  const outputPath = join(root, "github-output.txt");
  t.after(() => {
    if (originalOutput === undefined) {
      delete process.env.GITHUB_OUTPUT;
    } else {
      process.env.GITHUB_OUTPUT = originalOutput;
    }
  });
  process.env.GITHUB_OUTPUT = outputPath;
  const io = silentIo();
  assert.equal(await main(["detect", "--lock", LOCK_PATH, "--scope", "golang\nbad=1", "--root", root], io.io), 1);
  assert.match(io.errors[0]!, /unknown scope/i);
  assert.throws(() => readFileSync(outputPath, "utf8"), /ENOENT/);
});

test("main guard and guard-patch enforce lock policy and return exit codes", async (t: TestContext) => {
  const root = setupRepo(t);
  const base = makeLock();
  const pending = makePending("golang", [goUpdate()]);
  const next = applyPins(base, "golang", pending, LATER, { lockPath: LOCK_PATH });
  write(root, LOCK_PATH, serializeLock(next));
  write(root, "skills/golang/SKILL.md", "Go 1.27.6 and Viper v1.21.0.\n");
  write(root, "skills/golang-migration/SKILL.md", "Destination go1.27.6.\n");
  const pendingPath = join(root, "pending.json");
  write(root, "pending.json", `${JSON.stringify(pending, null, 2)}\n`);
  const baseLockPath = join(root, "base-lock.json");
  write(root, "base-lock.json", serializeLock(base));
  const changedPath = join(root, "changed.txt");
  write(root, "changed.txt", `M\tskills/golang/SKILL.md\nM\tskills/golang-migration/SKILL.md\nM\t${LOCK_PATH}\n`);
  const io = silentIo();
  assert.equal(
    await main(
      [
        "guard",
        "--lock",
        LOCK_PATH,
        "--scope",
        "golang",
        "--base-lock",
        baseLockPath,
        "--pending",
        pendingPath,
        "--changed",
        changedPath,
        "--root",
        root,
      ],
      io.io,
    ),
    0,
  );
  const patchChangedPath = join(root, "patch-changed.txt");
  write(root, "patch-changed.txt", "M\tskills/golang/SKILL.md\nM\tskills/golang-migration/SKILL.md\n");
  assert.equal(
    await main(
      [
        "guard-patch",
        "--lock",
        baseLockPath,
        "--lock-path",
        LOCK_PATH,
        "--scope",
        "golang",
        "--pending",
        pendingPath,
        "--changed",
        patchChangedPath,
        "--root",
        root,
      ],
      io.io,
    ),
    0,
  );
  write(root, "patch-changed.txt", `M\t${LOCK_PATH}\n`);
  const bad = silentIo();
  assert.equal(
    await main(
      [
        "guard-patch",
        "--lock",
        baseLockPath,
        "--lock-path",
        LOCK_PATH,
        "--scope",
        "golang",
        "--pending",
        pendingPath,
        "--changed",
        patchChangedPath,
        "--root",
        root,
      ],
      bad.io,
    ),
    1,
  );
  assert.match(bad.errors[0]!, /outside owned skills/i);
});

test("main validate fails on an invalid lock and detect fails on unknown scope", async (t: TestContext) => {
  const root = setupRepo(t);
  const lockPath = join(root, LOCK_PATH);
  const lock = loadLock(lockPath) as TestLock;
  lock.scopes.golang.extra = true;
  write(root, LOCK_PATH, `${JSON.stringify(lock, null, 2)}\n`);
  const invalid = silentIo();
  assert.equal(await main(["validate", "--lock", LOCK_PATH, "--root", root], invalid.io), 1);
  assert.match(invalid.errors[0]!, /unknown key/i);

  write(root, LOCK_PATH, serializeLock(makeLock()));
  const unknown = silentIo();
  assert.equal(await main(["detect", "--lock", LOCK_PATH, "--scope", "missing", "--root", root], unknown.io), 1);
  assert.match(unknown.errors[0]!, /unknown scope/i);
});
