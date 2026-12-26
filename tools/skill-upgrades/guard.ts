// Patch and candidate-lock guards for automated skill-upgrade PRs.

import { existsSync, realpathSync } from "node:fs";
import { join, sep } from "node:path";

import type { NameStatusEntry, UpgradeLock } from "./types.ts";
import { REPO_ROOT } from "./constants.ts";
import { SkillUpgradeError } from "./errors.ts";
import { canonicalizeLock } from "./lock.ts";
import type { PendingInfo } from "./pending.ts";
import { maxSourceTimestamp, validatePending } from "./pending.ts";
import { skillDirContains, validateLockSchema } from "./schema.ts";
import { timestampMs } from "./validation.ts";
import { hasOwn, isRecord } from "./utils.ts";

/** Parse `git diff --name-status` output, including tab-separated rename/copy rows. */
export function parseNameStatus(text: string): NameStatusEntry[] {
  const entries: NameStatusEntry[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (line === "") {
      continue;
    }
    const [status, first, second] = line.split("\t");
    if (status === undefined || first === undefined || status === "") {
      throw new SkillUpgradeError(`invalid name-status line: ${rawLine}`);
    }
    if (status.startsWith("R") || status.startsWith("C")) {
      if (second === undefined) {
        throw new SkillUpgradeError(`invalid name-status line: ${rawLine}`);
      }
      entries.push({ status, from: first, path: second });
    } else {
      entries.push({ status, path: first });
    }
  }
  return entries;
}

function readChangeEntry(value: unknown): { status: unknown; path: unknown } {
  if (!isRecord(value)) {
    throw new SkillUpgradeError("guard: change entry must be an object");
  }
  return { status: value.status, path: value.path };
}

function isUnsafePath(path: string): boolean {
  if (path.startsWith("/") || path.includes("\\") || path.includes("\0")) {
    return true;
  }
  return path.split("/").some((segment) => segment === "" || segment === "." || segment === "..");
}

function realpathInside(rootReal: string, target: string): boolean {
  if (!existsSync(target)) {
    return false;
  }
  const targetReal = realpathSync(target);
  return targetReal.startsWith(`${rootReal}${sep}`);
}

function checkSkillPath(root: string, rootReal: string, path: string, ownedPrefix: string): void {
  const absolute = join(root, ...path.split("/"));
  if (!realpathInside(rootReal, absolute)) {
    throw new SkillUpgradeError(`guard: symlink escape or missing file: ${path}`);
  }
  const skillDir = join(root, ownedPrefix.slice(0, -1));
  if (!realpathInside(realpathSync(skillDir), absolute)) {
    throw new SkillUpgradeError(`guard: symlink escape inside skill directory: ${path}`);
  }
}

/** Recursively compare parsed JSON values. */
export function deepEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) {
    return true;
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) {
      return false;
    }
    return left.every((item, index) => deepEqual(item, right[index]));
  }
  if (isRecord(left) && isRecord(right)) {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) {
      return false;
    }
    return leftKeys.every(
      (key) => Object.prototype.hasOwnProperty.call(right, key) && deepEqual(left[key], right[key]),
    );
  }
  return false;
}

