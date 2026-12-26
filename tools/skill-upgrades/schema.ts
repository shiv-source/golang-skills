// Validation of golang-lock scopes, sources, and pinned skill prose.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import type { ScopeSource, UpgradeLock } from "./types.ts";
import {
  LOCK_ROOT_KEYS,
  LOCK_SCHEMA_REF,
  LOCK_SCOPE_KEYS,
  LOCK_VERSION,
  MODULE_RE,
  REPO_RE,
  SCOPE_SLUG_RE,
  SOURCE_ID_RE,
  SOURCE_REQUIRED_KEYS,
  UPGRADE_KINDS,
  UPGRADE_MODES,
} from "./constants.ts";
import { SkillUpgradeError } from "./errors.ts";
import { hasOwn, isRecord } from "./utils.ts";
import type { UpgradeMode } from "./types.ts";
import {
  assertExactKeys,
  assertName,
  assertPinnedVersion,
  assertSeries,
  assertString,
  assertUniqueStringArray,
  isUpgradeKind,
  isUpgradeMode,
  timestampMs,
  validateBranch,
  validateIgnore,
  validateSourceUrl,
  validateTimestamp,
} from "./validation.ts";
import { inSeries } from "./version.ts";

function validateSource(sourceId: string, source: unknown, scopeSkills: Set<string>, scopeLabel: string): ScopeSource {
  const label = `${scopeLabel}.sources.${sourceId}`;
  if (!isRecord(source)) {
    throw new SkillUpgradeError(`${label} must be an object`);
  }
  const rawKind = assertString(source.kind, `${label}.kind`);
  if (!isUpgradeKind(rawKind)) {
    throw new SkillUpgradeError(`${label}.kind must be one of: ${UPGRADE_KINDS.join(", ")}`);
  }
  const kind = rawKind;
  const allowedKeys = new Set(SOURCE_REQUIRED_KEYS);
  if (source.mode !== undefined) {
    allowedKeys.add("mode");
  }
  if (source.ignore !== undefined) {
    allowedKeys.add("ignore");
  }
  if (kind === "module") {
    allowedKeys.add("module");
    allowedKeys.add("repo");
  }
  for (const key of Object.keys(source)) {
    if (!allowedKeys.has(key)) {
      throw new SkillUpgradeError(`${label} has unknown key: ${key}`);
    }
  }
  for (const key of SOURCE_REQUIRED_KEYS) {
    if (!hasOwn(source, key)) {
      throw new SkillUpgradeError(`${label} is missing key: ${key}`);
    }
  }
  const name = assertString(source.name, `${label}.name`);
  let modulePath: string | undefined;
  let repo: string | undefined;
  if (kind === "module") {
    if (!hasOwn(source, "module")) {
      throw new SkillUpgradeError(`${label} is missing key: module`);
    }
    modulePath = assertString(source.module, `${label}.module`);
    if (!MODULE_RE.test(modulePath)) {
      throw new SkillUpgradeError(`${label}.module must be a Go module path: ${modulePath}`);
    }
    if (source.repo !== undefined) {
      repo = assertString(source.repo, `${label}.repo`);
      if (!REPO_RE.test(repo)) {
        throw new SkillUpgradeError(`${label}.repo must be an owner/name repository: ${repo}`);
      }
    }
  }
  const series = assertSeries(source.series, kind, `${label}.series`);
  const pinned = assertPinnedVersion(source.pinned, kind, `${label}.pinned`);
  if (!inSeries(pinned, series)) {
    throw new SkillUpgradeError(`${label}.pinned ${pinned} is outside series ${series}`);
  }
  const lastUpdatedAt = validateTimestamp(source.lastUpdatedAt, `${label}.lastUpdatedAt`);
  let mode: UpgradeMode | undefined;
  if (source.mode !== undefined) {
    if (!isUpgradeMode(source.mode)) {
      throw new SkillUpgradeError(`${label}.mode must be one of: ${UPGRADE_MODES.join(", ")}`);
    }
    mode = source.mode;
  }
  const sourceUrl = validateSourceUrl(source.sourceUrl, `${label}.sourceUrl`);
  const skills = assertUniqueStringArray(source.skills, `${label}.skills`);
  skills.forEach((skill, index) => {
    assertName(skill, `${label}.skills[${index}]`);
    if (!scopeSkills.has(skill)) {
      throw new SkillUpgradeError(`${label}: unknown skill ${skill}`);
    }
  });
  let ignore: string[] | undefined;
  if (source.ignore !== undefined) {
    ignore = validateIgnore(source.ignore, `${label}.ignore`);
  }
  const validated: ScopeSource = {
    name,
    kind,
    series,
    pinned,
    lastUpdatedAt,
    sourceUrl,
    skills,
  };
  if (mode !== undefined) {
    validated.mode = mode;
  }
  if (modulePath !== undefined) {
    validated.module = modulePath;
  }
  if (repo !== undefined) {
    validated.repo = repo;
  }
  if (ignore !== undefined) {
    validated.ignore = ignore;
  }
  return validated;
}

