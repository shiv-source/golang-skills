#!/usr/bin/env node
// Detect same-line upstream releases, validate the versioned lock, apply pins,
// and guard the paths an automated skill-upgrade PR may change.

import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, "..");
const GO_RELEASES_URL = "https://go.dev/dl/?mode=json&include=all";
const PROXY_BASE = "https://proxy.golang.org";
const GITHUB_RELEASES_BASE = "https://api.github.com/repos";
const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_RETRIES = 2;
const DEFAULT_RETRY_DELAY_MS = 1_000;
const FETCH_CONCURRENCY = 4;
const LOCK_SCHEMA_REF = "./schema/golang-lock.schema.json";
const LOCK_VERSION = "1.0.0";
const LOCK_ROOT_KEYS = ["$schema", "version", "scopes"];
const LOCK_SCOPE_KEYS = ["branch", "labels", "skills", "lastUpdatedAt", "sources"];
const LEGACY_CONFIG_KEYS = ["scope", "branch", "labels", "skills", "sources"];
const LEGACY_SOURCE_KEYS = [
  "id",
  "name",
  "kind",
  "series",
  "pinned",
  "sourceUrl",
  "skills",
  "module",
  "repo",
  "mode",
  "ignore",
];
const LOCK_SCOPE_KEY_SET = new Set(LOCK_SCOPE_KEYS);
const LOCK_ROOT_KEY_SET = new Set(LOCK_ROOT_KEYS);
const LEGACY_CONFIG_KEY_SET = new Set(LEGACY_CONFIG_KEYS);
const LEGACY_SOURCE_KEY_SET = new Set(LEGACY_SOURCE_KEYS);
const SOURCE_REQUIRED_KEYS = ["name", "kind", "series", "pinned", "lastUpdatedAt", "sourceUrl", "skills"];
const MODES = new Set(["update", "notify"]);
const KINDS = new Set(["go", "module"]);
const SOURCE_URL_HOSTS = new Set(["go.dev", "github.com", "raw.githubusercontent.com", "pkg.go.dev"]);
const SAFE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const BRANCH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
const SCOPE_SLUG_RE = /^[a-z][a-z0-9-]*$/;
const SOURCE_ID_RE = /^[a-z0-9][a-z0-9.-]*$/;
const REPO_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MODULE_RE = /^[A-Za-z0-9][A-Za-z0-9._~-]*(?:\/[A-Za-z0-9][A-Za-z0-9._~-]*)*$/;
const GO_VERSION_RE = /^\d+(?:\.\d+)*$/;
const MODULE_VERSION_RE = /^v\d+(?:\.\d+)*$/;
const ISO_UTC_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{3}))?Z$/;
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;
const USAGE = [
  "usage: node scripts/skill-upgrades.mjs <command> [options]",
  "  validate --lock <path> [--root <dir>]",
  "  detect --lock <path> --scope <name> [--out <file>] [--root <dir>]",
  "  apply-pins --lock <path> --scope <name> --pending <file> [--root <dir>]",
  "  guard --lock <path> --scope <name> --pending <file> --changed <file> [--base-lock <file>] [--root <dir>]",
  "  guard-patch --lock <path> --lock-path <path> --scope <name> --pending <file> --changed <file> [--root <dir>]",
].join("\n");

export class SkillUpgradeError extends Error {
  name = "SkillUpgradeError";
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasOwn(record, key) {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function assertString(value, label) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new SkillUpgradeError(`${label} must be a non-empty string`);
  }
  if (CONTROL_CHAR_RE.test(value)) {
    throw new SkillUpgradeError(`${label} must not contain control characters`);
  }
  return value;
}

function assertStringArray(value, label) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || item.trim() === "")) {
    throw new SkillUpgradeError(`${label} must be an array of non-empty strings`);
  }
  for (const item of value) {
    if (CONTROL_CHAR_RE.test(item)) {
      throw new SkillUpgradeError(`${label} must not contain control characters`);
    }
  }
  return value;
}

function assertUniqueStringArray(value, label, { allowEmpty = false } = {}) {
  const items = assertStringArray(value, label);
  if (!allowEmpty && items.length === 0) {
    throw new SkillUpgradeError(`${label} must not be empty`);
  }
  const seen = new Set();
  for (const item of items) {
    if (seen.has(item)) {
      throw new SkillUpgradeError(`${label} must not contain duplicates: ${item}`);
    }
    seen.add(item);
  }
  return items;
}

function assertName(value, label) {
  const name = assertString(value, label);
  if (!SAFE_NAME_RE.test(name)) {
    throw new SkillUpgradeError(`${label} must be a safe name matching ${SAFE_NAME_RE}: ${name}`);
  }
  return name;
}

