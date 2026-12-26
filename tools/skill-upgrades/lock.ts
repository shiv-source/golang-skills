// Canonical lock serialization and legacy-config migration.

import type { JsonRecord, ScopeSource, UpgradeLock, UpgradeScope } from "./types.ts";
import { LEGACY_CONFIG_KEYS, LEGACY_SOURCE_KEYS, LOCK_SCHEMA_REF, LOCK_VERSION } from "./constants.ts";
import { SkillUpgradeError } from "./errors.ts";
import { validateLockSchema } from "./schema.ts";
import { assertString, validateTimestamp } from "./validation.ts";
import { hasOwn, isRecord, readJson } from "./utils.ts";

const LEGACY_CONFIG_KEY_SET = new Set(LEGACY_CONFIG_KEYS);
const LEGACY_SOURCE_KEY_SET = new Set(LEGACY_SOURCE_KEYS);

/** Read and parse a JSON lock or pending file without validating its shape. */
export function loadLock(path: string): unknown {
  return readJson(path, path);
}

function canonicalizeSource(source: ScopeSource): ScopeSource {
  // Property order matches the canonical lock serialization order.
  return {
    name: source.name,
    kind: source.kind,
    ...(source.kind === "module"
      ? {
          ...(source.module === undefined ? {} : { module: source.module }),
          ...(source.repo === undefined ? {} : { repo: source.repo }),
        }
      : {}),
    series: source.series,
    pinned: source.pinned,
    lastUpdatedAt: source.lastUpdatedAt,
    ...(source.mode !== undefined && source.mode !== "update" ? { mode: source.mode } : {}),
    sourceUrl: source.sourceUrl,
    skills: [...source.skills].sort(),
    ...(source.ignore !== undefined && source.ignore.length > 0 ? { ignore: [...source.ignore].sort() } : {}),
  };
}

/** Return the lock with sorted scopes, sources, labels, skills, and ignore lists. */
export function canonicalizeLock(lock: UpgradeLock): UpgradeLock {
  const scopes: Record<string, UpgradeScope> = {};
  for (const scopeName of Object.keys(lock.scopes).sort()) {
    const scope = lock.scopes[scopeName];
    if (scope === undefined) {
      throw new SkillUpgradeError(`missing scope: ${scopeName}`);
    }
    const sources: Record<string, ScopeSource> = {};
    for (const sourceId of Object.keys(scope.sources).sort()) {
      const source = scope.sources[sourceId];
      if (source === undefined) {
        throw new SkillUpgradeError(`missing source: ${scopeName}.${sourceId}`);
      }
      sources[sourceId] = canonicalizeSource(source);
    }
    scopes[scopeName] = {
      branch: scope.branch,
      labels: [...scope.labels].sort(),
      skills: [...scope.skills].sort(),
      lastUpdatedAt: scope.lastUpdatedAt,
      sources,
    };
  }
  return {
    $schema: lock.$schema,
    version: lock.version,
    scopes,
  };
}

/** Serialize the canonical lock with two-space indentation and a trailing newline. */
export function serializeLock(lock: UpgradeLock): string {
  return `${JSON.stringify(canonicalizeLock(lock), null, 2)}\n`;
}

/** Convert legacy per-scope configs into a canonical versioned lock. */
export function createLockFromLegacyConfigs(configs: unknown, timestamp: unknown): UpgradeLock {
  const migratedAt = validateTimestamp(timestamp, "migration timestamp");
  if (!Array.isArray(configs) || configs.length === 0) {
    throw new SkillUpgradeError("legacy configs must be a non-empty array");
  }
  const scopes: Record<string, JsonRecord> = {};
  configs.forEach((config: unknown, index: number) => {
    const label = `legacyConfigs[${index}]`;
    if (!isRecord(config)) {
      throw new SkillUpgradeError(`${label} must be an object`);
    }
    for (const key of Object.keys(config)) {
      if (!LEGACY_CONFIG_KEY_SET.has(key)) {
        throw new SkillUpgradeError(`${label} has unknown key: ${key}`);
      }
    }
    for (const key of LEGACY_CONFIG_KEYS) {
      if (!hasOwn(config, key)) {
        throw new SkillUpgradeError(`${label} is missing key: ${key}`);
      }
    }
    const scopeName = assertString(config.scope, `${label}.scope`);
    if (hasOwn(scopes, scopeName)) {
      throw new SkillUpgradeError(`duplicate legacy scope: ${scopeName}`);
    }
    const rawSources = config.sources;
    if (!Array.isArray(rawSources) || rawSources.length === 0) {
      throw new SkillUpgradeError(`${label}.sources must be a non-empty array`);
    }
    const sources: Record<string, JsonRecord> = {};
    rawSources.forEach((source, sourceIndex) => {
      const sourceLabel = `${label}.sources[${sourceIndex}]`;
      if (!isRecord(source)) {
        throw new SkillUpgradeError(`${sourceLabel} must be an object`);
      }
      for (const key of Object.keys(source)) {
        if (!LEGACY_SOURCE_KEY_SET.has(key)) {
          throw new SkillUpgradeError(`${sourceLabel} has unknown key: ${key}`);
        }
      }
      const id = assertString(source.id, `${sourceLabel}.id`);
      if (hasOwn(sources, id)) {
        throw new SkillUpgradeError(`${label} has duplicate source id: ${id}`);
      }
      const converted: JsonRecord = { ...source, lastUpdatedAt: migratedAt };
      delete converted.id;
      sources[id] = converted;
    });
    scopes[scopeName] = {
      branch: config.branch,
      labels: config.labels,
      skills: config.skills,
      lastUpdatedAt: migratedAt,
      sources,
    };
  });
  const lock: JsonRecord = { $schema: LOCK_SCHEMA_REF, version: LOCK_VERSION, scopes };
  validateLockSchema(lock);
  return canonicalizeLock(lock);
}