function validateClaimedScopeLock(
  baseLock: UpgradeLock,
  candidateLock: UpgradeLock,
  scopeName: string,
  pendingInfo: PendingInfo,
): void {
  const base = canonicalizeLock(baseLock);
  const candidate = canonicalizeLock(candidateLock);
  const baseScopeNames = Object.keys(base.scopes).sort();
  const candidateScopeNames = Object.keys(candidate.scopes).sort();
  if (!deepEqual(baseScopeNames, candidateScopeNames)) {
    throw new SkillUpgradeError("guard: lock scopes do not match the base lock");
  }
  for (const name of baseScopeNames) {
    if (name === scopeName) {
      continue;
    }
    if (!deepEqual(base.scopes[name], candidate.scopes[name])) {
      throw new SkillUpgradeError(`guard: scope ${name} must not change in a ${scopeName} update`);
    }
  }
  const baseScope = base.scopes[scopeName];
  const candidateScope = candidate.scopes[scopeName];
  if (baseScope === undefined || candidateScope === undefined) {
    throw new SkillUpgradeError("guard: lock scopes do not match the base lock");
  }
  if (
    !deepEqual(
      { branch: baseScope.branch, labels: baseScope.labels, skills: baseScope.skills },
      { branch: candidateScope.branch, labels: candidateScope.labels, skills: candidateScope.skills },
    )
  ) {
    throw new SkillUpgradeError(`guard: scope ${scopeName} metadata must not change`);
  }
  const baseSourceIds = Object.keys(baseScope.sources).sort();
  const candidateSourceIds = Object.keys(candidateScope.sources).sort();
  if (!deepEqual(baseSourceIds, candidateSourceIds)) {
    throw new SkillUpgradeError(`guard: scope ${scopeName} sources must not be added or removed`);
  }
  const updatesById = new Map(pendingInfo.updates.map((update) => [update.id, update]));
  let changedTimestamp: string | undefined;
  for (const id of baseSourceIds) {
    const baseSource = baseScope.sources[id];
    const candidateSource = candidateScope.sources[id];
    if (baseSource === undefined || candidateSource === undefined) {
      throw new SkillUpgradeError(`guard: scope ${scopeName} sources must not be added or removed`);
    }
    const update = updatesById.get(id);
    if (!update) {
      if (!deepEqual(baseSource, candidateSource)) {
        throw new SkillUpgradeError(`guard: source ${scopeName}.${id} must not change`);
      }
      continue;
    }
    const { pinned: basePinned, lastUpdatedAt: baseUpdatedAt, ...baseRest } = baseSource;
    const { pinned: candidatePinned, lastUpdatedAt: candidateUpdatedAt, ...candidateRest } = candidateSource;
    if (!deepEqual(baseRest, candidateRest)) {
      throw new SkillUpgradeError(`guard: source ${id} changed fields other than pinned/lastUpdatedAt`);
    }
    if (basePinned !== update.from || candidatePinned !== update.to) {
      throw new SkillUpgradeError(`guard: source ${id} pin must advance from ${update.from} to ${update.to}`);
    }
    if (timestampMs(candidateUpdatedAt) < timestampMs(baseUpdatedAt)) {
      throw new SkillUpgradeError(`guard: source ${id} lastUpdatedAt must not move backwards`);
    }
    if (changedTimestamp === undefined) {
      changedTimestamp = candidateUpdatedAt;
    } else if (changedTimestamp !== candidateUpdatedAt) {
      throw new SkillUpgradeError("guard: updated sources must share one publish timestamp");
    }
  }
  if (timestampMs(candidateScope.lastUpdatedAt) !== timestampMs(maxSourceTimestamp(candidateScope.sources))) {
    throw new SkillUpgradeError(`guard: scope ${scopeName} lastUpdatedAt must equal the maximum source timestamp`);
  }
}

function validateScopePins(lock: UpgradeLock, scopeName: string, root: string): void {
  const scope = lock.scopes[scopeName];
  if (scope === undefined) {
    throw new SkillUpgradeError(`guard: unknown scope: ${scopeName}`);
  }
  for (const [sourceId, source] of Object.entries(scope.sources)) {
    for (const skill of source.skills) {
      if (!skillDirContains(root, skill, source.pinned)) {
        throw new SkillUpgradeError(
          `guard: ${scopeName}.${sourceId}: skills/${skill} does not contain pinned version ${source.pinned}`,
        );
      }
    }
  }
}

/** Options shared by the guard commands. */
interface GuardOptions {
  baseLock?: unknown;
  root?: string;
  lockPath?: string;
}

