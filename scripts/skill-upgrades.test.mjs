// Tests for the deterministic skill-upgrade preflight, versioned lock, and guards.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import {
  SkillUpgradeError,
  applyPins,
  canonicalizeLock,
  compareVersions,
  createLockFromLegacyConfigs,
  detect,
  guardChanges,
  guardPatch,
  inSeries,
  loadLock,
  main,
  parseNameStatus,
  serializeLock,
  validateLock,
  validateLockSchema,
} from "./skill-upgrades.mjs";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const TS = "2026-12-26T15:00:00Z";
const LATER = "2026-12-26T18:00:00Z";
const LOCK_PATH = "golang-lock.json";
const SCHEMA_PATH = "schema/golang-lock.schema.json";

function write(root, relative, text) {
  const path = join(root, relative);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, "utf8");
}

function makeLock() {
  return {
    $schema: "./schema/golang-lock.schema.json",
    version: "1.0.0",
    scopes: {
      golang: {
        branch: "chore/upgrade-golang-skills",
        labels: ["golang", "golang-migration"],
        skills: ["golang", "golang-migration"],
        lastUpdatedAt: TS,
        sources: {
          "go-1.27": {
            name: "Go",
            kind: "go",
            series: "1.27",
            pinned: "1.27.5",
            lastUpdatedAt: TS,
            sourceUrl: "https://go.dev/doc/devel/release",
            skills: ["golang", "golang-migration"],
          },
          viper: {
            name: "Viper",
            kind: "module",
            module: "github.com/spf13/viper",
            repo: "spf13/viper",
            series: "v1.21",
            pinned: "v1.21.0",
            lastUpdatedAt: TS,
            sourceUrl: "https://github.com/spf13/viper",
            skills: ["golang"],
          },
        },
      },
      packages: {
        branch: "chore/upgrade-package-skills",
        labels: ["golang-cobra", "golang-echo", "golang-echo-migration", "golang-jose"],
        skills: ["golang-cobra", "golang-echo", "golang-echo-migration", "golang-jose"],
        lastUpdatedAt: TS,
        sources: {
          cobra: {
            name: "Cobra",
            kind: "module",
            module: "github.com/spf13/cobra",
            repo: "spf13/cobra",
            series: "v1.10",
            pinned: "v1.10.2",
            lastUpdatedAt: TS,
            sourceUrl: "https://github.com/spf13/cobra",
            skills: ["golang-cobra"],
          },
          "echo-v5.5": {
            name: "Echo",
            kind: "module",
            module: "github.com/labstack/echo/v5",
            repo: "labstack/echo",
            series: "v5.5",
            pinned: "v5.5.0",
            lastUpdatedAt: TS,
            sourceUrl: "https://github.com/labstack/echo",
            skills: ["golang-echo", "golang-echo-migration"],
          },
          viper: {
            name: "Viper",
            kind: "module",
            module: "github.com/spf13/viper",
            repo: "spf13/viper",
            series: "v1.21",
            pinned: "v1.21.0",
            lastUpdatedAt: TS,
            sourceUrl: "https://github.com/spf13/viper",
            skills: ["golang-cobra"],
          },
        },
      },
    },
  };
}

function makePending(scope, updates, overrides = {}) {
  return {
    scope,
    lockPath: LOCK_PATH,
    lockVersion: "1.0.0",
    checkedAt: TS,
    updates: updates.map((update) => ({
      ...update,
      skills: [...update.skills].sort(),
      allowedPaths: update.allowedPaths ?? [...update.skills].sort().map((skill) => `skills/${skill}`),
    })),
    notices: [],
    counts: { updates: updates.length, notices: 0 },
    ...overrides,
  };
}

function goUpdate(overrides = {}) {
  return {
    id: "go-1.27",
    from: "1.27.5",
    to: "1.27.6",
    skills: ["golang", "golang-migration"],
    ...overrides,
  };
}

function viperUpdate(overrides = {}) {
  return {
    id: "viper",
    from: "v1.21.0",
    to: "v1.21.1",
    skills: ["golang"],
    ...overrides,
  };
}

function cobraUpdate(overrides = {}) {
  return {
    id: "cobra",
    from: "v1.10.2",
    to: "v1.10.3",
    skills: ["golang-cobra"],
    ...overrides,
  };
}

function setupRepo(t, lock = makeLock()) {
  const root = mkdtempSync(join(tmpdir(), "skill-upgrades-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, "skills/golang/SKILL.md", "Go 1.27.5 and Viper v1.21.0.\n");
  write(root, "skills/golang-migration/SKILL.md", "Destination go1.27.5.\n");
  write(root, "skills/golang-cobra/SKILL.md", "Cobra v1.10.2 and Viper v1.21.0.\n");
  write(root, "skills/golang-echo/SKILL.md", "Echo v5.5.0.\n");
  write(root, "skills/golang-echo-migration/SKILL.md", "Echo v5.5.0.\n");
  write(root, "skills/golang-jose/SKILL.md", "Go 1.27.5.\n");
  write(root, LOCK_PATH, serializeLock(lock));
  return root;
}

function response(body, status = 200) {
  return new Response(body, { status });
}

function fixtureFetch(routes) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    const handler = routes[String(url)];
    if (!handler) {
      throw new Error(`unexpected fetch: ${url}`);
    }
    if (typeof handler === "function") {
      return handler(url);
    }
    return response(typeof handler === "string" ? handler : JSON.stringify(handler));
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

function silentIo() {
  const logs = [];
  const errors = [];
  return {
    logs,
    errors,
    io: {
      log: (message) => logs.push(message),
      error: (message) => errors.push(message),
    },
  };
}

function scopeSlice(serialized, scopeName) {
  const marker = `    "${scopeName}": {`;
  const start = serialized.indexOf(marker);
  if (start < 0) {
    throw new Error(`scope ${scopeName} not found`);
  }
  let depth = 0;
  for (let index = serialized.indexOf("{", start); index < serialized.length; index += 1) {
    if (serialized[index] === "{") {
      depth += 1;
    } else if (serialized[index] === "}") {
      depth -= 1;
      if (depth === 0) {
        return serialized.slice(start, index + 1);
      }
    }
  }
  throw new Error(`scope ${scopeName} not closed`);
}

function loadSchema() {
  return JSON.parse(readFileSync(join(REPO_ROOT, SCHEMA_PATH), "utf8"));
}

function collectRefs(value, refs = []) {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectRefs(item, refs);
    }
  } else if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (key === "$ref" && typeof child === "string") {
        refs.push(child);
      }
      collectRefs(child, refs);
    }
  }
  return refs;
}

