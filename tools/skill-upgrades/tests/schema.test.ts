// Tests for skill-upgrades: schema.

import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { SkillUpgradeError } from "../errors.ts";
import { canonicalizeLock, loadLock } from "../lock.ts";
import { validateLock, validateLockSchema } from "../schema.ts";

import { LATER, LOCK_PATH, REPO_ROOT, makeLock, setupRepo, write, type TestLock } from "./helpers.ts";

test("repository lock validates with schema and skill tree", () => {
  const lock = loadLock(join(REPO_ROOT, LOCK_PATH)) as TestLock;
  validateLockSchema(lock);
  assert.equal(lock.$schema, "./schema/golang-lock.schema.json");
  assert.equal("schema" in lock, false);
  assert.equal(lock.version, "1.0.0");
  assert.deepEqual(Object.keys(lock.scopes).sort(), ["golang", "packages"]);
  const sourceCount = Object.values(lock.scopes).reduce((count, scope) => count + Object.keys(scope.sources).length, 0);
  assert.equal(sourceCount, 16);
  assert.deepEqual(Object.keys(lock.scopes.golang!.sources), [
    "fx",
    "go-1.26",
    "go-1.27",
    "golangci-lint",
    "pflag",
    "viper",
  ]);
  assert.deepEqual(Object.keys(lock.scopes.packages!.sources), [
    "cobra",
    "echo-jwt",
    "echo-v4.16",
    "echo-v5.5",
    "go-1.27",
    "go-jose",
    "pflag",
    "pgx",
    "viper",
    "x-crypto",
  ]);
  assert.deepEqual(lock, canonicalizeLock(lock));
  assert.doesNotThrow(() => validateLock(lock, REPO_ROOT));
});

test("validateLock accepts pins present in every listed skill directory", (t: TestContext) => {
  const root = setupRepo(t);
  const lock = loadLock(join(root, LOCK_PATH));
  assert.doesNotThrow(() => validateLock(lock, root));
});

test("validateLock fails when a skill loses a pinned version", (t: TestContext) => {
  const root = setupRepo(t);
  const lock = makeLock();
  write(root, "skills/golang-migration/SKILL.md", "Destination go1.27.4.\n");

  assert.throws(
    () => validateLock(lock, root),
    (error) => {
      assert.ok(error instanceof SkillUpgradeError);
      assert.match(error.message, /golang\.go-1\.27/);
      assert.match(error.message, /golang-migration/);
      assert.match(error.message, /1\.27\.5/);
      return true;
    },
  );
});

test("validateLockSchema accepts unsorted keys/arrays and duplicate ids across scopes", () => {
  const lock = makeLock();
  const accepted: TestLock = {
    version: "1.0.0",
    scopes: {
      packages: lock.scopes.packages!,
      golang: {
        ...lock.scopes.golang!,
        labels: ["golang-migration", "golang"],
        skills: ["golang-migration", "golang"],
        sources: {
          viper: { ...lock.scopes.golang!.sources.viper!, mode: "update", ignore: [] },
          "go-1.27": {
            ...lock.scopes.golang!.sources["go-1.27"]!,
            skills: ["golang-migration", "golang"],
            ignore: ["1.27.7", "1.27.6"],
          },
        },
      },
    },
    $schema: "./schema/golang-lock.schema.json",
  };
  assert.doesNotThrow(() => validateLockSchema(accepted));
  const canonical = canonicalizeLock(accepted);
  assert.deepEqual(Object.keys(canonical), ["$schema", "version", "scopes"]);
  assert.equal(canonical.$schema, "./schema/golang-lock.schema.json");
  assert.equal(canonical.version, "1.0.0");
  assert.deepEqual(Object.keys(canonical.scopes), ["golang", "packages"]);
  assert.deepEqual(Object.keys(canonical.scopes.golang!), ["branch", "labels", "skills", "lastUpdatedAt", "sources"]);
  assert.deepEqual(Object.keys(canonical.scopes.golang!.sources), ["go-1.27", "viper"]);
  assert.deepEqual(Object.keys(canonical.scopes.golang!.sources["go-1.27"]!), [
    "name",
    "kind",
    "series",
    "pinned",
    "lastUpdatedAt",
    "sourceUrl",
    "skills",
    "ignore",
  ]);
  assert.deepEqual(canonical.scopes.golang!.labels, ["golang", "golang-migration"]);
  assert.deepEqual(canonical.scopes.golang!.skills, ["golang", "golang-migration"]);
  assert.deepEqual(canonical.scopes.golang!.sources["go-1.27"]!.skills, ["golang", "golang-migration"]);
  assert.deepEqual(canonical.scopes.golang!.sources["go-1.27"]!.ignore, ["1.27.6", "1.27.7"]);
  assert.equal("mode" in canonical.scopes.golang!.sources.viper!, false);
  assert.equal("ignore" in canonical.scopes.golang!.sources.viper!, false);
  assert.deepEqual(canonicalizeLock(canonical), canonical);
  assert.doesNotThrow(() => validateLockSchema(canonical));
});

