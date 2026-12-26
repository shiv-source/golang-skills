// Pending-context validation and deterministic lock pin updates.

import type { ScopeSource, UpgradeLock, UpgradeScope } from "./types.ts";
import { SkillUpgradeError } from "./errors.ts";
import { canonicalizeLock } from "./lock.ts";
import { validateLockSchema } from "./schema.ts";
import {
  assertPinnedVersion,
  assertString,
  assertUniqueStringArray,
  timestampMs,
  validateTimestamp,
} from "./validation.ts";
import { hasOwn, isRecord } from "./utils.ts";
import { compareVersions, inSeries } from "./version.ts";

/** One validated pending update pointing at its resolved scope source. */
export interface PendingUpdateInfo {
  id: string;
  source: ScopeSource;
  from: string;
  to: string;
  skills: string[];
}

/** Validated pending context used by apply-pins and guard commands. */
export interface PendingInfo {
  scope: UpgradeScope;
  scopeName: string;
  updates: PendingUpdateInfo[];
}

export function validatePending(
  lock: UpgradeLock,
  scopeName: string,
  pending: unknown,
  options: { lockPath?: string } = {},
): PendingInfo {
  if (!hasOwn(lock.scopes, scopeName)) {
    throw new SkillUpgradeError(`unknown scope: ${scopeName}`);
  }
  const scope = lock.scopes[scopeName];
  if (scope === undefined) {
    throw new SkillUpgradeError(`unknown scope: ${scopeName}`);
  }
  if (!isRecord(pending)) {
    throw new SkillUpgradeError("pending must be a JSON object");
  }
  const pendingScope = assertString(pending.scope, "pending.scope");
  if (pendingScope !== scopeName) {
    throw new SkillUpgradeError(`pending scope ${pendingScope} does not match selected scope ${scopeName}`);
  }
  const pendingLockPath = assertString(pending.lockPath, "pending.lockPath");
  if (options.lockPath !== undefined && pendingLockPath !== options.lockPath) {
    throw new SkillUpgradeError(
      `pending lockPath ${pendingLockPath} does not match expected lock path ${options.lockPath}`,
    );
  }
  if (pending.lockVersion !== lock.version) {
    throw new SkillUpgradeError(
      `pending lockVersion ${String(pending.lockVersion)} does not match lock version ${lock.version}`,
    );
  }
  validateTimestamp(pending.checkedAt, "pending.checkedAt");
  const rawUpdates = pending.updates;
  if (!Array.isArray(rawUpdates)) {
    throw new SkillUpgradeError("pending must contain an updates array");
  }
  if (pending.notices !== undefined && !Array.isArray(pending.notices)) {
    throw new SkillUpgradeError("pending.notices must be an array when present");
  }
  const seen = new Set<string>();
  const updates: PendingUpdateInfo[] = [];
  for (const update of rawUpdates) {
    if (!isRecord(update)) {
      throw new SkillUpgradeError("pending update must be an object");
    }
    const id = assertString(update.id, "pending update id");
    if (seen.has(id)) {
      throw new SkillUpgradeError(`duplicate pending update id: ${id}`);
    }
    seen.add(id);
    const source = scope.sources[id];
    if (!hasOwn(scope.sources, id) || source === undefined) {
      throw new SkillUpgradeError(`unknown source id in ${scopeName} scope: ${id}`);
    }
    if ((source.mode ?? "update") === "notify") {
      throw new SkillUpgradeError(`pending update ${id} targets a notify-only source`);
    }
    const from = assertString(update.from, `pending update ${id}.from`);
    if (from !== source.pinned) {
      throw new SkillUpgradeError(`pending update ${id}.from ${from} does not match pinned ${source.pinned}`);
    }
    const to = assertPinnedVersion(update.to, source.kind, `pending update ${id}.to`);
    if (!inSeries(to, source.series)) {
      throw new SkillUpgradeError(`pending target ${to} is outside series ${source.series}`);
    }
    if (compareVersions(to, source.pinned) <= 0) {
      throw new SkillUpgradeError(`pending target ${to} is not newer than ${source.pinned}`);
    }
    const updateSkills = assertUniqueStringArray(update.skills, `pending update ${id}.skills`);
    const sourceSkills = [...source.skills].sort();
    if (updateSkills.length !== sourceSkills.length || sourceSkills.some((skill) => !updateSkills.includes(skill))) {
      throw new SkillUpgradeError(`pending update ${id}.skills must match source skills: ${sourceSkills.join(", ")}`);
    }
    const allowedPaths = sourceSkills.map((skill) => `skills/${skill}`);
    if (update.allowedPaths !== undefined) {
      const pendingAllowedPaths = update.allowedPaths;
      if (
        !Array.isArray(pendingAllowedPaths) ||
        pendingAllowedPaths.length !== allowedPaths.length ||
        allowedPaths.some((path, index) => pendingAllowedPaths[index] !== path)
      ) {
        throw new SkillUpgradeError(`pending update ${id}.allowedPaths must match source skills`);
      }
    }
    updates.push({ id, source, from, to, skills: sourceSkills });
  }
  return { scope, scopeName, updates };
}

export function maxSourceTimestamp(sources: Record<string, ScopeSource>): string {
  let best: { ms: number; ts: string } | undefined;
  for (const id of Object.keys(sources).sort()) {
    const source = sources[id];
    if (source === undefined) {
      continue;
    }
    const ts = source.lastUpdatedAt;
    const ms = timestampMs(ts);
    if (best === undefined || ms > best.ms || (ms === best.ms && ts > best.ts)) {
      best = { ms, ts };
    }
  }
  if (best === undefined) {
    throw new SkillUpgradeError("scope must contain at least one source");
  }
  return best.ts;
}

/** Advance the pending updates' pins and timestamps in the lock. */
export function applyPins(
  lock: unknown,
  scopeName: string,
  pending: unknown,
  now: Date | string = new Date(),
  options: { lockPath?: string } = {},
): UpgradeLock {
  validateLockSchema(lock);
  const pendingInfo = validatePending(lock, scopeName, pending, options);
  if (pendingInfo.updates.length === 0) {
    return structuredClone(lock);
  }
  const nowText = validateTimestamp(now instanceof Date ? now.toISOString() : now, "apply-pins timestamp");
  const next = structuredClone(lock);
  const scope = next.scopes[scopeName];
  if (!hasOwn(next.scopes, scopeName) || scope === undefined) {
    throw new SkillUpgradeError(`unknown scope: ${scopeName}`);
  }
  for (const { id, to } of pendingInfo.updates) {
    const source = scope.sources[id];
    if (!hasOwn(scope.sources, id) || source === undefined) {
      throw new SkillUpgradeError(`unknown source id in ${scopeName} scope: ${id}`);
    }
    source.pinned = to;
    source.lastUpdatedAt = nowText;
  }
  scope.lastUpdatedAt = maxSourceTimestamp(scope.sources);
  return canonicalizeLock(next);
}