function resolveSchemaRef(schema, ref) {
  assert.match(ref, /^#\/\$defs\//);
  const parts = ref
    .slice(2)
    .split("/")
    .map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"));
  let current = schema;
  for (const part of parts) {
    assert.ok(current && Object.prototype.hasOwnProperty.call(current, part), `unresolved schema ref ${ref}`);
    current = current[part];
  }
  return current;
}

const GO_URL = "https://go.dev/dl/?mode=json&include=all";
const VIPER_LIST = "https://proxy.golang.org/github.com/spf13/viper/@v/list";
const VIPER_INFO = "https://proxy.golang.org/github.com/spf13/viper/@v/v1.21.1.info";
const VIPER_RELEASES = "https://api.github.com/repos/spf13/viper/releases?per_page=100";
const COBRA_LIST = "https://proxy.golang.org/github.com/spf13/cobra/@v/list";
const COBRA_INFO = "https://proxy.golang.org/github.com/spf13/cobra/@v/v1.10.3.info";
const COBRA_RELEASES = "https://api.github.com/repos/spf13/cobra/releases?per_page=100";
const ECHO_RELEASES = "https://api.github.com/repos/labstack/echo/releases?per_page=100";

function goPayload(versions) {
  return versions.map((version) => ({ version: `go${version}`, stable: !version.includes("-") }));
}

function golangOnlyLock(sources, overrides = {}) {
  const lock = makeLock();
  lock.scopes.golang.sources = Object.fromEntries(
    sources.map(({ id, ...source }) => [id, { lastUpdatedAt: TS, ...source }]),
  );
  lock.scopes.golang.lastUpdatedAt = TS;
  Object.assign(lock.scopes.golang, overrides);
  return lock;
}

function packagesOnlyLock(sources, overrides = {}) {
  const lock = makeLock();
  lock.scopes.packages.sources = Object.fromEntries(
    sources.map(({ id, ...source }) => [id, { lastUpdatedAt: TS, ...source }]),
  );
  lock.scopes.packages.lastUpdatedAt = TS;
  Object.assign(lock.scopes.packages, overrides);
  return lock;
}

test("compareVersions orders numerically and inSeries matches leading segments", () => {
  assert.equal(compareVersions("v1.10.0", "v1.9.9"), 1);
  assert.equal(compareVersions("v5.5.0", "v5.5.0"), 0);
  assert.equal(compareVersions("1.27.6", "1.27.5"), 1);
  assert.equal(inSeries("v1.21.1", "v1.21"), true);
  assert.equal(inSeries("v1.22.0", "v1.21"), false);
  assert.equal(inSeries("go1.27.6", "1.27"), true);
});

test("repository lock validates with schema and skill tree", () => {
  const lock = loadLock(join(REPO_ROOT, LOCK_PATH));
  validateLockSchema(lock);
  assert.equal(lock.$schema, "./schema/golang-lock.schema.json");
  assert.equal("schema" in lock, false);
  assert.equal(lock.version, "1.0.0");
  assert.deepEqual(Object.keys(lock.scopes).sort(), ["golang", "packages"]);
  const sourceCount = Object.values(lock.scopes).reduce((count, scope) => count + Object.keys(scope.sources).length, 0);
  assert.equal(sourceCount, 15);
  assert.deepEqual(Object.keys(lock.scopes.golang.sources), [
    "fx",
    "go-1.26",
    "go-1.27",
    "golangci-lint",
    "pflag",
    "viper",
  ]);
  assert.deepEqual(Object.keys(lock.scopes.packages.sources), [
    "cobra",
    "echo-jwt",
    "echo-v4.16",
    "echo-v5.5",
    "go-1.27",
    "go-jose",
    "pflag",
    "viper",
    "x-crypto",
  ]);
  assert.deepEqual(lock, canonicalizeLock(lock));
  assert.doesNotThrow(() => validateLock(lock, REPO_ROOT));
});

test("JSON Schema is draft 2020-12 with strict fixed objects and internal refs", () => {
  const schema = loadSchema();
  assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.match(schema.version, /^\d+\.\d+\.\d+$/);
  assert.equal(schema.version, "1.0.0");
  assert.equal(schema.title, "Golang skill-upgrade lock schema");
  assert.doesNotMatch(schema.title, /\d/);
  assert.equal(typeof schema.description, "string");
  assert.ok(schema.description.trim().length > 0);
  assert.match(schema.description, /golang-lock\.json/);
  assert.doesNotMatch(schema.description, /\d/);
  assert.doesNotMatch(schema.description, /skill-upgrades-lock/i);
  assert.doesNotMatch(schema.description, /\bv\d+\b/i);
  assert.doesNotMatch(schema.description, /version\s+\d|schema-document version|data version/i);
  assert.equal("$id" in schema, false);
  assert.equal(schema.type, "object");
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.required, ["$schema", "version", "scopes"]);
  assert.deepEqual(Object.keys(schema.properties), ["$schema", "version", "scopes"]);
  assert.equal(schema.properties.$schema.const, "./schema/golang-lock.schema.json");
  assert.equal(schema.properties.version.const, "1.0.0");
  const scopes = schema.properties.scopes;
  assert.equal(scopes.type, "object");
  assert.equal(scopes.minProperties, 1);
  assert.equal(scopes.propertyNames.$ref, "#/$defs/slug");
  assert.equal(scopes.additionalProperties.$ref, "#/$defs/scope");
  const scope = schema.$defs.scope;
  assert.equal(scope.type, "object");
  assert.equal(scope.additionalProperties, false);
  assert.deepEqual(scope.required, ["branch", "labels", "skills", "lastUpdatedAt", "sources"]);
  assert.deepEqual(Object.keys(scope.properties), ["branch", "labels", "skills", "lastUpdatedAt", "sources"]);
  assert.equal(scope.properties.branch.$ref, "#/$defs/branch");
  assert.equal(scope.properties.labels.$ref, "#/$defs/name-list");
  assert.equal(scope.properties.skills.$ref, "#/$defs/name-list");
  assert.equal(scope.properties.lastUpdatedAt.$ref, "#/$defs/timestamp");
  const sources = scope.properties.sources;
  assert.equal(sources.type, "object");
  assert.equal(sources.minProperties, 1);
  assert.equal(sources.propertyNames.$ref, "#/$defs/source-id");
  assert.equal(sources.additionalProperties.$ref, "#/$defs/source");
  const source = schema.$defs.source;
  assert.equal(source.type, "object");
  assert.equal(source.additionalProperties, false);
  assert.deepEqual(source.required, ["name", "kind", "series", "pinned", "lastUpdatedAt", "sourceUrl", "skills"]);
  assert.deepEqual(Object.keys(source.properties), [
    "name",
    "kind",
    "module",
    "repo",
    "series",
    "pinned",
    "lastUpdatedAt",
    "mode",
    "sourceUrl",
    "skills",
    "ignore",
  ]);
  assert.deepEqual(source.properties.kind.enum, ["go", "module"]);
  assert.deepEqual(source.properties.mode.enum, ["update", "notify"]);
  const conditional = source.allOf[0];
  assert.deepEqual(conditional.if, { properties: { kind: { const: "module" } }, required: ["kind"] });
  assert.deepEqual(conditional.then.required, ["module"]);
  assert.equal(conditional.then.properties.series.$ref, "#/$defs/module-version");
  assert.equal(conditional.then.properties.pinned.$ref, "#/$defs/module-version");
  assert.equal(conditional.else.properties.module, false);
  assert.equal(conditional.else.properties.repo, false);
  assert.equal(conditional.else.properties.series.$ref, "#/$defs/go-version");
  assert.equal(conditional.else.properties.pinned.$ref, "#/$defs/go-version");
  const list = schema.$defs["name-list"];
  assert.equal(list.type, "array");
  assert.equal(list.minItems, 1);
  assert.equal(list.uniqueItems, true);
  assert.equal(list.items.$ref, "#/$defs/safe-name");
  assert.equal(schema.$defs.ignore.uniqueItems, true);
  assert.equal(schema.$defs.ignore.items.$ref, "#/$defs/stable-version");
  const refs = collectRefs(schema);
  assert.ok(refs.length > 0);
  for (const ref of refs) {
    assert.match(ref, /^#\/\$defs\//);
    assert.ok(resolveSchemaRef(schema, ref));
  }
  for (const [name, definition] of Object.entries(schema.$defs)) {
    if (typeof definition.pattern === "string") {
      assert.doesNotThrow(() => new RegExp(definition.pattern), name);
    }
  }
});

test("JSON Schema patterns and keys accept current lock values and reject invalid representatives", () => {
  const schema = loadSchema();
  const lock = loadLock(join(REPO_ROOT, LOCK_PATH));
  const patterns = {
    slug: new RegExp(schema.$defs.slug.pattern),
    sourceId: new RegExp(schema.$defs["source-id"].pattern),
    safeName: new RegExp(schema.$defs["safe-name"].pattern),
    branch: new RegExp(schema.$defs.branch.pattern),
    timestamp: new RegExp(schema.$defs.timestamp.pattern),
    goVersion: new RegExp(schema.$defs["go-version"].pattern),
    moduleVersion: new RegExp(schema.$defs["module-version"].pattern),
    stableVersion: new RegExp(schema.$defs["stable-version"].pattern),
    module: new RegExp(schema.$defs.module.pattern),
    repo: new RegExp(schema.$defs.repo.pattern),
    sourceName: new RegExp(schema.$defs["source-name"].pattern),
    sourceUrl: new RegExp(schema.$defs["source-url"].pattern),
  };
  const rootKeys = Object.keys(schema.properties);
  const scopeKeys = Object.keys(schema.$defs.scope.properties);
  const sourceKeys = Object.keys(schema.$defs.source.properties);
  assert.deepEqual(Object.keys(lock), ["$schema", "version", "scopes"]);
  for (const key of Object.keys(lock)) {
    assert.ok(rootKeys.includes(key));
  }
  for (const requiredKey of schema.required) {
    assert.ok(requiredKey in lock);
  }
  assert.equal(schema.properties.$schema.const, lock.$schema);
  assert.equal("schema" in lock, false);
  assert.equal(schema.properties.version.const, lock.version);
  let scopeCount = 0;
  let sourceCount = 0;
  for (const [scopeName, scope] of Object.entries(lock.scopes)) {
    scopeCount += 1;
    assert.match(scopeName, patterns.slug);
    for (const key of Object.keys(scope)) {
      assert.ok(scopeKeys.includes(key));
    }
    for (const requiredKey of schema.$defs.scope.required) {
      assert.ok(requiredKey in scope);
    }
    assert.match(scope.branch, patterns.branch);
    for (const listName of ["labels", "skills"]) {
      assert.ok(Array.isArray(scope[listName]) && scope[listName].length > 0);
      for (const value of scope[listName]) {
        assert.match(value, patterns.safeName);
      }
    }
    assert.match(scope.lastUpdatedAt, patterns.timestamp);
    for (const [sourceId, source] of Object.entries(scope.sources)) {
      sourceCount += 1;
      assert.match(sourceId, patterns.sourceId);
      for (const key of Object.keys(source)) {
        assert.ok(sourceKeys.includes(key));
      }
      for (const requiredKey of schema.$defs.source.required) {
        assert.ok(requiredKey in source);
      }
      assert.match(source.name, patterns.sourceName);
      assert.ok(schema.$defs.source.properties.kind.enum.includes(source.kind));
      assert.match(source.lastUpdatedAt, patterns.timestamp);
      assert.match(source.sourceUrl, patterns.sourceUrl);
      for (const skill of source.skills) {
        assert.match(skill, patterns.safeName);
      }
      if (source.kind === "module") {
        assert.equal(typeof source.module, "string");
        assert.match(source.module, patterns.module);
        if (source.repo !== undefined) {
          assert.match(source.repo, patterns.repo);
        }
        assert.match(source.series, patterns.moduleVersion);
        assert.match(source.pinned, patterns.moduleVersion);
      } else {
        assert.equal("module" in source, false);
        assert.equal("repo" in source, false);
        assert.match(source.series, patterns.goVersion);
        assert.match(source.pinned, patterns.goVersion);
      }
      if (source.mode !== undefined) {
        assert.ok(schema.$defs.source.properties.mode.enum.includes(source.mode));
      }
      if (source.ignore !== undefined) {
        assert.ok(Array.isArray(source.ignore));
        for (const entry of source.ignore) {
          assert.match(entry, patterns.stableVersion);
        }
      }
    }
  }
  assert.equal(scopeCount, 2);
  assert.equal(sourceCount, 15);

  assert.match("x/crypto", patterns.sourceName);
  assert.doesNotMatch("", patterns.sourceName);
  assert.doesNotMatch("bad\nname", patterns.sourceName);
  assert.match("golang-migration", patterns.safeName);
  assert.doesNotMatch("skills/golang", patterns.safeName);
  assert.doesNotMatch("Bad_Slug", patterns.slug);
  assert.doesNotMatch("BadId", patterns.sourceId);
  assert.doesNotMatch("-bad", patterns.branch);
  assert.doesNotMatch("bad branch", patterns.branch);
  assert.doesNotMatch("http://github.com/spf13/viper", patterns.sourceUrl);
  assert.doesNotMatch("https://example.com/viper", patterns.sourceUrl);
  assert.doesNotMatch("https://u:p@github.com/spf13/viper", patterns.sourceUrl);
  assert.doesNotMatch("https://github.com/spf13/viper\nx", patterns.sourceUrl);
  assert.match("https://raw.githubusercontent.com/a/b", patterns.sourceUrl);
  assert.match("https://pkg.go.dev/golang.org/x/crypto", patterns.sourceUrl);
  assert.match("1.27.5", patterns.goVersion);
  assert.doesNotMatch("v1.27.5", patterns.goVersion);
  assert.match("v1.21.0", patterns.moduleVersion);
  assert.doesNotMatch("1.21.0", patterns.moduleVersion);
  assert.doesNotMatch("v1.21-rc1", patterns.moduleVersion);
  assert.match("go1.27.6", patterns.stableVersion);
  assert.match("v1.21.0", patterns.stableVersion);
  assert.doesNotMatch("v1.21-rc1", patterns.stableVersion);
  assert.doesNotMatch("github.com/spf13/../viper", patterns.module);
  assert.doesNotMatch("spf13", patterns.repo);
});

test("validateLock accepts pins present in every listed skill directory", (t) => {
  const root = setupRepo(t);
  const lock = loadLock(join(root, LOCK_PATH));
  assert.doesNotThrow(() => validateLock(lock, root));
});

test("validateLock fails when a skill loses a pinned version", (t) => {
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

test("validateLockSchema accepts unsorted keys/arrays and duplicate ids across scopes", (t) => {
  const lock = makeLock();
  const accepted = {
    version: "1.0.0",
    scopes: {
      packages: lock.scopes.packages,
      golang: {
        ...lock.scopes.golang,
        labels: ["golang-migration", "golang"],
        skills: ["golang-migration", "golang"],
        sources: {
          viper: { ...lock.scopes.golang.sources.viper, mode: "update", ignore: [] },
          "go-1.27": {
            ...lock.scopes.golang.sources["go-1.27"],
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
  assert.deepEqual(Object.keys(canonical.scopes.golang), ["branch", "labels", "skills", "lastUpdatedAt", "sources"]);
  assert.deepEqual(Object.keys(canonical.scopes.golang.sources), ["go-1.27", "viper"]);
  assert.deepEqual(Object.keys(canonical.scopes.golang.sources["go-1.27"]), [
    "name",
    "kind",
    "series",
    "pinned",
    "lastUpdatedAt",
    "sourceUrl",
    "skills",
    "ignore",
  ]);
  assert.deepEqual(canonical.scopes.golang.labels, ["golang", "golang-migration"]);
  assert.deepEqual(canonical.scopes.golang.skills, ["golang", "golang-migration"]);
  assert.deepEqual(canonical.scopes.golang.sources["go-1.27"].skills, ["golang", "golang-migration"]);
  assert.deepEqual(canonical.scopes.golang.sources["go-1.27"].ignore, ["1.27.6", "1.27.7"]);
  assert.equal("mode" in canonical.scopes.golang.sources.viper, false);
  assert.equal("ignore" in canonical.scopes.golang.sources.viper, false);
  assert.deepEqual(canonicalizeLock(canonical), canonical);
  assert.doesNotThrow(() => validateLockSchema(canonical));
});

test("validateLockSchema rejects invalid root, scope, timestamp, and cross-scope values", () => {
  const cases = [
    [(lock) => (lock.extra = true), /unknown key/i],
    [(lock) => delete lock.$schema, /missing key/i],
    [(lock) => (lock.$schema = 1), /\$schema/i],
    [(lock) => (lock.$schema = "schema/golang-lock.schema.json"), /\$schema/i],
    [(lock) => (lock.$schema = "./golang-lock.schema.json"), /\$schema/i],
    [(lock) => (lock.$schema = "/schema/golang-lock.schema.json"), /\$schema/i],
    [(lock) => (lock.$schema = "https://example.com/golang-lock.schema.json"), /\$schema/i],
    [(lock) => (lock.$schema = "./schema/other.json"), /\$schema/i],
    [(lock) => (lock.schema = "skill-upgrades-lock"), /unknown key.*schema/i],
    [(lock) => (lock.schema = "other"), /unknown key.*schema/i],
    [(lock) => (lock.version = 1), /version/i],
    [(lock) => (lock.version = "1"), /version/i],
    [(lock) => (lock.version = "1.0"), /version/i],
    [(lock) => (lock.scopes = {}), /scopes must be a non-empty/i],
    [(lock) => (lock.scopes.Golang = lock.scopes.golang), /scope name/i],
    [(lock) => (lock.scopes.golang.extra = true), /unknown key/i],
    [(lock) => delete lock.scopes.golang.branch, /missing key/i],
    [(lock) => (lock.scopes.packages.branch = lock.scopes.golang.branch), /distinct branches/i],
    [(lock) => lock.scopes.packages.skills.push("golang"), /disjoint skills/i],
    [(lock) => lock.scopes.packages.skills.push("golang-cobra"), /duplicate/i],
    [(lock) => (lock.scopes.golang.labels = []), /labels must not be empty/i],
    [(lock) => (lock.scopes.golang.labels = ["golang", "golang"]), /duplicates/i],
    [(lock) => (lock.scopes.golang.labels = ["bad label"]), /safe name/i],
    [(lock) => (lock.scopes.golang.skills = []), /skills must not be empty/i],
    [(lock) => (lock.scopes.golang.skills = ["skills/golang"]), /safe name/i],
    [(lock) => (lock.scopes.golang.lastUpdatedAt = "not-a-date"), /ISO-8601/i],
    [(lock) => (lock.scopes.golang.lastUpdatedAt = "2026-02-30T00:00:00Z"), /calendar/i],
    [(lock) => (lock.scopes.golang.lastUpdatedAt = LATER), /maximum source/i],
    [(lock) => (lock.scopes.packages.lastUpdatedAt = LATER), /maximum source/i],
  ];
  for (const [mutate, pattern] of cases) {
    const lock = makeLock();
    mutate(lock);
    assert.throws(() => validateLockSchema(lock), pattern);
  }
});

test("validateLockSchema rejects invalid source fields, URLs, and shapes", () => {
  const cases = [
    [(lock) => (lock.scopes.golang.sources.Bad_Id = lock.scopes.golang.sources.viper), /source id/i],
    [(lock) => (lock.scopes.golang.sources.viper.foo = "x"), /unknown key/i],
    [(lock) => delete lock.scopes.golang.sources.viper.name, /missing key: name/i],
    [(lock) => delete lock.scopes.golang.sources.viper.sourceUrl, /missing key: sourceUrl/i],
    [(lock) => delete lock.scopes.golang.sources.viper.module, /missing key: module/i],
    [(lock) => (lock.scopes.golang.sources["go-1.27"].module = "example.com/x"), /unknown key: module/i],
    [(lock) => (lock.scopes.golang.sources["go-1.27"].repo = "a/b"), /unknown key: repo/i],
    [(lock) => (lock.scopes.golang.sources.viper.module = "github.com/spf13/../viper"), /module/i],
    [(lock) => (lock.scopes.golang.sources.viper.module = "github.com/spf13/viper?x=1"), /module/i],
    [(lock) => (lock.scopes.golang.sources.viper.repo = "spf13"), /repo/i],
    [(lock) => (lock.scopes.golang.sources.viper.repo = "spf13/../viper"), /repo/i],
    [(lock) => (lock.scopes.golang.sources.viper.kind = "npm"), /kind/i],
    [(lock) => (lock.scopes.golang.sources.viper.mode = "auto"), /mode/i],
    [(lock) => (lock.scopes.golang.sources["go-1.27"].series = "v1.27"), /series/i],
    [(lock) => (lock.scopes.golang.sources.viper.series = "1.21"), /series/i],
    [(lock) => (lock.scopes.golang.sources.viper.series = "v1.21-rc1"), /series/i],
    [(lock) => (lock.scopes.golang.sources["go-1.27"].pinned = "1.27.5-rc1"), /pinned/i],
    [(lock) => (lock.scopes.golang.sources.viper.pinned = "v1.21.0-rc1"), /pinned/i],
    [(lock) => (lock.scopes.golang.sources.viper.pinned = "v1.22.0"), /outside series/i],
    [(lock) => (lock.scopes.golang.sources.viper.skills = ["golang-echo"]), /unknown skill/i],
    [(lock) => (lock.scopes.golang.sources.viper.skills = ["golang", "golang"]), /duplicate/i],
    [(lock) => (lock.scopes.golang.sources.viper.skills = []), /skills must not be empty/i],
    [(lock) => (lock.scopes.golang.sources["go-1.27"].ignore = ["not-a-version"]), /stable version/i],
    [(lock) => (lock.scopes.golang.sources["go-1.27"].ignore = ["1.27.6-rc1"]), /stable version/i],
    [(lock) => (lock.scopes.golang.sources["go-1.27"].ignore = ["1.27.6", "go1.27.6"]), /duplicate versions/i],
    [(lock) => (lock.scopes.golang.sources.viper.sourceUrl = "http://github.com/spf13/viper"), /https/i],
    [(lock) => (lock.scopes.golang.sources.viper.sourceUrl = "https://example.com/viper"), /host/i],
    [(lock) => (lock.scopes.golang.sources.viper.sourceUrl = "https://u:p@github.com/spf13/viper"), /userinfo/i],
    [(lock) => (lock.scopes.golang.sources.viper.sourceUrl = "https://github.com/spf13/viper\nx"), /control/i],
    [(lock) => (lock.scopes.golang.sources["go-1.27"].lastUpdatedAt = "2026-12-26T15:00:00+00:00"), /ISO-8601/i],
  ];
  for (const [mutate, pattern] of cases) {
    const lock = makeLock();
    mutate(lock);
    assert.throws(() => validateLockSchema(lock), pattern);
  }
  assert.doesNotThrow(() => validateLockSchema(makeLock()));
});

test("createLockFromLegacyConfigs migrates, canonicalizes, and preserves data", () => {
  const legacyGolang = {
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
  const legacyPackages = {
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
  assert.deepEqual(lock.scopes.golang.labels, ["golang", "golang-migration"]);
  assert.deepEqual(lock.scopes.golang.skills, ["golang", "golang-migration"]);
  assert.deepEqual(Object.keys(lock.scopes.golang.sources), ["go-1.27", "viper"]);
  assert.deepEqual(Object.keys(lock.scopes.packages.sources), ["cobra", "viper"]);
  assert.equal(lock.scopes.golang.sources["go-1.27"].id, undefined);
  assert.deepEqual(lock.scopes.golang.sources["go-1.27"].ignore, ["1.26.6", "1.27.7"]);
  assert.equal(lock.scopes.golang.sources.viper.repo, "spf13/viper");
  assert.equal(lock.scopes.packages.sources.viper.mode, "notify");
  assert.equal(lock.scopes.packages.sources.viper.lastUpdatedAt, "2026-12-26T17:30:00Z");
  assert.equal(lock.scopes.packages.lastUpdatedAt, "2026-12-26T17:30:00Z");
  assert.equal(lock.scopes.golang.lastUpdatedAt, "2026-12-26T17:30:00Z");
  assert.deepEqual(lock, canonicalizeLock(lock));

  const duplicate = structuredClone(legacyGolang);
  duplicate.sources.push(structuredClone(duplicate.sources[0]));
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

test("applyPins advances selected-scope pins and timestamps only", () => {
  const lock = makeLock();
  const pending = makePending("golang", [goUpdate()]);
  const next = applyPins(lock, "golang", pending, LATER, { lockPath: LOCK_PATH });
  assert.equal(next.scopes.golang.sources["go-1.27"].pinned, "1.27.6");
  assert.equal(next.scopes.golang.sources["go-1.27"].lastUpdatedAt, LATER);
  assert.equal(next.scopes.golang.sources.viper.pinned, "v1.21.0");
  assert.equal(next.scopes.golang.sources.viper.lastUpdatedAt, TS);
  assert.equal(next.scopes.golang.lastUpdatedAt, LATER);
  assert.deepEqual(next.scopes.packages, lock.scopes.packages);
  assert.equal(scopeSlice(serializeLock(next), "packages"), scopeSlice(serializeLock(lock), "packages"));
  assert.equal(lock.scopes.golang.sources["go-1.27"].pinned, "1.27.5");
  assert.deepEqual(next, canonicalizeLock(next));
  assert.equal(next.$schema, lock.$schema);
  assert.equal("schema" in next, false);
  assert.equal(next.version, lock.version);
});

test("applyPins updates multiple sources with one timestamp and keeps scope max", () => {
  const lock = makeLock();
  lock.scopes.golang.sources.viper.lastUpdatedAt = "2026-12-26T19:00:00Z";
  lock.scopes.golang.lastUpdatedAt = "2026-12-26T19:00:00Z";
  const pending = makePending("golang", [goUpdate(), viperUpdate()]);
  const next = applyPins(lock, "golang", pending, LATER, { lockPath: LOCK_PATH });
  assert.equal(next.scopes.golang.sources["go-1.27"].lastUpdatedAt, LATER);
  assert.equal(next.scopes.golang.sources.viper.lastUpdatedAt, LATER);
  assert.equal(next.scopes.golang.lastUpdatedAt, LATER);
  assert.deepEqual(next.scopes.packages, lock.scopes.packages);
});

test("applyPins no-op returns lock unchanged and preserves non-pin data", () => {
  const lock = makeLock();
  const pending = makePending("golang", []);
  const next = applyPins(lock, "golang", pending, LATER, { lockPath: LOCK_PATH });
  assert.deepEqual(next, lock);
  assert.notEqual(next, lock);
});

test("applyPins rejects policy, pending, and timestamp mismatches", () => {
  const lock = makeLock();
  const options = { lockPath: LOCK_PATH };
  const mutate = (fn) => {
    const copy = structuredClone(lock);
    fn(copy);
    return copy;
  };
  assert.throws(() => applyPins(lock, "missing", makePending("golang", []), LATER, options), /unknown scope/i);
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [goUpdate({ id: "missing" })]), LATER, options),
    /unknown source/i,
  );
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [goUpdate({ to: "1.27.7-rc1" })]), LATER, options),
    /stable.*Go version/i,
  );
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [viperUpdate({ to: "1.21.1" })]), LATER, options),
    /stable.*module version/i,
  );
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [viperUpdate({ to: "v1.22.0" })]), LATER, options),
    /outside series/i,
  );
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [viperUpdate({ to: "v1.21.0" })]), LATER, options),
    /not newer/i,
  );
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [goUpdate({ from: "1.27.4" })]), LATER, options),
    /does not match pinned/i,
  );
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [goUpdate(), goUpdate()]), LATER, options),
    /duplicate pending update id/i,
  );
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [goUpdate({ skills: ["golang"] })]), LATER, options),
    /skills must match source skills/i,
  );
  assert.throws(
    () =>
      applyPins(lock, "golang", makePending("golang", [goUpdate({ allowedPaths: ["skills/golang"] })]), LATER, options),
    /allowedPaths must match source skills/i,
  );
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [goUpdate()], { scope: "packages" }), LATER, options),
    /pending scope/i,
  );
  assert.throws(
    () =>
      applyPins(lock, "golang", makePending("golang", [goUpdate()], { lockPath: "other-lock.json" }), LATER, options),
    /pending lockPath/i,
  );
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [goUpdate()], { lockVersion: 1 }), LATER, options),
    /lockVersion/i,
  );
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [goUpdate()], { checkedAt: "bad" }), LATER, options),
    /checkedAt.*ISO-8601/i,
  );
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [goUpdate()], { scope: undefined }), LATER, options),
    /pending\.scope/i,
  );
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [goUpdate()], { lockPath: undefined }), LATER, options),
    /pending\.lockPath/i,
  );
  assert.throws(
    () => applyPins(lock, "golang", makePending("golang", [goUpdate()]), "bad-time", options),
    /apply-pins timestamp/i,
  );

  const notifyLock = mutate((copy) => {
    copy.scopes.golang.sources.viper.mode = "notify";
  });
  assert.throws(
    () => applyPins(notifyLock, "golang", makePending("golang", [viperUpdate()]), LATER, options),
    /notify-only/i,
  );
});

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
  assert.deepEqual(pending.updates[0].allowedPaths, ["skills/golang", "skills/golang-migration"]);
  assert.deepEqual(lock, before);
});