function validateScope(
  scopeName: string,
  scope: unknown,
  branches: Set<string>,
  skillOwners: Map<string, string>,
): void {
  const label = `scopes.${scopeName}`;
  if (!SCOPE_SLUG_RE.test(scopeName)) {
    throw new SkillUpgradeError(`scope name must match ${SCOPE_SLUG_RE}: ${scopeName}`);
  }
  if (!isRecord(scope)) {
    throw new SkillUpgradeError(`${label} must be an object`);
  }
  assertExactKeys(scope, LOCK_SCOPE_KEYS, label);
  const branch = validateBranch(scope.branch, `${label}.branch`);
  if (branches.has(branch)) {
    throw new SkillUpgradeError(`scopes must use distinct branches; duplicate ${branch}`);
  }
  branches.add(branch);
  const labels = assertUniqueStringArray(scope.labels, `${label}.labels`);
  labels.forEach((value, index) => assertName(value, `${label}.labels[${index}]`));
  const skills = assertUniqueStringArray(scope.skills, `${label}.skills`);
  skills.forEach((skill, index) => {
    assertName(skill, `${label}.skills[${index}]`);
    if (skillOwners.has(skill)) {
      throw new SkillUpgradeError(
        `scopes must own disjoint skills; ${skill} is in ${skillOwners.get(skill)} and ${scopeName}`,
      );
    }
    skillOwners.set(skill, scopeName);
  });
  const lastUpdatedAt = validateTimestamp(scope.lastUpdatedAt, `${label}.lastUpdatedAt`);
  if (!isRecord(scope.sources) || Object.keys(scope.sources).length === 0) {
    throw new SkillUpgradeError(`${label}.sources must be a non-empty object`);
  }
  const scopeSkills = new Set(skills);
  let maxMs = -Infinity;
  for (const sourceId of Object.keys(scope.sources)) {
    if (!SOURCE_ID_RE.test(sourceId)) {
      throw new SkillUpgradeError(`source id must match ${SOURCE_ID_RE}: ${sourceId}`);
    }
    const source = validateSource(sourceId, scope.sources[sourceId], scopeSkills, label);
    maxMs = Math.max(maxMs, timestampMs(source.lastUpdatedAt));
  }
  if (timestampMs(lastUpdatedAt) !== maxMs) {
    throw new SkillUpgradeError(`${label}.lastUpdatedAt must equal the maximum source lastUpdatedAt`);
  }
}

/** Validate the static `golang-lock.json` schema, invariants, and cross-field rules. */
export function validateLockSchema(lock: unknown): asserts lock is UpgradeLock {
  if (!isRecord(lock)) {
    throw new SkillUpgradeError("lock must be a JSON object");
  }
  assertExactKeys(lock, LOCK_ROOT_KEYS, "lock");
  if (lock.$schema !== LOCK_SCHEMA_REF) {
    throw new SkillUpgradeError(`lock.$schema must be ${LOCK_SCHEMA_REF}`);
  }
  if (lock.version !== LOCK_VERSION) {
    throw new SkillUpgradeError(`lock.version must be ${LOCK_VERSION}`);
  }
  if (!isRecord(lock.scopes) || Object.keys(lock.scopes).length === 0) {
    throw new SkillUpgradeError("lock.scopes must be a non-empty object");
  }
  const branches = new Set<string>();
  const skillOwners = new Map<string, string>();
  for (const scopeName of Object.keys(lock.scopes)) {
    validateScope(scopeName, lock.scopes[scopeName], branches, skillOwners);
  }
}

export function skillDirContains(root: string, skill: string, needle: string): boolean {
  const skillDir = join(root, "skills", skill);
  if (!existsSync(skillDir)) {
    return false;
  }
  const stack = [skillDir];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) {
      break;
    }
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const entryPath = join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(entryPath);
      } else if (entry.isFile()) {
        if (readFileSync(entryPath, "utf8").includes(needle)) {
          return true;
        }
      }
    }
  }
  return false;
}

/** Validate the lock and, when `root` is given, check that skill prose contains pinned versions. */
export function validateLock(lock: unknown, root?: string): asserts lock is UpgradeLock {
  validateLockSchema(lock);
  if (root === undefined) {
    return;
  }
  for (const [scopeName, scope] of Object.entries(lock.scopes)) {
    for (const [sourceId, source] of Object.entries(scope.sources)) {
      for (const skill of source.skills) {
        if (!skillDirContains(root, skill, source.pinned)) {
          throw new SkillUpgradeError(
            `${scopeName}.${sourceId}: skills/${skill} does not contain pinned version ${source.pinned}; update the lock or skill prose`,
          );
        }
      }
    }
  }
}