function assertExactKeys(record, expectedKeys, label) {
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

function validateBranch(value, label) {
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

function validateTimestamp(value, label) {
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

function timestampMs(value) {
  return Date.parse(value);
}

function assertSeries(value, kind, label) {
  const series = assertString(value, label);
  const pattern = kind === "go" ? GO_VERSION_RE : MODULE_VERSION_RE;
  if (!pattern.test(series)) {
    throw new SkillUpgradeError(
      `${label} must be a stable ${kind === "go" ? "Go" : "v-prefixed module"} version series: ${series}`,
    );
  }
  return series;
}

function assertPinnedVersion(value, kind, label) {
  const version = assertString(value, label);
  const pattern = kind === "go" ? GO_VERSION_RE : MODULE_VERSION_RE;
  if (!pattern.test(version)) {
    throw new SkillUpgradeError(
      `${label} must be a stable ${kind === "go" ? "Go" : "v-prefixed module"} version: ${version}`,
    );
  }
  return version;
}

function validateSourceUrl(value, label) {
  const text = assertString(value, label);
  if (/\s/.test(text)) {
    throw new SkillUpgradeError(`${label} must not contain whitespace: ${text}`);
  }
  let parsed;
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

function readText(path, label) {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    throw new SkillUpgradeError(`unable to read ${label}: ${error.message}`);
  }
}

function readJson(path, label) {
  const text = readText(path, label);
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new SkillUpgradeError(`${label} is not valid JSON: ${error.message}`);
  }
}

function writeText(path, text) {
  try {
    writeFileSync(path, text, "utf8");
  } catch (error) {
    throw new SkillUpgradeError(`unable to write ${path}: ${error.message}`);
  }
}

function normalizedParts(value) {
  if (typeof value !== "string") {
    return null;
  }
  const bare = value.replace(/^go/, "").replace(/^v/, "");
  const core = bare.split("-")[0];
  if (!/^\d+(?:\.\d+)*$/.test(core)) {
    return null;
  }
  return core.split(".").map((part) => Number(part));
}

export function compareVersions(left, right) {
  const a = normalizedParts(left);
  const b = normalizedParts(right);
  if (a === null || b === null) {
    throw new SkillUpgradeError(`invalid version comparison: ${left} vs ${right}`);
  }
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0);
    if (diff !== 0) {
      return diff > 0 ? 1 : -1;
    }
  }
  return 0;
}

export function inSeries(version, series) {
  const versionParts = normalizedParts(version);
  const seriesParts = normalizedParts(series);
  if (versionParts === null || seriesParts === null || versionParts.length < seriesParts.length) {
    return false;
  }
  return seriesParts.every((part, index) => versionParts[index] === part);
}

function isStableVersion(value, { requireV = false } = {}) {
  if (typeof value !== "string" || value.includes("-")) {
    return false;
  }
  if (requireV && !value.startsWith("v")) {
    return false;
  }
  return normalizedParts(value) !== null;
}

function isIgnored(version, ignore) {
  if (!ignore || ignore.length === 0) {
    return false;
  }
  const candidate = version.replace(/^go/, "").replace(/^v/, "");
  return ignore.some((entry) => entry === version || entry.replace(/^go/, "").replace(/^v/, "") === candidate);
}

