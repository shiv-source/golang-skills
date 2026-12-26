// Tests for skill-upgrades: detect.

import assert from "node:assert/strict";
import test from "node:test";
import { detect } from "../detect.ts";

import {
  COBRA_INFO,
  COBRA_LIST,
  COBRA_RELEASES,
  ECHO_RELEASES,
  GO_URL,
  LOCK_PATH,
  TS,
  VIPER_INFO,
  VIPER_LIST,
  VIPER_RELEASES,
  fixtureFetch,
  goPayload,
  golangOnlyLock,
  makeLock,
  packagesOnlyLock,
  response,
} from "./helpers.ts";

test("detect detects only the selected scope and returns pending metadata", async () => {
  const lock = makeLock();
  const before = structuredClone(lock);
  const fetchImpl = fixtureFetch({
    [GO_URL]: goPayload(["1.27.5", "1.27.6"]),
    [VIPER_LIST]: "v1.21.0\n",
    [VIPER_RELEASES]: [],
  });

  const pending = await detect(lock, "golang", {
    lockPath: LOCK_PATH,
    checkedAt: TS,
    fetchImpl,
    retries: 0,
  });
  assert.equal(pending.scope, "golang");
  assert.equal(pending.lockPath, LOCK_PATH);
  assert.equal(pending.lockVersion, "1.0.0");
  assert.equal(pending.checkedAt, TS);
  assert.deepEqual(pending.counts, { updates: 1, notices: 0 });
  assert.deepEqual(
    pending.updates.map((update) => [update.id, update.from, update.to]),
    [["go-1.27", "1.27.5", "1.27.6"]],
  );
  assert.deepEqual(pending.updates[0]!.allowedPaths, ["skills/golang", "skills/golang-migration"]);
  assert.deepEqual(lock, before);
});

test("detect packages scope ignores golang sources", async () => {
  const lock = makeLock();
  lock.scopes.packages!.sources = { cobra: lock.scopes.packages!.sources.cobra! };
  const fetchImpl = fixtureFetch({
    [COBRA_LIST]: "v1.10.2\nv1.10.3\n",
    [COBRA_INFO]: { Version: "v1.10.3", Time: "2026-12-20T00:00:00Z" },
    [COBRA_RELEASES]: [],
  });

  const pending = await detect(lock, "packages", {
    lockPath: LOCK_PATH,
    checkedAt: TS,
    fetchImpl,
    retries: 0,
  });
  assert.equal(pending.scope, "packages");
  assert.deepEqual(
    pending.updates.map((update) => [update.id, update.to]),
    [["cobra", "v1.10.3"]],
  );
});

test("detect reports an in-series patch update with URLs and affected paths", async () => {
  const lock = makeLock();
  const fetchImpl = fixtureFetch({
    [GO_URL]: goPayload(["1.27.5", "1.27.6", "1.27.7-rc1", "1.27.4"]),
    [VIPER_LIST]: "v1.21.0\nv1.20.1\nv1.21.2-rc1\n",
    [VIPER_RELEASES]: [],
  });

  const pending = await detect(lock, "golang", {
    lockPath: LOCK_PATH,
    checkedAt: TS,
    fetchImpl,
    retries: 0,
  });
  assert.deepEqual(
    pending.updates.map((update) => [update.id, update.from, update.to]),
    [["go-1.27", "1.27.5", "1.27.6"]],
  );
  assert.equal(pending.updates[0]!.releaseUrl, "https://go.dev/doc/devel/release#go1.27.6");
  assert.deepEqual(pending.updates[0]!.skills, ["golang", "golang-migration"]);
  assert.deepEqual(pending.updates[0]!.allowedPaths, ["skills/golang", "skills/golang-migration"]);
  assert.deepEqual(pending.notices, []);
});

test("detect treats a version covered by another Go source as supported, not a new line", async () => {
  const lock = golangOnlyLock([
    {
      id: "go-1.26",
      name: "Go",
      kind: "go",
      series: "1.26",
      pinned: "1.26.12",
      sourceUrl: "https://go.dev/doc/devel/release",
      skills: ["golang-migration"],
    },
    {
      id: "go-1.27",
      name: "Go",
      kind: "go",
      series: "1.27",
      pinned: "1.27.5",
      sourceUrl: "https://go.dev/doc/devel/release",
      skills: ["golang", "golang-migration"],
    },
  ]);
  const fetchImpl = fixtureFetch({ [GO_URL]: goPayload(["1.26.12", "1.27.5"]) });

  const pending = await detect(lock, "golang", { fetchImpl, retries: 0 });
  assert.deepEqual(pending.updates, []);
  assert.deepEqual(pending.notices, []);
});