test("detect packages scope ignores golang sources", async () => {
  const lock = makeLock();
  lock.scopes.packages.sources = { cobra: lock.scopes.packages.sources.cobra };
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
  assert.equal(pending.updates[0].releaseUrl, "https://go.dev/doc/devel/release#go1.27.6");
  assert.deepEqual(pending.updates[0].skills, ["golang", "golang-migration"]);
  assert.deepEqual(pending.updates[0].allowedPaths, ["skills/golang", "skills/golang-migration"]);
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
  assert.equal(pending.notices[0].id, "go-1.27");
  assert.equal(pending.notices[0].version, "1.28.0");
  assert.match(pending.notices[0].body, /scopes\.golang\.sources\.go-1\.27/);
  assert.match(pending.notices[0].body, /golang-lock\.json/);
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
  assert.equal(pending.notices[0].kind, "new-line");
  assert.equal(pending.notices[0].version, "1.28.0");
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
  lock.scopes.golang.sources["go-1.27"].ignore = ["1.27.6"];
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
  assert.equal(pending.notices[0].kind, "notify");
  assert.equal(pending.notices[0].version, "v4.16.7");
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
  assert.equal(pending.updates[0].releaseDate, null);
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
  assert.equal(pending.updates[0].sourceUrl, "https://go.dev/doc/devel/release");
  assert.equal(pending.notices[0].sourceUrl, "https://go.dev/doc/devel/release");
  assert.match(pending.notices[0].body, /Source: https:\/\/go\.dev\/doc\/devel\/release/);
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
  assert.equal(pending.updates[0].to, "v1.21.10");
});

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
  const fetchImpl = (url, init) =>
    new Promise((resolveFetch, rejectFetch) => {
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
  const fetchImpl = async (url) => {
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
  assert.equal(pending.notices[0].kind, "new-line");
  assert.equal(pending.notices[0].version, "v6.0.0");
});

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

test("guardChanges accepts modified pending-owned files and the lock with target versions", (t) => {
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

test("guardChanges rejects lock tampering, other-scope changes, and timestamp violations", (t) => {
  const root = setupRepo(t);
  const base = makeLock();
  const pending = makePending("golang", [goUpdate()]);
  const next = applyPins(base, "golang", pending, LATER, { lockPath: LOCK_PATH });
  write(root, "skills/golang/SKILL.md", "Go 1.27.6 and Viper v1.21.0.\n");
  write(root, "skills/golang-migration/SKILL.md", "Destination go1.27.6.\n");
  const changes = parseNameStatus(`M\tskills/golang/SKILL.md\nM\tskills/golang-migration/SKILL.md\nM\t${LOCK_PATH}\n`);
  const options = { root, lockPath: LOCK_PATH, baseLock: base };

  const otherScope = structuredClone(next);
  otherScope.scopes.packages.sources.cobra.pinned = "v1.10.3";
  assert.throws(() => guardChanges(otherScope, "golang", pending, changes, options), /scope packages must not change/i);

  const extraField = structuredClone(next);
  extraField.scopes.golang.sources["go-1.27"].name = "Go2";
  assert.throws(
    () => guardChanges(extraField, "golang", pending, changes, options),
    /changed fields other than pinned\/lastUpdatedAt/i,
  );

  const wrongPin = structuredClone(next);
  wrongPin.scopes.golang.sources["go-1.27"].pinned = "1.27.7";
  assert.throws(() => guardChanges(wrongPin, "golang", pending, changes, options), /pin must advance/i);

  const older = structuredClone(next);
  older.scopes.golang.sources["go-1.27"].lastUpdatedAt = "2026-12-26T14:00:00Z";
  older.scopes.golang.lastUpdatedAt = TS;
  assert.throws(() => guardChanges(older, "golang", pending, changes, options), /must not move backwards/i);

  const twoPending = makePending("golang", [goUpdate(), viperUpdate()]);
  const twoNext = applyPins(base, "golang", twoPending, LATER, { lockPath: LOCK_PATH });
  const differentTimes = structuredClone(twoNext);
  differentTimes.scopes.golang.sources.viper.lastUpdatedAt = "2026-12-26T17:30:00Z";
  differentTimes.scopes.golang.lastUpdatedAt = LATER;
  assert.throws(
    () => guardChanges(differentTimes, "golang", twoPending, changes, options),
    /share one publish timestamp/i,
  );

  const baseMoved = structuredClone(base);
  baseMoved.scopes.golang.sources["go-1.27"].pinned = "1.27.4";
  assert.throws(
    () => guardChanges(next, "golang", pending, changes, { ...options, baseLock: baseMoved }),
    /does not match pinned/i,
  );
});

test("guardChanges requires list of lock changes and rejects tooling/scripts/other scopes", (t) => {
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
    "scripts/skill-upgrades.mjs",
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

test("guardChanges allows only pending update skills, not all scope skills", (t) => {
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

test("guardChanges rejects paths outside owned skills, additions, deletions, and traversal", (t) => {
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

test("guardChanges rejects a symlink that escapes the repository", (t) => {
  const root = setupRepo(t);
  const base = makeLock();
  base.scopes.golang.sources["go-1.27"].skills = ["golang"];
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

test("guardChanges requires every affected skill target and every scope source pin", (t) => {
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

test("guardChanges rejects pending scope, lockPath, lockVersion, and allowedPaths mismatches", (t) => {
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

test("guardPatch accepts only modified pending-owned skill paths", (t) => {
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

test("guardPatch rejects lock, tooling, script, non-owned, added, deleted, traversal, and symlink paths", (t) => {
  const root = setupRepo(t);
  const base = makeLock();
  const pending = makePending("golang", [viperUpdate()]);
  const options = { root, lockPath: LOCK_PATH };
  for (const statusPath of [
    `M\t${LOCK_PATH}`,
    "M\tscripts/skill-upgrades.mjs",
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

test("guardPatch rejects pending scope, lockPath, lockVersion, notify, prerelease, from, and skills mismatches", (t) => {
  const root = setupRepo(t);
  const base = makeLock();
  const options = { root, lockPath: LOCK_PATH };
  const notifyLock = structuredClone(base);
  notifyLock.scopes.golang.sources.viper.mode = "notify";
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

test("main returns exit code 2 for malformed commands and 1 for validation errors", async (t) => {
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
  assert.match(invalid.errors[0], /unable to read/);
});

test("main validates the lock, detects, apply-pins writes, and no-op leaves lock bytes unchanged", async (t) => {
  const root = setupRepo(t);
  const lockFile = join(root, LOCK_PATH);
  const lockBefore = readFileSync(lockFile, "utf8");
  const io = silentIo();
  assert.equal(await main(["validate", "--lock", LOCK_PATH, "--root", root], io.io), 0);
  assert.match(io.logs[0], /Lock is valid \(2 scopes, 5 sources\)/);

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
  });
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
  assert.equal(pending.updates[0].to, "1.27.6");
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
  assert.equal(updated.scopes.golang.sources["go-1.27"].pinned, "1.27.6");
  assert.deepEqual(updated.scopes.packages, makeLock().scopes.packages);

  const noopPath = join(root, "noop.json");
  write(root, "noop.json", `${JSON.stringify(makePending("golang", []), null, 2)}\n`);
  const noopBefore = readFileSync(lockFile, "utf8");
  assert.equal(
    await main(["apply-pins", "--lock", LOCK_PATH, "--scope", "golang", "--pending", noopPath, "--root", root], io.io),
    0,
  );
  assert.equal(readFileSync(lockFile, "utf8"), noopBefore);
});

test("main detects control-character scopes without writing GITHUB_OUTPUT", async (t) => {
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
  assert.match(io.errors[0], /unknown scope/i);
  assert.throws(() => readFileSync(outputPath, "utf8"), /ENOENT/);
});

test("main guard and guard-patch enforce lock policy and return exit codes", async (t) => {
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
  assert.match(bad.errors[0], /outside owned skills/i);
});

test("main validate fails on an invalid lock and detect fails on unknown scope", async (t) => {
  const root = setupRepo(t);
  const lockPath = join(root, LOCK_PATH);
  const lock = loadLock(lockPath);
  lock.scopes.golang.extra = true;
  write(root, LOCK_PATH, `${JSON.stringify(lock, null, 2)}\n`);
  const invalid = silentIo();
  assert.equal(await main(["validate", "--lock", LOCK_PATH, "--root", root], invalid.io), 1);
  assert.match(invalid.errors[0], /unknown key/i);

  write(root, LOCK_PATH, serializeLock(makeLock()));
  const unknown = silentIo();
  assert.equal(await main(["detect", "--lock", LOCK_PATH, "--scope", "missing", "--root", root], unknown.io), 1);
  assert.match(unknown.errors[0], /unknown scope/i);
});
