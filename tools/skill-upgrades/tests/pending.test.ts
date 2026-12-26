// Tests for skill-upgrades: pending.

import assert from "node:assert/strict";
import test from "node:test";
import { canonicalizeLock, serializeLock } from "../lock.ts";
import { applyPins } from "../pending.ts";

import {
  LATER,
  LOCK_PATH,
  TS,
  goUpdate,
  makeLock,
  makePending,
  scopeSlice,
  viperUpdate,
  type TestLock,
} from "./helpers.ts";

test("applyPins advances selected-scope pins and timestamps only", () => {
  const lock = makeLock();
  const pending = makePending("golang", [goUpdate()]);
  const next = applyPins(lock, "golang", pending, LATER, { lockPath: LOCK_PATH });
  assert.equal(next.scopes.golang!.sources["go-1.27"]!.pinned, "1.27.6");
  assert.equal(next.scopes.golang!.sources["go-1.27"]!.lastUpdatedAt, LATER);
  assert.equal(next.scopes.golang!.sources.viper!.pinned, "v1.21.0");
  assert.equal(next.scopes.golang!.sources.viper!.lastUpdatedAt, TS);
  assert.equal(next.scopes.golang!.lastUpdatedAt, LATER);
  assert.deepEqual(next.scopes.packages!, lock.scopes.packages!);
  assert.equal(scopeSlice(serializeLock(next), "packages"), scopeSlice(serializeLock(lock), "packages"));
  assert.equal(lock.scopes.golang!.sources["go-1.27"]!.pinned, "1.27.5");
  assert.deepEqual(next, canonicalizeLock(next));
  assert.equal(next.$schema, lock.$schema);
  assert.equal("schema" in next, false);
  assert.equal(next.version, lock.version);
});

test("applyPins updates multiple sources with one timestamp and keeps scope max", () => {
  const lock = makeLock();
  lock.scopes.golang!.sources.viper!.lastUpdatedAt = "2026-12-26T19:00:00Z";
  lock.scopes.golang!.lastUpdatedAt = "2026-12-26T19:00:00Z";
  const pending = makePending("golang", [goUpdate(), viperUpdate()]);
  const next = applyPins(lock, "golang", pending, LATER, { lockPath: LOCK_PATH });
  assert.equal(next.scopes.golang!.sources["go-1.27"]!.lastUpdatedAt, LATER);
  assert.equal(next.scopes.golang!.sources.viper!.lastUpdatedAt, LATER);
  assert.equal(next.scopes.golang!.lastUpdatedAt, LATER);
  assert.deepEqual(next.scopes.packages!, lock.scopes.packages!);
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
  const mutate = (fn: (copy: TestLock) => void): TestLock => {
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
    copy.scopes.golang!.sources.viper!.mode = "notify";
  });
  assert.throws(
    () => applyPins(notifyLock, "golang", makePending("golang", [viperUpdate()]), LATER, options),
    /notify-only/i,
  );
});

test("applyPins rejects inherited scope and source names as unknown", () => {
  const options = { lockPath: LOCK_PATH };
  for (const scopeName of ["constructor", "toString", "__proto__"]) {
    assert.throws(() => applyPins(makeLock(), scopeName, makePending(scopeName, []), LATER, options), /unknown scope/i);
  }
  const lock = makeLock();
  for (const sourceId of ["constructor", "toString", "__proto__"]) {
    assert.throws(
      () => applyPins(lock, "golang", makePending("golang", [goUpdate({ id: sourceId })]), LATER, options),
      /unknown source/i,
    );
  }
});