test("detect emits one new-line notice when multiple Go sources are configured", async () => {
  const lock = golangOnlyLock([
    {
      id: "go-1.26",
      name: "Go",
      kind: "go",
      series: "1.26",
      pinned: "1.26.12",
      sourceUrl: "https://go.dev/doc/devel/release",
      skills: ["golang-migration"],
    },
    {
      id: "go-1.27",
      name: "Go",
      kind: "go",
      series: "1.27",
      pinned: "1.27.5",
      sourceUrl: "https://go.dev/doc/devel/release",
      skills: ["golang", "golang-migration"],
    },
  ]);
  const fetchImpl = fixtureFetch({ [GO_URL]: goPayload(["1.26.12", "1.27.5", "1.28.0"]) });

  const pending = await detect(lock, "golang", {
    lockPath: LOCK_PATH,
    fetchImpl,
    retries: 0,
  });
  assert.deepEqual(pending.updates, []);
  assert.equal(pending.notices.length, 1);
  assert.equal(pending.notices[0]!.id, "go-1.27");
  assert.equal(pending.notices[0]!.version, "1.28.0");
  assert.match(pending.notices[0]!.body, /scopes\.golang\.sources\.go-1\.27/);
  assert.match(pending.notices[0]!.body, /golang-lock\.json/);
});

test("detect emits grouped Go in-series updates and honors each source's ignore", async () => {
  const lock = golangOnlyLock([
    {
      id: "go-1.26",
      name: "Go",
      kind: "go",
      series: "1.26",
      pinned: "1.26.12",
      sourceUrl: "https://go.dev/doc/devel/release",
      skills: ["golang-migration"],
      ignore: ["1.26.13"],
    },
    {
      id: "go-1.27",
      name: "Go",
      kind: "go",
      series: "1.27",
      pinned: "1.27.5",
      sourceUrl: "https://go.dev/doc/devel/release",
      skills: ["golang", "golang-migration"],
    },
  ]);
  const fetchImpl = fixtureFetch({ [GO_URL]: goPayload(["1.26.12", "1.26.13", "1.27.5", "1.27.6"]) });

  const pending = await detect(lock, "golang", { fetchImpl, retries: 0 });
  assert.deepEqual(
    pending.updates.map((update) => [update.id, update.from, update.to]),
    [["go-1.27", "1.27.5", "1.27.6"]],
  );
});

test("detect unions grouped Go candidates for new-line ignores", async () => {
  const lock = golangOnlyLock([
    {
      id: "go-1.26",
      name: "Go",
      kind: "go",
      series: "1.26",
      pinned: "1.26.12",
      sourceUrl: "https://go.dev/doc/devel/release",
      skills: ["golang-migration"],
      ignore: ["1.28.0"],
    },
    {
      id: "go-1.27",
      name: "Go",
      kind: "go",
      series: "1.27",
      pinned: "1.27.5",
      sourceUrl: "https://go.dev/doc/devel/release",
      skills: ["golang", "golang-migration"],
    },
  ]);
  const fetchImpl = fixtureFetch({ [GO_URL]: goPayload(["1.26.12", "1.27.5", "1.28.0"]) });

  const pending = await detect(lock, "golang", { fetchImpl, retries: 0 });
  assert.equal(pending.notices.length, 1);
  assert.equal(pending.notices[0]!.kind, "new-line");
  assert.equal(pending.notices[0]!.version, "1.28.0");
});

test("detect returns no updates when every source is current", async () => {
  const lock = makeLock();
  const fetchImpl = fixtureFetch({
    [GO_URL]: goPayload(["1.27.5", "1.27.4"]),
    [VIPER_LIST]: "v1.21.0\nv1.20.1\n",
    [VIPER_RELEASES]: [],
  });

  const pending = await detect(lock, "golang", { fetchImpl, retries: 0 });
  assert.deepEqual(pending.updates, []);
  assert.deepEqual(pending.notices, []);
});

test("detect ignores configured versions and pre-releases", async () => {
  const lock = makeLock();
  lock.scopes.golang!.sources["go-1.27"]!.ignore = ["1.27.6"];
  const fetchImpl = fixtureFetch({
    [GO_URL]: goPayload(["1.27.5", "1.27.6", "1.27.7-rc1"]),
    [VIPER_LIST]: "v1.21.0\n",
    [VIPER_RELEASES]: [],
  });

  const pending = await detect(lock, "golang", { fetchImpl, retries: 0 });
  assert.deepEqual(pending.updates, []);
});

test("detect reports newer in-series versions for notify-only sources without updates", async () => {
  const lock = packagesOnlyLock([
    {
      id: "echo-v4.16",
      name: "Echo v4.16",
      kind: "module",
      module: "github.com/labstack/echo/v4",
      series: "v4.16",
      pinned: "v4.16.6",
      mode: "notify",
      sourceUrl: "https://github.com/labstack/echo",
      skills: ["golang-echo-migration"],
    },
  ]);
  const fetchImpl = fixtureFetch({
    "https://proxy.golang.org/github.com/labstack/echo/v4/@v/list": "v4.16.6\nv4.16.7\n",
  });

  const pending = await detect(lock, "packages", { fetchImpl, retries: 0 });
  assert.deepEqual(pending.updates, []);
  assert.equal(pending.notices.length, 1);
  assert.equal(pending.notices[0]!.kind, "notify");
  assert.equal(pending.notices[0]!.version, "v4.16.7");
});

