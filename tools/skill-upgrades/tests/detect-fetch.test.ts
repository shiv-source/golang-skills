// Tests for skill-upgrades: detect fetch.

import assert from "node:assert/strict";
import test from "node:test";
import { SkillUpgradeError } from "../errors.ts";
import { detect } from "../detect.ts";

import { VIPER_INFO, VIPER_LIST, VIPER_RELEASES, fixtureFetch, golangOnlyLock, response } from "./helpers.ts";

test("detect fails on registry fetch errors instead of treating the source as current", async () => {
  const lock = golangOnlyLock([
    {
      id: "viper",
      name: "Viper",
      kind: "module",
      module: "github.com/spf13/viper",
      repo: "spf13/viper",
      series: "v1.21",
      pinned: "v1.21.0",
      sourceUrl: "https://github.com/spf13/viper",
      skills: ["golang"],
    },
  ]);
  const fetchImpl = fixtureFetch({
    [VIPER_LIST]: () => response("boom", 503),
    [VIPER_RELEASES]: [],
  });

  await assert.rejects(
    () => detect(lock, "golang", { fetchImpl, retries: 1, retryDelayMs: 0, warn: () => {} }),
    (error) => {
      assert.ok(error instanceof SkillUpgradeError);
      assert.match(error.message, /viper/);
      return true;
    },
  );
});

test("detect retries transient fetch failures before succeeding", async () => {
  const lock = golangOnlyLock([
    {
      id: "viper",
      name: "Viper",
      kind: "module",
      module: "github.com/spf13/viper",
      repo: "spf13/viper",
      series: "v1.21",
      pinned: "v1.21.0",
      sourceUrl: "https://github.com/spf13/viper",
      skills: ["golang"],
    },
  ]);
  let proxyCalls = 0;
  const fetchImpl = fixtureFetch({
    [VIPER_LIST]: () => {
      proxyCalls += 1;
      return proxyCalls < 3 ? response("boom", 503) : response("v1.21.0\n");
    },
    [VIPER_RELEASES]: [],
  });

  const pending = await detect(lock, "golang", { fetchImpl, retries: 2, retryDelayMs: 0 });
  assert.deepEqual(pending.updates, []);
  assert.equal(proxyCalls, 3);
});

test("detect fails when a fetch times out", async () => {
  const lock = golangOnlyLock([
    {
      id: "viper",
      name: "Viper",
      kind: "module",
      module: "github.com/spf13/viper",
      repo: "spf13/viper",
      series: "v1.21",
      pinned: "v1.21.0",
      sourceUrl: "https://github.com/spf13/viper",
      skills: ["golang"],
    },
  ]);
  const fetchImpl = (_url: string, init: { signal: AbortSignal }): Promise<Response> =>
    new Promise<Response>((_resolveFetch, rejectFetch) => {
      init.signal.addEventListener("abort", () => rejectFetch(init.signal.reason), { once: true });
    });

  await assert.rejects(
    () => detect(lock, "golang", { fetchImpl, retries: 0, timeoutMs: 10, retryDelayMs: 0 }),
    (error) => {
      assert.ok(error instanceof SkillUpgradeError);
      assert.match(error.message, /request failed/i);
      return true;
    },
  );
});

test("detect fetches sources concurrently", async () => {
  const lock = golangOnlyLock([
    {
      id: "viper",
      name: "Viper",
      kind: "module",
      module: "github.com/spf13/viper",
      repo: "spf13/viper",
      series: "v1.21",
      pinned: "v1.21.0",
      sourceUrl: "https://github.com/spf13/viper",
      skills: ["golang"],
    },
    {
      id: "cobra",
      name: "Cobra",
      kind: "module",
      module: "github.com/spf13/cobra",
      repo: "spf13/cobra",
      series: "v1.10",
      pinned: "v1.10.2",
      sourceUrl: "https://github.com/spf13/cobra",
      skills: ["golang"],
    },
  ]);
  let active = 0;
  let maxActive = 0;
  const fetchImpl = async (url: string): Promise<Response> => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 10));
    active -= 1;
    if (String(url).endsWith("/@v/list")) {
      if (String(url).includes("cobra")) {
        return response("v1.10.2\n");
      }
      return response("v1.21.0\n");
    }
    return response("[]");
  };

  const pending = await detect(lock, "golang", { fetchImpl, retries: 0 });
  assert.deepEqual(pending.updates, []);
  assert.ok(maxActive >= 2, `expected concurrent fetches, saw ${maxActive}`);
});

test("detect treats GitHub release 404 and empty responses as no tags", async () => {
  const lock = golangOnlyLock([
    {
      id: "viper",
      name: "Viper",
      kind: "module",
      module: "github.com/spf13/viper",
      repo: "spf13/viper",
      series: "v1.21",
      pinned: "v1.21.0",
      sourceUrl: "https://github.com/spf13/viper",
      skills: ["golang"],
    },
  ]);
  const fetchImpl = fixtureFetch({
    [VIPER_LIST]: "v1.21.0\nv1.21.1\n",
    [VIPER_INFO]: { Version: "v1.21.1", Time: "2026-12-20T00:00:00Z" },
    [VIPER_RELEASES]: () => response("not found", 404),
  });

  const pending = await detect(lock, "golang", { fetchImpl, retries: 2, retryDelayMs: 0 });
  assert.equal(pending.updates.length, 1);
  assert.equal(pending.notices.length, 0);
  assert.equal(fetchImpl.calls.filter((url) => url === VIPER_RELEASES).length, 1);

  const emptyFetch = fixtureFetch({
    [VIPER_LIST]: "v1.21.0\nv1.21.1\n",
    [VIPER_INFO]: { Version: "v1.21.1", Time: "2026-12-20T00:00:00Z" },
    [VIPER_RELEASES]: [],
  });
  const emptyPending = await detect(lock, "golang", { fetchImpl: emptyFetch, retries: 0 });
  assert.equal(emptyPending.updates.length, 1);
  assert.equal(emptyPending.notices.length, 0);
});

test("detect fails when GitHub release lookup fails with a non-404 error", async () => {
  const lock = golangOnlyLock([
    {
      id: "viper",
      name: "Viper",
      kind: "module",
      module: "github.com/spf13/viper",
      repo: "spf13/viper",
      series: "v1.21",
      pinned: "v1.21.0",
      sourceUrl: "https://github.com/spf13/viper",
      skills: ["golang"],
    },
  ]);
  const fetchImpl = fixtureFetch({
    [VIPER_LIST]: "v1.21.0\n",
    [VIPER_RELEASES]: () => response("rate limited", 403),
  });

  await assert.rejects(
    () => detect(lock, "golang", { fetchImpl, retries: 0, retryDelayMs: 0 }),
    (error) => {
      assert.ok(error instanceof SkillUpgradeError);
      assert.match(error.message, /viper.*releases|releases.*viper/i);
      assert.match(error.message, /403/);
      return true;
    },
  );
});