/** Guard a publisher candidate lock and its changed paths. */
export function guardChanges(
  candidateLock: unknown,
  scopeName: string,
  pending: unknown,
  changes: unknown,
  options: GuardOptions = {},
): void {
  validateLockSchema(candidateLock);
  const baseLockInput = options.baseLock ?? candidateLock;
  let baseLock: UpgradeLock;
  if (baseLockInput === candidateLock) {
    baseLock = candidateLock;
  } else {
    validateLockSchema(baseLockInput);
    baseLock = baseLockInput;
  }
  if (!hasOwn(candidateLock.scopes, scopeName)) {
    throw new SkillUpgradeError(`guard: unknown scope: ${scopeName}`);
  }
  const root = options.root ?? REPO_ROOT;
  const lockPath = options.lockPath;
  if (lockPath !== undefined && isUnsafePath(lockPath)) {
    throw new SkillUpgradeError(`guard: unsafe lock path: ${lockPath}`);
  }
  if (!Array.isArray(changes)) {
    throw new SkillUpgradeError("changes must be an array");
  }
  const changeList: unknown[] = changes;
  const pendingInfo = validatePending(baseLock, scopeName, pending, { lockPath });
  validateClaimedScopeLock(baseLock, candidateLock, scopeName, pendingInfo);
  const rootReal = realpathSync(root);
  if (lockPath !== undefined) {
    const lockAbsolute = join(root, ...lockPath.split("/"));
    if (!realpathInside(rootReal, lockAbsolute)) {
      throw new SkillUpgradeError(`guard: missing or unsafe lock file: ${lockPath}`);
    }
  }
  const allowedSkills = new Set<string>();
  for (const { source } of pendingInfo.updates) {
    for (const skill of source.skills) {
      allowedSkills.add(skill);
    }
  }
  const owned = [...allowedSkills].sort().map((skill) => `skills/${skill}/`);
  const lockChanged = !deepEqual(canonicalizeLock(candidateLock), canonicalizeLock(baseLock));
  let lockChangeListed = false;
  for (const rawChange of changeList) {
    const change = readChangeEntry(rawChange);
    const path = change.path;
    if (typeof path !== "string" || isUnsafePath(path)) {
      throw new SkillUpgradeError(`guard: path traversal or unsafe path: ${String(path)}`);
    }
    if (change.status !== "M") {
      throw new SkillUpgradeError(`guard: only modifications are allowed, got ${String(change.status)} for ${path}`);
    }
    if (lockPath && path === lockPath) {
      lockChangeListed = true;
      continue;
    }
    const ownedPrefix = owned.find((prefix) => path.startsWith(prefix));
    if (!ownedPrefix) {
      throw new SkillUpgradeError(`guard: ${path} is outside owned skills`);
    }
    checkSkillPath(root, rootReal, path, ownedPrefix);
  }
  if (lockChanged && !lockChangeListed) {
    throw new SkillUpgradeError("guard: lock change is not listed in changed paths");
  }
  for (const { id, source, to } of pendingInfo.updates) {
    for (const skill of source.skills) {
      if (!skillDirContains(root, skill, to)) {
        throw new SkillUpgradeError(`guard: target version ${to} for ${id} not found in skills/${skill}`);
      }
    }
  }
  validateScopePins(candidateLock, scopeName, root);
}

/** Guard the untrusted model patch against the trusted base lock before any other tooling runs. */
export function guardPatch(
  baseLock: unknown,
  scopeName: string,
  pending: unknown,
  changes: unknown,
  options: GuardOptions = {},
): void {
  validateLockSchema(baseLock);
  if (!hasOwn(baseLock.scopes, scopeName)) {
    throw new SkillUpgradeError(`guard: unknown scope: ${scopeName}`);
  }
  const root = options.root ?? REPO_ROOT;
  const lockPath = options.lockPath;
  if (typeof lockPath !== "string" || lockPath.trim() === "") {
    throw new SkillUpgradeError("guard-patch requires a lock path");
  }
  if (isUnsafePath(lockPath)) {
    throw new SkillUpgradeError(`guard: unsafe lock path: ${lockPath}`);
  }
  if (!Array.isArray(changes)) {
    throw new SkillUpgradeError("changes must be an array");
  }
  const changeList: unknown[] = changes;
  const pendingInfo = validatePending(baseLock, scopeName, pending, { lockPath });
  const rootReal = realpathSync(root);
  const allowedSkills = new Set<string>();
  for (const { source } of pendingInfo.updates) {
    for (const skill of source.skills) {
      allowedSkills.add(skill);
    }
  }
  const owned = [...allowedSkills].sort().map((skill) => `skills/${skill}/`);
  for (const rawChange of changeList) {
    const change = readChangeEntry(rawChange);
    const path = change.path;
    if (typeof path !== "string" || isUnsafePath(path)) {
      throw new SkillUpgradeError(`guard: path traversal or unsafe path: ${String(path)}`);
    }
    if (change.status !== "M") {
      throw new SkillUpgradeError(`guard: only modifications are allowed, got ${String(change.status)} for ${path}`);
    }
    const ownedPrefix = owned.find((prefix) => path.startsWith(prefix));
    if (!ownedPrefix) {
      throw new SkillUpgradeError(
        `guard: ${path} is outside owned skills for the pending updates (lock and tooling edits are rejected)`,
      );
    }
    checkSkillPath(root, rootReal, path, ownedPrefix);
  }
}