function validateIgnore(ignore, label) {
  const entries = assertUniqueStringArray(ignore, label, { allowEmpty: true });
  const normalized = new Set();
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

function validateSource(sourceId, source, scopeSkills, scopeLabel) {
  const label = `${scopeLabel}.sources.${sourceId}`;
  if (!isRecord(source)) {
    throw new SkillUpgradeError(`${label} must be an object`);
  }
  const kind = assertString(source.kind, `${label}.kind`);
  if (!KINDS.has(kind)) {
    throw new SkillUpgradeError(`${label}.kind must be one of: ${[...KINDS].join(", ")}`);
  }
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
  assertString(source.name, `${label}.name`);
  if (kind === "module") {
    if (!hasOwn(source, "module")) {
      throw new SkillUpgradeError(`${label} is missing key: module`);
    }
    const module = assertString(source.module, `${label}.module`);
    if (!MODULE_RE.test(module)) {
      throw new SkillUpgradeError(`${label}.module must be a Go module path: ${module}`);
    }
    if (source.repo !== undefined) {
      const repo = assertString(source.repo, `${label}.repo`);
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
  validateTimestamp(source.lastUpdatedAt, `${label}.lastUpdatedAt`);
  if (source.mode !== undefined && !MODES.has(source.mode)) {
    throw new SkillUpgradeError(`${label}.mode must be one of: ${[...MODES].join(", ")}`);
  }
  validateSourceUrl(source.sourceUrl, `${label}.sourceUrl`);
  const skills = assertUniqueStringArray(source.skills, `${label}.skills`);
  skills.forEach((skill, index) => {
    assertName(skill, `${label}.skills[${index}]`);
    if (!scopeSkills.has(skill)) {
      throw new SkillUpgradeError(`${label}: unknown skill ${skill}`);
    }
  });
  if (source.ignore !== undefined) {
    validateIgnore(source.ignore, `${label}.ignore`);
  }
}

function validateScope(scopeName, scope, branches, skillOwners) {
  const label = `scopes.${scopeName}`;
  if (!SCOPE_SLUG_RE.test(scopeName)) {
    throw new SkillUpgradeError(`scope name must match ${SCOPE_SLUG_RE}: ${scopeName}`);
  }
  if (!isRecord(scope)) {
    throw new SkillUpgradeError(`${label} must be an object`);
  }
  assertExactKeys(scope, LOCK_SCOPE_KEYS, label);
  validateBranch(scope.branch, `${label}.branch`);
  if (branches.has(scope.branch)) {
    throw new SkillUpgradeError(`scopes must use distinct branches; duplicate ${scope.branch}`);
  }
  branches.add(scope.branch);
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
  validateTimestamp(scope.lastUpdatedAt, `${label}.lastUpdatedAt`);
  if (!isRecord(scope.sources) || Object.keys(scope.sources).length === 0) {
    throw new SkillUpgradeError(`${label}.sources must be a non-empty object`);
  }
  const scopeSkills = new Set(skills);
  let maxMs = -Infinity;
  for (const sourceId of Object.keys(scope.sources)) {
    if (!SOURCE_ID_RE.test(sourceId)) {
      throw new SkillUpgradeError(`source id must match ${SOURCE_ID_RE}: ${sourceId}`);
    }
    const source = scope.sources[sourceId];
    validateSource(sourceId, source, scopeSkills, label);
    maxMs = Math.max(maxMs, timestampMs(source.lastUpdatedAt));
  }
  if (timestampMs(scope.lastUpdatedAt) !== maxMs) {
    throw new SkillUpgradeError(`${label}.lastUpdatedAt must equal the maximum source lastUpdatedAt`);
  }
}

export function validateLockSchema(lock) {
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
  const branches = new Set();
  const skillOwners = new Map();
  for (const scopeName of Object.keys(lock.scopes)) {
    validateScope(scopeName, lock.scopes[scopeName], branches, skillOwners);
  }
}

function skillDirContains(root, skill, needle) {
  const skillDir = join(root, "skills", skill);
  if (!existsSync(skillDir)) {
    return false;
  }
  const stack = [skillDir];
  while (stack.length > 0) {
    const current = stack.pop();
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

export function validateLock(lock, root) {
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

export function loadLock(path) {
  return readJson(path, path);
}

function canonicalizeSource(source) {
  const out = {
    name: source.name,
    kind: source.kind,
  };
  if (source.kind === "module") {
    out.module = source.module;
    if (source.repo !== undefined) {
      out.repo = source.repo;
    }
  }
  out.series = source.series;
  out.pinned = source.pinned;
  out.lastUpdatedAt = source.lastUpdatedAt;
  if (source.mode !== undefined && source.mode !== "update") {
    out.mode = source.mode;
  }
  out.sourceUrl = source.sourceUrl;
  out.skills = [...source.skills].sort();
  if (source.ignore !== undefined && source.ignore.length > 0) {
    out.ignore = [...source.ignore].sort();
  }
  return out;
}

export function canonicalizeLock(lock) {
  const scopes = {};
  for (const scopeName of Object.keys(lock.scopes).sort()) {
    const scope = lock.scopes[scopeName];
    const sources = {};
    for (const sourceId of Object.keys(scope.sources).sort()) {
      sources[sourceId] = canonicalizeSource(scope.sources[sourceId]);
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

export function serializeLock(lock) {
  return `${JSON.stringify(canonicalizeLock(lock), null, 2)}\n`;
}

export function createLockFromLegacyConfigs(configs, timestamp) {
  const migratedAt = validateTimestamp(timestamp, "migration timestamp");
  if (!Array.isArray(configs) || configs.length === 0) {
    throw new SkillUpgradeError("legacy configs must be a non-empty array");
  }
  const scopes = {};
  configs.forEach((config, index) => {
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
    if (!Array.isArray(config.sources) || config.sources.length === 0) {
      throw new SkillUpgradeError(`${label}.sources must be a non-empty array`);
    }
    const sources = {};
    config.sources.forEach((source, sourceIndex) => {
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
      const converted = { ...source, lastUpdatedAt: migratedAt };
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
  const lock = { $schema: LOCK_SCHEMA_REF, version: LOCK_VERSION, scopes };
  validateLockSchema(lock);
  return canonicalizeLock(lock);
}

function delay(ms) {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
}

async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let next = 0;
  const workerCount = Math.min(limit, items.length);
  const workers = [];
  for (let workerIndex = 0; workerIndex < workerCount; workerIndex += 1) {
    workers.push(
      (async () => {
        while (true) {
          const index = next;
          next += 1;
          if (index >= items.length) {
            return;
          }
          results[index] = await mapper(items[index], index);
        }
      })(),
    );
  }
  await Promise.all(workers);
  return results;
}

async function fetchText(url, options) {
  const { fetchImpl, retries, timeoutMs, retryDelayMs, headers = {}, label } = options;
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        headers: { "User-Agent": "golang-skills-upgrade", ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        const error = new Error(`HTTP ${response.status}`);
        error.status = response.status;
        throw error;
      }
      return await response.text();
    } catch (error) {
      lastError = error;
      if (error?.status === 404 || attempt === retries) {
        break;
      }
      await delay(retryDelayMs);
    }
  }
  const wrapped = new SkillUpgradeError(`${label}: request failed: ${lastError?.message ?? "unknown error"} (${url})`);
  if (typeof lastError?.status === "number") {
    wrapped.status = lastError.status;
  }
  throw wrapped;
}

async function fetchJson(url, options) {
  const text = await fetchText(url, options);
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new SkillUpgradeError(`${options.label}: invalid JSON from ${url}: ${error.message}`);
  }
}

function fetchOptions(source, options) {
  return {
    fetchImpl: options.fetchImpl,
    retries: options.retries,
    timeoutMs: options.timeoutMs,
    retryDelayMs: options.retryDelayMs,
    label: `source ${source.id}`,
  };
}

async function goCandidates(source, options, cache) {
  const cacheKey = GO_RELEASES_URL;
  if (!cache.has(cacheKey)) {
    cache.set(cacheKey, fetchJson(GO_RELEASES_URL, { ...fetchOptions(source, options), label: "Go releases" }));
  }
  const payload = await cache.get(cacheKey);
  if (!Array.isArray(payload)) {
    throw new SkillUpgradeError(`source ${source.id}: unexpected Go releases payload`);
  }
  return payload
    .filter((entry) => isRecord(entry) && entry.stable === true && typeof entry.version === "string")
    .map((entry) => entry.version.replace(/^go/, ""))
    .filter((version) => isStableVersion(version) && !isIgnored(version, source.ignore));
}

async function githubReleaseTags(source, options) {
  if (!source.repo) {
    return [];
  }
  const url = `${GITHUB_RELEASES_BASE}/${source.repo}/releases?per_page=100`;
  const headers = { Accept: "application/vnd.github+json" };
  if (options.githubToken) {
    headers.Authorization = `Bearer ${options.githubToken}`;
  }
  let payload;
  try {
    payload = await fetchJson(url, {
      ...fetchOptions(source, options),
      headers,
      label: `source ${source.id} releases`,
    });
  } catch (error) {
    if (error instanceof SkillUpgradeError && error.status === 404) {
      return [];
    }
    throw error;
  }
  if (!Array.isArray(payload)) {
    throw new SkillUpgradeError(`source ${source.id}: unexpected GitHub releases payload`);
  }
  return payload
    .filter((release) => isRecord(release) && release.draft !== true && release.prerelease !== true)
    .map((release) => release.tag_name)
    .filter((tag) => isStableVersion(tag, { requireV: true }));
}

async function moduleCandidates(source, options) {
  const listUrl = `${PROXY_BASE}/${source.module}/@v/list`;
  const [text, releaseVersions] = await Promise.all([
    fetchText(listUrl, fetchOptions(source, options)),
    githubReleaseTags(source, options),
  ]);
  const proxyVersions = text
    .split(/\s+/)
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .filter((version) => isStableVersion(version) && version.startsWith("v"));
  return [...new Set([...proxyVersions, ...releaseVersions])].filter((version) => !isIgnored(version, source.ignore));
}

function maxVersion(versions) {
  let best;
  for (const version of versions) {
    if (best === undefined || compareVersions(version, best) > 0) {
      best = version;
    }
  }
  return best;
}

function releaseUrls(source, from, to) {
  if (source.kind === "go") {
    return {
      releaseUrl: `https://go.dev/doc/devel/release#go${to}`,
      compareUrl: null,
      packageUrl: `https://go.dev/dl/#go${to}`,
    };
  }
  const packageUrl = `https://pkg.go.dev/${source.module}@${to}`;
  if (source.repo) {
    return {
      releaseUrl: `https://github.com/${source.repo}/releases/tag/${to}`,
      compareUrl: `https://github.com/${source.repo}/compare/${from}...${to}`,
      packageUrl,
    };
  }
  return { releaseUrl: packageUrl, compareUrl: null, packageUrl };
}

async function releaseDate(source, version, options) {
  if (source.kind === "go") {
    return null;
  }
  const url = `${PROXY_BASE}/${source.module}/@v/${version}.info`;
  try {
    const payload = await fetchJson(url, fetchOptions(source, options));
    return isRecord(payload) && typeof payload.Time === "string" && payload.Time !== "" ? payload.Time : null;
  } catch (error) {
    options.warn(`warning: ${error.message}`);
    return null;
  }
}

function versionLine(version, series) {
  const seriesLength = normalizedParts(series).length;
  const line = normalizedParts(version).slice(0, seriesLength).join(".");
  return version.startsWith("v") ? `v${line}` : line;
}

function makeNotice(source, version, kind, lockPath, scopeName) {
  const { releaseUrl, compareUrl, packageUrl } = releaseUrls(source, source.pinned, version);
  const titlePrefix = kind === "new-line" ? "new stable line" : "notify-only update";
  const title =
    kind === "new-line"
      ? `chore(deps): review ${source.name} ${versionLine(version, source.series)} (supported ${source.series})`
      : `chore(deps): review ${source.name} ${version} (notify-only)`;
  const skillList = [...source.skills]
    .sort()
    .map((skill) => `- \`skills/${skill}/\``)
    .join("\n");
  const links = [
    `- Source: ${source.sourceUrl}`,
    `- Release: ${releaseUrl}`,
    compareUrl ? `- Compare: ${compareUrl}` : null,
    `- Package: ${packageUrl}`,
  ]
    .filter(Boolean)
    .join("\n");
  const decision =
    kind === "new-line"
      ? [
          "A newer stable release exists outside the configured supported series. This needs a human design decision (new migration hop, version-floor rewrite, or explicit support policy); the automated updater will not edit skills for it.",
          "",
          `When adopting the new line, update \`scopes.${scopeName}.sources.${source.id}\` (series and pinned) in \`${lockPath || "golang-lock.json"}\` and the affected skill docs in the same PR.`,
        ].join("\n")
      : [
          "A newer in-series release is available for a notify-only pin. This pin is a frozen source/evidence snapshot, so it is not auto-edited.",
          "",
          "Re-verify the source facts manually and update the skill or the lock if the pin should move.",
        ].join("\n");
  const body = [
    `Source: ${source.name} (\`${source.id}\`), ${titlePrefix}`,
    "",
    `- Pinned: \`${source.pinned}\` (series \`${source.series}\`)`,
    `- Available: \`${version}\``,
    links,
    "",
    "Affected skills:",
    "",
    skillList,
    "",
    decision,
    "",
  ].join("\n");
  return {
    id: source.id,
    name: source.name,
    kind,
    version,
    supported: source.series,
    skills: [...source.skills].sort(),
    title,
    body,
    releaseUrl,
    sourceUrl: source.sourceUrl,
  };
}

export async function detect(lock, scopeName, options = {}) {
  validateLockSchema(lock);
  if (!hasOwn(lock.scopes, scopeName)) {
    throw new SkillUpgradeError(`unknown scope: ${scopeName}`);
  }
  const scope = lock.scopes[scopeName];
  const fetchImpl = options.fetchImpl ?? fetch;
  const resolved = {
    fetchImpl,
    retries: options.retries ?? DEFAULT_RETRIES,
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    retryDelayMs: options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS,
    githubToken: options.githubToken,
    warn: options.warn ?? (() => {}),
  };
  const lockPath = options.lockPath ?? "";
  const checkedAt = validateTimestamp(options.checkedAt ?? new Date().toISOString(), "pending checkedAt");
  const cache = new Map();
  const groups = new Map();
  const sources = Object.entries(scope.sources).map(([id, source]) => ({ id, ...source }));
  for (const source of sources) {
    const key = source.kind === "go" ? "go" : `module:${source.module}`;
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(source);
  }
  const groupResults = await mapLimit([...groups.values()], FETCH_CONCURRENCY, async (groupSources) => {
    const candidates = await Promise.all(
      groupSources.map((source) =>
        source.kind === "go" ? goCandidates(source, resolved, cache) : moduleCandidates(source, resolved),
      ),
    );
    return { sources: groupSources, candidates };
  });
  const notices = [];
  const pendingUpdates = [];
  for (const { sources: groupSources, candidates } of groupResults) {
    const candidatesBySource = new Map(groupSources.map((source, index) => [source, candidates[index]]));
    const supportedSeries = groupSources.map((source) => source.series);
    const representative = groupSources.reduce((best, source) =>
      compareVersions(source.pinned, best.pinned) > 0 ? source : best,
    );
    const allCandidates = [...new Set(groupSources.flatMap((source) => candidatesBySource.get(source)))];
    const newerOutOfSeries = maxVersion(
      allCandidates.filter(
        (version) =>
          !supportedSeries.some((series) => inSeries(version, series)) &&
          compareVersions(version, representative.pinned) > 0,
      ),
    );
    if (newerOutOfSeries !== undefined) {
      notices.push(makeNotice(representative, newerOutOfSeries, "new-line", lockPath, scopeName));
    }
    for (const source of groupSources) {
      const sourceCandidates = candidatesBySource.get(source);
      const latestInSeries = maxVersion(sourceCandidates.filter((version) => inSeries(version, source.series)));
      const newerInSeries =
        latestInSeries !== undefined && compareVersions(latestInSeries, source.pinned) > 0 ? latestInSeries : undefined;
      if (newerInSeries === undefined) {
        continue;
      }
      if ((source.mode ?? "update") === "notify") {
        notices.push(makeNotice(source, newerInSeries, "notify", lockPath, scopeName));
        continue;
      }
      const urls = releaseUrls(source, source.pinned, newerInSeries);
      const skills = [...source.skills].sort();
      pendingUpdates.push({
        source,
        to: newerInSeries,
        fields: {
          id: source.id,
          name: source.name,
          kind: source.kind,
          from: source.pinned,
          to: newerInSeries,
          releaseUrl: urls.releaseUrl,
          compareUrl: urls.compareUrl,
          packageUrl: urls.packageUrl,
          sourceUrl: source.sourceUrl,
          skills,
          allowedPaths: skills.map((skill) => `skills/${skill}`),
        },
      });
    }
  }
  const updates = await mapLimit(pendingUpdates, FETCH_CONCURRENCY, async ({ source, to, fields }) => ({
    id: fields.id,
    name: fields.name,
    kind: fields.kind,
    from: fields.from,
    to: fields.to,
    releaseDate: await releaseDate(source, to, resolved),
    releaseUrl: fields.releaseUrl,
    compareUrl: fields.compareUrl,
    packageUrl: fields.packageUrl,
    sourceUrl: fields.sourceUrl,
    skills: fields.skills,
    allowedPaths: fields.allowedPaths,
  }));
  return {
    scope: scopeName,
    lockPath,
    lockVersion: lock.version,
    checkedAt,
    updates,
    notices,
    counts: { updates: updates.length, notices: notices.length },
  };
}

function validatePending(lock, scopeName, pending, options = {}) {
  if (!hasOwn(lock.scopes, scopeName)) {
    throw new SkillUpgradeError(`unknown scope: ${scopeName}`);
  }
  const scope = lock.scopes[scopeName];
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
  if (!Array.isArray(pending.updates)) {
    throw new SkillUpgradeError("pending must contain an updates array");
  }
  if (pending.notices !== undefined && !Array.isArray(pending.notices)) {
    throw new SkillUpgradeError("pending.notices must be an array when present");
  }
  const seen = new Set();
  const updates = [];
  for (const update of pending.updates) {
    if (!isRecord(update)) {
      throw new SkillUpgradeError("pending update must be an object");
    }
    const id = assertString(update.id, "pending update id");
    if (seen.has(id)) {
      throw new SkillUpgradeError(`duplicate pending update id: ${id}`);
    }
    seen.add(id);
    const source = scope.sources[id];
    if (!source) {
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
      if (
        !Array.isArray(update.allowedPaths) ||
        update.allowedPaths.length !== allowedPaths.length ||
        allowedPaths.some((path, index) => update.allowedPaths[index] !== path)
      ) {
        throw new SkillUpgradeError(`pending update ${id}.allowedPaths must match source skills`);
      }
    }
    updates.push({ id, source, from, to, skills: sourceSkills });
  }
  return { scope, scopeName, updates };
}

function maxSourceTimestamp(sources) {
  let best;
  for (const id of Object.keys(sources).sort()) {
    const ts = sources[id].lastUpdatedAt;
    const ms = timestampMs(ts);
    if (best === undefined || ms > best.ms || (ms === best.ms && ts > best.ts)) {
      best = { ms, ts };
    }
  }
  return best.ts;
}

export function applyPins(lock, scopeName, pending, now = new Date(), options = {}) {
  validateLockSchema(lock);
  const pendingInfo = validatePending(lock, scopeName, pending, options);
  if (pendingInfo.updates.length === 0) {
    return structuredClone(lock);
  }
  const nowText = validateTimestamp(now instanceof Date ? now.toISOString() : now, "apply-pins timestamp");
  const next = structuredClone(lock);
  const scope = next.scopes[scopeName];
  for (const { id, to } of pendingInfo.updates) {
    scope.sources[id].pinned = to;
    scope.sources[id].lastUpdatedAt = nowText;
  }
  scope.lastUpdatedAt = maxSourceTimestamp(scope.sources);
  return canonicalizeLock(next);
}

export function parseNameStatus(text) {
  const entries = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (line === "") {
      continue;
    }
    const fields = line.split("\t");
    const status = fields[0];
    if (fields.length < 2 || status === "") {
      throw new SkillUpgradeError(`invalid name-status line: ${rawLine}`);
    }
    if (status.startsWith("R") || status.startsWith("C")) {
      if (fields.length < 3) {
        throw new SkillUpgradeError(`invalid name-status line: ${rawLine}`);
      }
      entries.push({ status, from: fields[1], path: fields[2] });
    } else {
      entries.push({ status, path: fields[1] });
    }
  }
  return entries;
}

function isUnsafePath(path) {
  if (path.startsWith("/") || path.includes("\\") || path.includes("\0")) {
    return true;
  }
  return path.split("/").some((segment) => segment === "" || segment === "." || segment === "..");
}

function realpathInside(rootReal, target) {
  if (!existsSync(target)) {
    return false;
  }
  const targetReal = realpathSync(target);
  return targetReal.startsWith(`${rootReal}${sep}`);
}

function checkSkillPath(root, rootReal, path, ownedPrefix) {
  const absolute = join(root, ...path.split("/"));
  if (!realpathInside(rootReal, absolute)) {
    throw new SkillUpgradeError(`guard: symlink escape or missing file: ${path}`);
  }
  const skillDir = join(root, ownedPrefix.slice(0, -1));
  if (!realpathInside(realpathSync(skillDir), absolute)) {
    throw new SkillUpgradeError(`guard: symlink escape inside skill directory: ${path}`);
  }
}

function deepEqual(left, right) {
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

function validateClaimedScopeLock(baseLock, candidateLock, scopeName, pendingInfo) {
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
  let changedTimestamp;
  for (const id of baseSourceIds) {
    const baseSource = baseScope.sources[id];
    const candidateSource = candidateScope.sources[id];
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

function validateScopePins(lock, scopeName, root) {
  const scope = lock.scopes[scopeName];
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

export function guardChanges(candidateLock, scopeName, pending, changes, options = {}) {
  validateLockSchema(candidateLock);
  const baseLock = options.baseLock ?? candidateLock;
  if (baseLock !== candidateLock) {
    validateLockSchema(baseLock);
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
  const pendingInfo = validatePending(baseLock, scopeName, pending, { lockPath });
  validateClaimedScopeLock(baseLock, candidateLock, scopeName, pendingInfo);
  const rootReal = realpathSync(root);
  if (lockPath !== undefined) {
    const lockAbsolute = join(root, ...lockPath.split("/"));
    if (!realpathInside(rootReal, lockAbsolute)) {
      throw new SkillUpgradeError(`guard: missing or unsafe lock file: ${lockPath}`);
    }
  }
  const allowedSkills = new Set();
  for (const { source } of pendingInfo.updates) {
    for (const skill of source.skills) {
      allowedSkills.add(skill);
    }
  }
  const owned = [...allowedSkills].sort().map((skill) => `skills/${skill}/`);
  const lockChanged = !deepEqual(canonicalizeLock(candidateLock), canonicalizeLock(baseLock));
  let lockChangeListed = false;
  for (const change of changes) {
    const path = change.path;
    if (typeof path !== "string" || isUnsafePath(path)) {
      throw new SkillUpgradeError(`guard: path traversal or unsafe path: ${String(path)}`);
    }
    if (change.status !== "M") {
      throw new SkillUpgradeError(`guard: only modifications are allowed, got ${change.status} for ${path}`);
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

export function guardPatch(baseLock, scopeName, pending, changes, options = {}) {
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
  const pendingInfo = validatePending(baseLock, scopeName, pending, { lockPath });
  const rootReal = realpathSync(root);
  const allowedSkills = new Set();
  for (const { source } of pendingInfo.updates) {
    for (const skill of source.skills) {
      allowedSkills.add(skill);
    }
  }
  const owned = [...allowedSkills].sort().map((skill) => `skills/${skill}/`);
  for (const change of changes) {
    const path = change.path;
    if (typeof path !== "string" || isUnsafePath(path)) {
      throw new SkillUpgradeError(`guard: path traversal or unsafe path: ${String(path)}`);
    }
    if (change.status !== "M") {
      throw new SkillUpgradeError(`guard: only modifications are allowed, got ${change.status} for ${path}`);
    }
    const ownedPrefix = owned.find((prefix) => path.startsWith(prefix));
    if (!ownedPrefix) {
      throw new SkillUpgradeError(
        `guard: ${path} is outside owned skills for the pending updates (lock, tooling, and script edits are rejected)`,
      );
    }
    checkSkillPath(root, rootReal, path, ownedPrefix);
  }
}

function resolveRoot(rootOption) {
  return rootOption ? resolve(rootOption) : REPO_ROOT;
}

function relativeLockPath(root, lockOption) {
  const absolute = isAbsolute(lockOption) ? lockOption : resolve(root, lockOption);
  return relative(root, absolute).split(sep).join("/");
}

function appendOutputs(outputs) {
  const target = process.env.GITHUB_OUTPUT;
  if (!target) {
    return;
  }
  const lines = [];
  for (const [key, rawValue] of Object.entries(outputs)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      throw new SkillUpgradeError(`invalid GITHUB_OUTPUT key: ${key}`);
    }
    const value = String(rawValue);
    if (/[\r\n\0]/.test(value)) {
      throw new SkillUpgradeError(`GITHUB_OUTPUT value for ${key} must not contain newlines or NUL`);
    }
    lines.push(`${key}=${value}`);
  }
  writeFileSync(target, `${lines.join("\n")}\n`, { flag: "a" });
}

function runValidate(options, io) {
  const root = resolveRoot(options.root);
  const lockPath = isAbsolute(options.lock) ? options.lock : resolve(root, options.lock);
  const lock = loadLock(lockPath);
  validateLock(lock, root);
  const scopeCount = Object.keys(lock.scopes).length;
  const sourceCount = Object.values(lock.scopes).reduce((count, scope) => count + Object.keys(scope.sources).length, 0);
  io.log(`Lock is valid (${scopeCount} scopes, ${sourceCount} sources).`);
  return 0;
}

async function runDetect(options, io) {
  const root = resolveRoot(options.root);
  const lockPath = isAbsolute(options.lock) ? options.lock : resolve(root, options.lock);
  const lock = loadLock(lockPath);
  validateLock(lock, root);
  const pending = await detect(lock, options.scope, {
    lockPath: relativeLockPath(root, options.lock),
    githubToken: process.env.GITHUB_TOKEN,
    warn: (message) => io.error(message),
  });
  if (options.out) {
    writeText(options.out, `${JSON.stringify(pending, null, 2)}\n`);
  }
  appendOutputs({
    scope: pending.scope,
    lock_path: pending.lockPath,
    lock_version: pending.lockVersion,
    checked_at: pending.checkedAt,
    has_updates: pending.updates.length > 0 ? "true" : "false",
    has_notices: pending.notices.length > 0 ? "true" : "false",
    updates_count: pending.updates.length,
    notices_count: pending.notices.length,
  });
  io.log(`Detected ${pending.updates.length} update(s) and ${pending.notices.length} notice(s) for ${pending.scope}.`);
  for (const update of pending.updates) {
    io.log(`  update: ${update.id} ${update.from} -> ${update.to}`);
  }
  for (const notice of pending.notices) {
    io.log(`  notice: ${notice.id} ${notice.version}`);
  }
  return 0;
}

function runApplyPins(options, io) {
  const root = resolveRoot(options.root);
  const lockPath = isAbsolute(options.lock) ? options.lock : resolve(root, options.lock);
  const pendingPath = resolve(options.pending);
  const lock = loadLock(lockPath);
  const pending = readJson(pendingPath, "pending file");
  const next = applyPins(lock, options.scope, pending, new Date(), {
    lockPath: relativeLockPath(root, options.lock),
  });
  if (deepEqual(next, lock)) {
    io.log(`No pin changes for ${options.scope}; lock left unchanged.`);
    return 0;
  }
  writeText(lockPath, serializeLock(next));
  io.log(
    `Applied ${pending.updates.length} pin update(s) to ${relativeLockPath(root, options.lock)} (${options.scope}).`,
  );
  return 0;
}

function runGuard(options, io) {
  const root = resolveRoot(options.root);
  const lockPath = isAbsolute(options.lock) ? options.lock : resolve(root, options.lock);
  const lock = loadLock(lockPath);
  const pending = readJson(resolve(options.pending), "pending file");
  const changes = parseNameStatus(readText(resolve(options.changed), "changed files"));
  const baseLock = options["base-lock"] ? loadLock(resolve(options["base-lock"])) : undefined;
  guardChanges(lock, options.scope, pending, changes, {
    root,
    lockPath: relativeLockPath(root, options.lock),
    baseLock,
  });
  io.log(`Guarded ${changes.length} changed path(s) for ${options.scope}.`);
  return 0;
}

function runGuardPatch(options, io) {
  const root = resolveRoot(options.root);
  const baseLockPath = isAbsolute(options.lock) ? options.lock : resolve(root, options.lock);
  const baseLock = loadLock(baseLockPath);
  const pending = readJson(resolve(options.pending), "pending file");
  const changes = parseNameStatus(readText(resolve(options.changed), "changed files"));
  guardPatch(baseLock, options.scope, pending, changes, {
    root,
    lockPath: options["lock-path"],
  });
  io.log(`Guarded ${changes.length} patch path(s) for ${options.scope}.`);
  return 0;
}

function parseCliArgs(argv) {
  const parsed = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      lock: { type: "string" },
      scope: { type: "string" },
      "lock-path": { type: "string" },
      "base-lock": { type: "string" },
      out: { type: "string" },
      pending: { type: "string" },
      changed: { type: "string" },
      root: { type: "string" },
    },
  });
  if (parsed.positionals.length !== 1) {
    throw new SkillUpgradeError("exactly one command is required");
  }
  const command = parsed.positionals[0];
  const values = parsed.values;
  const required = {
    validate: ["lock"],
    detect: ["lock", "scope"],
    "apply-pins": ["lock", "scope", "pending"],
    guard: ["lock", "scope", "pending", "changed"],
    "guard-patch": ["lock", "lock-path", "scope", "pending", "changed"],
  }[command];
  if (!required) {
    throw new SkillUpgradeError(`unknown command: ${command}`);
  }
  for (const key of required) {
    if (typeof values[key] !== "string" || values[key] === "") {
      throw new SkillUpgradeError(`${command} requires --${key}`);
    }
  }
  return { command, ...values };
}

export async function main(argv = process.argv.slice(2), io = console) {
  let options;
  try {
    options = parseCliArgs(argv);
  } catch (error) {
    io.error(`skill-upgrades: ${error.message}`);
    io.error(USAGE);
    return 2;
  }
  try {
    switch (options.command) {
      case "validate":
        return runValidate(options, io);
      case "detect":
        return await runDetect(options, io);
      case "apply-pins":
        return runApplyPins(options, io);
      case "guard":
        return runGuard(options, io);
      case "guard-patch":
        return runGuardPatch(options, io);
      default:
        io.error(`skill-upgrades: unknown command: ${options.command}`);
        return 2;
    }
  } catch (error) {
    io.error(`skill-upgrades: ${error instanceof SkillUpgradeError ? error.message : String(error)}`);
    return 1;
  }
}

function isDirectRun() {
  if (!process.argv[1]) {
    return false;
  }
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  process.exitCode = await main();
}
