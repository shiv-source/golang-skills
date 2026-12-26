// Primitive field validators and timestamp parsing for the skill-upgrade lock.

import type { JsonRecord, UpgradeKind, UpgradeMode } from "./types.ts";
import {
  BRANCH_RE,
  CONTROL_CHAR_RE,
  GO_VERSION_RE,
  ISO_UTC_RE,
  MODULE_VERSION_RE,
  SAFE_NAME_RE,
  UPGRADE_KINDS,
  UPGRADE_MODES,
  SOURCE_URL_HOSTS,
} from "./constants.ts";
import { SkillUpgradeError } from "./errors.ts";
import { hasOwn } from "./utils.ts";
import { isStableVersion } from "./version.ts";

export function assertString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new SkillUpgradeError(`${label} must be a non-empty string`);
  }
  if (CONTROL_CHAR_RE.test(value)) {
    throw new SkillUpgradeError(`${label} must not contain control characters`);
  }
  return value;
}

/** Narrow a non-empty string to the lock's allowed source kind. */
export function isUpgradeKind(value: unknown): value is UpgradeKind {
  return typeof value === "string" && UPGRADE_KINDS.some((kind) => kind === value);
}

/** Narrow a non-empty string to the lock's allowed mode. */
export function isUpgradeMode(value: unknown): value is UpgradeMode {
  return typeof value === "string" && UPGRADE_MODES.some((mode) => mode === value);
}

function assertStringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value)) {
    throw new SkillUpgradeError(`${label} must be an array of non-empty strings`);
  }
  const items: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || item.trim() === "") {
      throw new SkillUpgradeError(`${label} must be an array of non-empty strings`);
    }
    items.push(item);
  }
  for (const item of items) {
    if (CONTROL_CHAR_RE.test(item)) {
      throw new SkillUpgradeError(`${label} must not contain control characters`);
    }
  }
  return items;
}

export function assertUniqueStringArray(
  value: unknown,
  label: string,
  { allowEmpty = false }: { allowEmpty?: boolean } = {},
): string[] {
  const items = assertStringArray(value, label);
  if (!allowEmpty && items.length === 0) {
    throw new SkillUpgradeError(`${label} must not be empty`);
  }
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item)) {
      throw new SkillUpgradeError(`${label} must not contain duplicates: ${item}`);
    }
    seen.add(item);
  }
  return items;
}

export function assertName(value: unknown, label: string): string {
  const name = assertString(value, label);
  if (!SAFE_NAME_RE.test(name)) {
    throw new SkillUpgradeError(`${label} must be a safe name matching ${SAFE_NAME_RE}: ${name}`);
  }
  return name;
}

export function assertExactKeys(record: JsonRecord, expectedKeys: readonly string[], label: string): void {
  const expected = new Set(expectedKeys);
  const unknown = Object.keys(record)
    .filter((key) => !expected.has(key))
    .sort();
  if (unknown.length > 0) {
    throw new SkillUpgradeError(`${label} has unknown key(s): ${unknown.join(", ")}`);
  }
  const missing = expectedKeys.filter((key) => !hasOwn(record, key));
  if (missing.length > 0) {
    throw new SkillUpgradeError(`${label} is missing key(s): ${[...missing].sort().join(", ")}`);
  }
}

export function validateBranch(value: unknown, label: string): string {
  const branch = assertString(value, label);
  if (
    !BRANCH_RE.test(branch) ||
    branch.startsWith("-") ||
    branch.includes("..") ||
    branch.includes("//") ||
    branch.endsWith("/") ||
    branch.endsWith(".") ||
    branch.endsWith(".lock") ||
    branch.includes("@{")
  ) {
    throw new SkillUpgradeError(`${label} must be a safe git branch name: ${branch}`);
  }
  return branch;
}

export function validateTimestamp(value: unknown, label: string): string {
  const text = assertString(value, label);
  const match = ISO_UTC_RE.exec(text);
  if (!match) {
    throw new SkillUpgradeError(`${label} must be an ISO-8601 UTC timestamp (YYYY-MM-DDTHH:MM:SS(.sss)?Z): ${text}`);
  }
  const [, year, month, day, hour, minute, second, fraction] = match;
  const parsed = new Date(
    Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
      fraction ? Number(fraction) : 0,
    ),
  );
  if (
    parsed.getUTCFullYear() !== Number(year) ||
    parsed.getUTCMonth() !== Number(month) - 1 ||
    parsed.getUTCDate() !== Number(day) ||
    parsed.getUTCHours() !== Number(hour) ||
    parsed.getUTCMinutes() !== Number(minute) ||
    parsed.getUTCSeconds() !== Number(second)
  ) {
    throw new SkillUpgradeError(`${label} must be a valid calendar timestamp: ${text}`);
  }
  return text;
}

export function timestampMs(value: string): number {
  return Date.parse(value);
}

export function assertSeries(value: unknown, kind: string, label: string): string {
  const series = assertString(value, label);
  const pattern = kind === "go" ? GO_VERSION_RE : MODULE_VERSION_RE;
  if (!pattern.test(series)) {
    throw new SkillUpgradeError(
      `${label} must be a stable ${kind === "go" ? "Go" : "v-prefixed module"} version series: ${series}`,
    );
  }
  return series;
}

export function assertPinnedVersion(value: unknown, kind: string, label: string): string {
  const version = assertString(value, label);
  const pattern = kind === "go" ? GO_VERSION_RE : MODULE_VERSION_RE;
  if (!pattern.test(version)) {
    throw new SkillUpgradeError(
      `${label} must be a stable ${kind === "go" ? "Go" : "v-prefixed module"} version: ${version}`,
    );
  }
  return version;
}

export function validateSourceUrl(value: unknown, label: string): string {
  const text = assertString(value, label);
  if (/\s/.test(text)) {
    throw new SkillUpgradeError(`${label} must not contain whitespace: ${text}`);
  }
  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    throw new SkillUpgradeError(`${label} must be an https URL: ${text}`);
  }
  if (parsed.protocol !== "https:") {
    throw new SkillUpgradeError(`${label} must use https: ${text}`);
  }
  if (parsed.username || parsed.password) {
    throw new SkillUpgradeError(`${label} must not include userinfo: ${text}`);
  }
  if (!SOURCE_URL_HOSTS.has(parsed.hostname)) {
    throw new SkillUpgradeError(`${label} host must be one of ${[...SOURCE_URL_HOSTS].join(", ")}: ${text}`);
  }
  return text;
}

export function validateIgnore(ignore: unknown, label: string): string[] {
  const entries = assertUniqueStringArray(ignore, label, { allowEmpty: true });
  const normalized = new Set<string>();
  entries.forEach((entry, index) => {
    const entryLabel = `${label}[${index}]`;
    if (!isStableVersion(assertString(entry, entryLabel))) {
      throw new SkillUpgradeError(`${entryLabel} must be a stable version: ${entry}`);
    }
    const key = entry.replace(/^go/, "").replace(/^v/, "");
    if (normalized.has(key)) {
      throw new SkillUpgradeError(`${label} must not contain duplicate versions: ${entry}`);
    }
    normalized.add(key);
  });
  return entries;
}
