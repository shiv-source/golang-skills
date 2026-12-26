// Tests for skill-upgrades: lock.

import assert from "node:assert/strict";
import test from "node:test";
import { canonicalizeLock, createLockFromLegacyConfigs } from "../lock.ts";
import { validateLockSchema } from "../schema.ts";

test("createLockFromLegacyConfigs migrates, canonicalizes, and preserves data", () => {
  const legacyGolang: Record<string, any> = {
    scope: "golang",
    branch: "chore/upgrade-golang-skills",
    labels: ["golang-migration", "golang"],
    skills: ["golang-migration", "golang"],
    sources: [
      {
        id: "go-1.27",
        name: "Go",
        kind: "go",
        series: "1.27",
        pinned: "1.27.5",
        sourceUrl: "https://go.dev/doc/devel/release",
        skills: ["golang-migration", "golang"],
        ignore: ["1.27.7", "1.26.6"],
      },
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
    ],
  };
  const legacyPackages: Record<string, any> = {
    scope: "packages",
    branch: "chore/upgrade-package-skills",
    labels: ["golang-echo", "golang-cobra"],
    skills: ["golang-echo", "golang-cobra"],
    sources: [
      {
        id: "viper",
        name: "Viper",
        kind: "module",
        module: "github.com/spf13/viper",
        series: "v1.21",
        pinned: "v1.21.0",
        mode: "notify",
        sourceUrl: "https://github.com/spf13/viper",
        skills: ["golang-cobra"],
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
        skills: ["golang-cobra"],
      },
    ],
  };
  const lock = createLockFromLegacyConfigs([legacyGolang, legacyPackages], "2026-12-26T17:30:00Z");
  validateLockSchema(lock);
  assert.equal(lock.$schema, "./schema/golang-lock.schema.json");
  assert.equal("schema" in lock, false);
  assert.equal(lock.version, "1.0.0");
  assert.deepEqual(Object.keys(lock), ["$schema", "version", "scopes"]);
  assert.deepEqual(Object.keys(lock.scopes), ["golang", "packages"]);
  assert.deepEqual(lock.scopes.golang!.labels, ["golang", "golang-migration"]);
  assert.deepEqual(lock.scopes.golang!.skills, ["golang", "golang-migration"]);
  assert.deepEqual(Object.keys(lock.scopes.golang!.sources), ["go-1.27", "viper"]);
  assert.deepEqual(Object.keys(lock.scopes.packages!.sources), ["cobra", "viper"]);
  assert.equal((lock.scopes.golang!.sources["go-1.27"] as Record<string, unknown>).id, undefined);
  assert.deepEqual(lock.scopes.golang!.sources["go-1.27"]!.ignore, ["1.26.6", "1.27.7"]);
  assert.equal(lock.scopes.golang!.sources.viper!.repo, "spf13/viper");
  assert.equal(lock.scopes.packages!.sources.viper!.mode, "notify");
  assert.equal(lock.scopes.packages!.sources.viper!.lastUpdatedAt, "2026-12-26T17:30:00Z");
  assert.equal(lock.scopes.packages!.lastUpdatedAt, "2026-12-26T17:30:00Z");
  assert.equal(lock.scopes.golang!.lastUpdatedAt, "2026-12-26T17:30:00Z");
  assert.deepEqual(lock, canonicalizeLock(lock));

  const duplicate = structuredClone(legacyGolang);
  duplicate.sources.push!(structuredClone(duplicate.sources[0]));
  assert.throws(() => createLockFromLegacyConfigs([duplicate], "2026-12-26T17:30:00Z"), /duplicate source id/i);
  const missingUrl = structuredClone(legacyGolang);
  delete missingUrl.sources[0].sourceUrl;
  assert.throws(() => createLockFromLegacyConfigs([missingUrl], "2026-12-26T17:30:00Z"), /missing key: sourceUrl/i);
  const unknown = structuredClone(legacyGolang);
  unknown.sources[0].extra = true;
  assert.throws(() => createLockFromLegacyConfigs([unknown], "2026-12-26T17:30:00Z"), /unknown key/i);
  const missingId = structuredClone(legacyGolang);
  delete missingId.sources[0].id;
  assert.throws(() => createLockFromLegacyConfigs([missingId], "2026-12-26T17:30:00Z"), /non-empty string/i);
  assert.throws(() => createLockFromLegacyConfigs([legacyGolang], "bad-time"), /ISO-8601/i);
});
