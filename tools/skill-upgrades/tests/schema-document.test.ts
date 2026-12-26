// Tests for skill-upgrades: schema document.

import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import { loadLock } from "../lock.ts";

import { LOCK_PATH, REPO_ROOT, collectRefs, loadSchema, resolveSchemaRef, type TestLock } from "./helpers.ts";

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
  for (const [name, definition] of Object.entries(schema.$defs as Record<string, any>)) {
    if (typeof definition.pattern === "string") {
      assert.doesNotThrow(() => new RegExp(definition.pattern), name);
    }
  }
});

test("JSON Schema patterns and keys accept current lock values and reject invalid representatives", () => {
  const schema = loadSchema();
  const lock = loadLock(join(REPO_ROOT, LOCK_PATH)) as TestLock;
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
  for (const [scopeName, scope] of Object.entries(lock.scopes) as Array<[string, any]>) {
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
    for (const [sourceId, source] of Object.entries(scope.sources) as Array<[string, any]>) {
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