test("validateLockSchema rejects invalid root, scope, timestamp, and cross-scope values", () => {
  const cases: Array<[(lock: TestLock) => unknown, RegExp]> = [
    [(lock: TestLock) => (lock.extra = true), /unknown key/i],
    [(lock: TestLock) => delete lock.$schema, /missing key/i],
    [(lock: TestLock) => (lock.$schema = 1), /\$schema/i],
    [(lock: TestLock) => (lock.$schema = "schema/golang-lock.schema.json"), /\$schema/i],
    [(lock: TestLock) => (lock.$schema = "./golang-lock.schema.json"), /\$schema/i],
    [(lock: TestLock) => (lock.$schema = "/schema/golang-lock.schema.json"), /\$schema/i],
    [(lock: TestLock) => (lock.$schema = "https://example.com/golang-lock.schema.json"), /\$schema/i],
    [(lock: TestLock) => (lock.$schema = "./schema/other.json"), /\$schema/i],
    [(lock: TestLock) => (lock.schema = "skill-upgrades-lock"), /unknown key.*schema/i],
    [(lock: TestLock) => (lock.schema = "other"), /unknown key.*schema/i],
    [(lock: TestLock) => (lock.version = 1), /version/i],
    [(lock: TestLock) => (lock.version = "1"), /version/i],
    [(lock: TestLock) => (lock.version = "1.0"), /version/i],
    [(lock: TestLock) => (lock.scopes = {}), /scopes must be a non-empty/i],
    [(lock: TestLock) => (lock.scopes.Golang = lock.scopes.golang!), /scope name/i],
    [(lock: TestLock) => (lock.scopes.golang!.extra = true), /unknown key/i],
    [(lock: TestLock) => delete lock.scopes.golang!.branch, /missing key/i],
    [(lock: TestLock) => (lock.scopes.packages!.branch = lock.scopes.golang!.branch), /distinct branches/i],
    [(lock: TestLock) => lock.scopes.packages!.skills.push("golang"), /disjoint skills/i],
    [(lock: TestLock) => lock.scopes.packages!.skills.push("golang-cobra"), /duplicate/i],
    [(lock: TestLock) => (lock.scopes.golang!.labels = []), /labels must not be empty/i],
    [(lock: TestLock) => (lock.scopes.golang!.labels = ["golang", "golang"]), /duplicates/i],
    [(lock: TestLock) => (lock.scopes.golang!.labels = ["bad label"]), /safe name/i],
    [(lock: TestLock) => (lock.scopes.golang!.skills = []), /skills must not be empty/i],
    [(lock: TestLock) => (lock.scopes.golang!.skills = ["skills/golang"]), /safe name/i],
    [(lock: TestLock) => (lock.scopes.golang!.lastUpdatedAt = "not-a-date"), /ISO-8601/i],
    [(lock: TestLock) => (lock.scopes.golang!.lastUpdatedAt = "2026-02-30T00:00:00Z"), /calendar/i],
    [(lock: TestLock) => (lock.scopes.golang!.lastUpdatedAt = LATER), /maximum source/i],
    [(lock: TestLock) => (lock.scopes.packages!.lastUpdatedAt = LATER), /maximum source/i],
  ];
  for (const [mutate, pattern] of cases) {
    const lock = makeLock();
    mutate(lock);
    assert.throws(() => validateLockSchema(lock), pattern);
  }
});

test("validateLockSchema rejects invalid source fields, URLs, and shapes", () => {
  const cases: Array<[(lock: TestLock) => unknown, RegExp]> = [
    [(lock: TestLock) => (lock.scopes.golang!.sources.Bad_Id! = lock.scopes.golang!.sources.viper!), /source id/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.foo = "x"), /unknown key/i],
    [(lock: TestLock) => delete lock.scopes.golang!.sources.viper!.name, /missing key: name/i],
    [(lock: TestLock) => delete lock.scopes.golang!.sources.viper!.sourceUrl, /missing key: sourceUrl/i],
    [(lock: TestLock) => delete lock.scopes.golang!.sources.viper!.module, /missing key: module/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources["go-1.27"]!.module = "example.com/x"), /unknown key: module/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources["go-1.27"]!.repo = "a/b"), /unknown key: repo/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.module = "github.com/spf13/../viper"), /module/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.module = "github.com/spf13/viper?x=1"), /module/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.repo = "spf13"), /repo/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.repo = "spf13/../viper"), /repo/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.kind = "npm"), /kind/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.mode = "auto"), /mode/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources["go-1.27"]!.series = "v1.27"), /series/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.series = "1.21"), /series/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.series = "v1.21-rc1"), /series/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources["go-1.27"]!.pinned = "1.27.5-rc1"), /pinned/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.pinned = "v1.21.0-rc1"), /pinned/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.pinned = "v1.22.0"), /outside series/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.skills = ["golang-echo"]), /unknown skill/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.skills = ["golang", "golang"]), /duplicate/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.skills = []), /skills must not be empty/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources["go-1.27"]!.ignore = ["not-a-version"]), /stable version/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources["go-1.27"]!.ignore = ["1.27.6-rc1"]), /stable version/i],
    [
      (lock: TestLock) => (lock.scopes.golang!.sources["go-1.27"]!.ignore = ["1.27.6", "go1.27.6"]),
      /duplicate versions/i,
    ],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.sourceUrl = "http://github.com/spf13/viper"), /https/i],
    [(lock: TestLock) => (lock.scopes.golang!.sources.viper!.sourceUrl = "https://example.com/viper"), /host/i],
    [
      (lock: TestLock) => (lock.scopes.golang!.sources.viper!.sourceUrl = "https://u:p@github.com/spf13/viper"),
      /userinfo/i,
    ],
    [
      (lock: TestLock) => (lock.scopes.golang!.sources.viper!.sourceUrl = "https://github.com/spf13/viper\nx"),
      /control/i,
    ],
    [
      (lock: TestLock) => (lock.scopes.golang!.sources["go-1.27"]!.lastUpdatedAt = "2026-12-26T15:00:00+00:00"),
      /ISO-8601/i,
    ],
  ];
  for (const [mutate, pattern] of cases) {
    const lock = makeLock();
    mutate(lock);
    assert.throws(() => validateLockSchema(lock), pattern);
  }
  assert.doesNotThrow(() => validateLockSchema(makeLock()));
});
