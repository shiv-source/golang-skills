// Validation and derived state for `skills-lock.json` (vendored-skill refresh).

import { resolve } from "node:path";

import type { JsonRecord, RefreshLockState } from "./types.ts";
import { RefreshError } from "./errors.ts";
import { assertNonEmptyString, compareUtf8, isRecord, parseJson, readText } from "./utils.ts";

export const LOCK_REL = "skills-lock.json";
export const SKILLS_DIR_REL = ".agents/skills/";

const LOCK_VERSION = 2;
const LOCK_TOP_LEVEL_KEYS = new Set(["version", "skills"]);
const ENTRY_FIELDS = ["source", "sourceType", "commit", "ref", "skillPath", "computedHash"];
const ENTRY_FIELD_SET = new Set(ENTRY_FIELDS);
const HEX40_RE = /^[0-9a-f]{40}$/;
const SKILL_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const SOURCE_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const SOURCE_TYPE_RE = /^[A-Za-z0-9_-]+$/;

/** Validate a full 40-hex commit SHA and return it. */
export function validateSha(value: unknown, label: string): string {
  if (typeof value !== "string" || !HEX40_RE.test(value)) {
    throw new RefreshError(`${label} must be a full 40-hex commit SHA`);
  }
  return value;
}

/** Throw when two commits are equal. */
export function assertChanged(previous: string, next: string, message: string): void {
  if (previous === next) {
    throw new RefreshError(message);
  }
}

/** Read and parse `<root>/skills-lock.json` without validating its shape. */
export function loadLock(root: string): unknown {
  return parseJson(readText(resolve(root, LOCK_REL), LOCK_REL), LOCK_REL);
}

/** Validate the lock envelope and return its unvalidated `skills` map. */
export function lockEntries(lock: unknown): JsonRecord {
  if (!isRecord(lock)) {
    throw new RefreshError(`${LOCK_REL} must be a JSON object`);
  }
  if (lock.version !== LOCK_VERSION) {
    throw new RefreshError(`${LOCK_REL} version must be ${LOCK_VERSION}`);
  }
  const extraTopLevel = Object.keys(lock)
    .filter((key) => !LOCK_TOP_LEVEL_KEYS.has(key))
    .sort();
  if (extraTopLevel.length > 0) {
    throw new RefreshError(`${LOCK_REL} unexpected top-level keys: ${extraTopLevel.join(", ")}`);
  }
  if (!isRecord(lock.skills)) {
    throw new RefreshError(`${LOCK_REL} must contain a skills object`);
  }
  return lock.skills;
}

function skillNames(entries: JsonRecord): string[] {
  const names = Object.keys(entries);
  if (names.length === 0) {
    throw new RefreshError(`${LOCK_REL} must list at least one vendored skill`);
  }
  for (const name of names) {
    if (!SKILL_NAME_RE.test(name)) {
      throw new RefreshError(`${LOCK_REL} contains an unsafe skill name: ${JSON.stringify(name)}`);
    }
  }
  return names;
}

function skillCommit(entries: JsonRecord, name: string): string {
  const entry = entries[name];
  if (!isRecord(entry)) {
    throw new RefreshError(`${LOCK_REL} entry for '${name}' must be an object`);
  }
  return validateSha(entry.commit, `${LOCK_REL} '${name}' commit`);
}

function singleCommit(commits: string[]): string {
  const unique = new Set(commits);
  if (unique.size !== 1) {
    throw new RefreshError(`${LOCK_REL} entries must all pin the same commit`);
  }
  const [only] = unique;
  if (only === undefined) {
    throw new RefreshError(`${LOCK_REL} entries must all pin the same commit`);
  }
  return only;
}

function assertEntryFields(name: string, entry: JsonRecord): void {
  const missing = ENTRY_FIELDS.filter((field) => !Object.hasOwn(entry, field));
  const extra = Object.keys(entry).filter((field) => !ENTRY_FIELD_SET.has(field));
  if (missing.length === 0 && extra.length === 0) {
    return;
  }
  const details: string[] = [];
  if (missing.length > 0) {
    details.push(`missing: ${missing.join(", ")}`);
  }
  if (extra.length > 0) {
    details.push(`unexpected: ${extra.join(", ")}`);
  }
  throw new RefreshError(`${LOCK_REL} entry for '${name}' has invalid fields (${details.join("; ")})`);
}

function assertEntryMetadata(name: string, entry: JsonRecord, commit: string): void {
  const label = `${LOCK_REL} '${name}'`;
  const source = entry.source;
  assertNonEmptyString(source, `${label} source`);
  if (!SOURCE_RE.test(source)) {
    throw new RefreshError(`${label} source must be a safe owner/repo string`);
  }
  const sourceType = entry.sourceType;
  assertNonEmptyString(sourceType, `${label} sourceType`);
  if (!SOURCE_TYPE_RE.test(sourceType)) {
    throw new RefreshError(`${label} sourceType must be a safe string`);
  }
  const skillPath = entry.skillPath;
  assertNonEmptyString(skillPath, `${label} skillPath`);
  const ref = entry.ref;
  assertNonEmptyString(ref, `${label} ref`);
  if (ref !== commit) {
    throw new RefreshError(`${label} ref must equal commit`);
  }
}

function compareSources(
  left: { source: string; sourceType: string },
  right: { source: string; sourceType: string },
): number {
  return compareUtf8(left.source, right.source) || compareUtf8(left.sourceType, right.sourceType);
}

function uniqueSources(entries: JsonRecord, names: string[]): RefreshLockState["sources"] {
  const byKey = new Map<string, { source: string; sourceType: string }>();
  for (const name of names) {
    const entry = entries[name];
    if (!isRecord(entry)) {
      throw new RefreshError(`${LOCK_REL} entry for '${name}' must be an object`);
    }
    const source = entry.source;
    const sourceType = entry.sourceType;
    assertNonEmptyString(source, `${LOCK_REL} '${name}' source`);
    assertNonEmptyString(sourceType, `${LOCK_REL} '${name}' sourceType`);
    byKey.set(JSON.stringify([sourceType, source]), { source, sourceType });
  }
  return [...byKey.values()].sort(compareSources);
}

function summarizeEntries(entries: JsonRecord): RefreshLockState {
  const skills = skillNames(entries);
  const commit = singleCommit(skills.map((name) => skillCommit(entries, name)));
  for (const name of skills) {
    const entry = entries[name];
    if (!isRecord(entry)) {
      throw new RefreshError(`${LOCK_REL} entry for '${name}' must be an object`);
    }
    assertEntryFields(name, entry);
    assertEntryMetadata(name, entry, commit);
  }
  const sources = uniqueSources(entries, skills);
  return { commit, skills: skills.sort(), sources };
}

/** Validate a parsed `skills-lock.json` and return its derived shared commit and skills. */
export function lockState(lock: unknown): RefreshLockState {
  return summarizeEntries(lockEntries(lock));
}

/** Return the single commit shared by every vendored-skill lock entry. */
export function sharedCommit(lock: unknown): string {
  return lockState(lock).commit;
}
