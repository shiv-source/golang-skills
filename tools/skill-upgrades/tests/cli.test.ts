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
  COBRA_INFO,
  COBRA_LIST,
  COBRA_RELEASES,
  ECHO_RELEASES,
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
  response,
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

test("notify-releases validates environment, writes report output, and respects dry-run", async (t: TestContext) => {
  const root = setupRepo(t);
  const originalToken = process.env.GITHUB_TOKEN;
  const originalRepository = process.env.GITHUB_REPOSITORY;
  t.after(() => {
    if (originalToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = originalToken;
    if (originalRepository === undefined) delete process.env.GITHUB_REPOSITORY;
    else process.env.GITHUB_REPOSITORY = originalRepository;
  });
  delete process.env.GITHUB_TOKEN;
  delete process.env.GITHUB_REPOSITORY;

  const missing = silentIo();
  assert.equal(await main(["notify-releases", "--lock", LOCK_PATH, "--root", root], missing.io), 1);
  assert.match(missing.errors[0]!, /GITHUB_TOKEN/);

  process.env.GITHUB_TOKEN = "token";
  process.env.GITHUB_REPOSITORY = "owner/repo";
  const issueListUrl =
    "https://api.github.com/repos/owner/repo/issues?state=all&labels=deps&per_page=100&page=1";
  const issueCreateUrl = "https://api.github.com/repos/owner/repo/issues";
  const baseRoutes: Record<string, any> = {
    [GO_URL]: goPayload(["1.27.5"]),
    [VIPER_LIST]: "v1.21.0\n",
    [VIPER_RELEASES]: [],
    [COBRA_LIST]: "v1.10.2\nv1.10.3\n",
    [COBRA_INFO]: { Version: "v1.10.3", Time: "2026-12-20T00:00:00Z" },
    [COBRA_RELEASES]: [],
    "https://proxy.golang.org/github.com/labstack/echo/v5/@v/list": "v5.5.0\n",
    [ECHO_RELEASES]: [],
    [issueListUrl]: [],
    [issueCreateUrl]: { number: 17 },
  };

  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const fetcher = fixtureFetch(baseRoutes);
  globalThis.fetch = fetcher as unknown as typeof fetch;
  const outPath = join(root, "notify.json");
  const applied = silentIo();
  assert.equal(
    await main(["notify-releases", "--lock", LOCK_PATH, "--out", outPath, "--root", root], applied.io),
    0,
  );
  const report = JSON.parse(readFileSync(outPath, "utf8"));
  assert.equal(report.applied, true);
  assert.deepEqual(report.actions.map((action: any) => action.action), ["create"]);
  assert.deepEqual(
    report.findings.map((finding: any) => finding.key),
    ["module:github.com/spf13/cobra:v1.10"],
  );
  assert.ok(fetcher.calls.includes(issueCreateUrl));
  assert.match(applied.logs.join("\n"), /Applied 1 issue action\(s\)/);

  const dryFetcher = fixtureFetch(baseRoutes);
  globalThis.fetch = dryFetcher as unknown as typeof fetch;
  const dryOut = join(root, "notify-dry.json");
  const dryRun = silentIo();
  assert.equal(
    await main(
      ["notify-releases", "--lock", LOCK_PATH, "--dry-run", "--out", dryOut, "--root", root],
      dryRun.io,
    ),
    0,
  );
  const dryReport = JSON.parse(readFileSync(dryOut, "utf8"));
  assert.equal(dryReport.applied, false);
  assert.deepEqual(dryReport.actions.map((action: any) => action.action), ["create"]);
  assert.ok(dryFetcher.calls.includes(issueListUrl));
  assert.ok(!dryFetcher.calls.includes(issueCreateUrl));

  const failingFetcher = fixtureFetch({
    ...baseRoutes,
    [issueListUrl]: () => response("forbidden token", 403),
  });
  globalThis.fetch = failingFetcher as unknown as typeof fetch;
  const failed = silentIo();
  assert.equal(
    await main(["notify-releases", "--lock", LOCK_PATH, "--dry-run", "--root", root], failed.io),
    1,
  );
  assert.match(failed.errors[0]!, /403/);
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