test("detect builds module update URLs and release date", async () => {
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
    [VIPER_LIST]: "v1.21.0\nv1.20.0\nv1.21.1\n",
    [VIPER_INFO]: { Version: "v1.21.1", Time: "2026-12-20T00:00:00Z" },
    [VIPER_RELEASES]: [],
  });

  const pending = await detect(lock, "golang", { fetchImpl, retries: 0 });
  assert.equal(pending.updates.length, 1);
  const [update] = pending.updates;
  assert.ok(update);
  assert.equal(update.from, "v1.21.0");
  assert.equal(update.to, "v1.21.1");
  assert.equal(update.releaseDate, "2026-12-20T00:00:00Z");
  assert.equal(update.releaseUrl, "https://github.com/spf13/viper/releases/tag/v1.21.1");
  assert.equal(update.compareUrl, "https://github.com/spf13/viper/compare/v1.21.0...v1.21.1");
  assert.equal(update.packageUrl, "https://pkg.go.dev/github.com/spf13/viper@v1.21.1");
  assert.deepEqual(update.allowedPaths, ["skills/golang"]);
});

test("detect tolerates a missing module metadata endpoint for release dates", async () => {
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
    [VIPER_INFO]: () => response("not found", 404),
    [VIPER_RELEASES]: [],
  });
  const warnings = [];

  const pending = await detect(lock, "golang", { fetchImpl, retries: 0, warn: (message) => warnings.push(message) });
  assert.equal(pending.updates.length, 1);
  assert.equal(pending.updates[0]!.releaseDate, null);
  assert.equal(warnings.length, 1);
});

test("detect includes sourceUrl in update context and notice bodies", async () => {
  const lock = golangOnlyLock([
    {
      id: "go-1.27",
      name: "Go",
      kind: "go",
      series: "1.27",
      pinned: "1.27.5",
      sourceUrl: "https://go.dev/doc/devel/release",
      skills: ["golang", "golang-migration"],
    },
  ]);
  const fetchImpl = fixtureFetch({ [GO_URL]: goPayload(["1.27.5", "1.27.6", "1.28.0"]) });

  const pending = await detect(lock, "golang", { lockPath: LOCK_PATH, fetchImpl, retries: 0 });
  assert.equal(pending.updates[0]!.sourceUrl, "https://go.dev/doc/devel/release");
  assert.equal(pending.notices[0]!.sourceUrl, "https://go.dev/doc/devel/release");
  assert.match(pending.notices[0]!.body, /Source: https:\/\/go\.dev\/doc\/devel\/release/);
});

test("detect picks the highest in-series version with numeric ordering", async () => {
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
    [VIPER_LIST]: "v1.9.9\nv1.21.0\nv1.21.10\nv1.21.2\n",
    "https://proxy.golang.org/github.com/spf13/viper/@v/v1.21.10.info": {
      Version: "v1.21.10",
      Time: "2026-12-21T00:00:00Z",
    },
    [VIPER_RELEASES]: [],
  });

  const pending = await detect(lock, "golang", { fetchImpl, retries: 0 });
  assert.equal(pending.updates[0]!.to, "v1.21.10");
});

test("detect filters draft and prerelease GitHub releases", async () => {
  const lock = packagesOnlyLock([
    {
      id: "echo-v5.5",
      name: "Echo v5.5",
      kind: "module",
      module: "github.com/labstack/echo/v5",
      repo: "labstack/echo",
      series: "v5.5",
      pinned: "v5.5.0",
      sourceUrl: "https://github.com/labstack/echo",
      skills: ["golang-echo"],
    },
  ]);
  const fetchImpl = fixtureFetch({
    "https://proxy.golang.org/github.com/labstack/echo/v5/@v/list": "v5.5.0\n",
    [ECHO_RELEASES]: [
      { tag_name: "v6.0.0", draft: true },
      { tag_name: "v6.1.0", prerelease: true },
      { tag_name: "v5.5.0" },
    ],
  });

  const pending = await detect(lock, "packages", { fetchImpl, retries: 0 });
  assert.deepEqual(pending.notices, []);
  assert.deepEqual(pending.updates, []);
});

test("detect uses repository releases to notice a new major module line", async () => {
  const lock = packagesOnlyLock([
    {
      id: "echo-v5.5",
      name: "Echo v5.5",
      kind: "module",
      module: "github.com/labstack/echo/v5",
      repo: "labstack/echo",
      series: "v5.5",
      pinned: "v5.5.0",
      sourceUrl: "https://github.com/labstack/echo",
      skills: ["golang-echo"],
    },
  ]);
  const fetchImpl = fixtureFetch({
    "https://proxy.golang.org/github.com/labstack/echo/v5/@v/list": "v5.5.0\n",
    [ECHO_RELEASES]: [{ tag_name: "v6.0.0" }, { tag_name: "v5.5.0" }],
  });

  const pending = await detect(lock, "packages", { fetchImpl, retries: 0, warn: () => {} });
  assert.deepEqual(pending.updates, []);
  assert.equal(pending.notices.length, 1);
  assert.equal(pending.notices[0]!.kind, "new-line");
  assert.equal(pending.notices[0]!.version, "v6.0.0");
});
