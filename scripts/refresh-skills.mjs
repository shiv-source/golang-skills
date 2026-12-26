#!/usr/bin/env node
// Finalize or verify a vendored-skill refresh produced by `npx skills update`.
//
// Updates from the official CLI land in the working tree, then this script
// validates the lock and skill hashes, records the new shared commit in the
// owner docs, and rejects paths outside the lock-listed skill folders and
// metadata files.

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  closeSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export const LOCK_REL = "skills-lock.json";
export const PINNED_COMMIT_DOCS = [".agents/skills/README.md", "docs/agent-teams.md"];

const SKILLS_DIR_REL = ".agents/skills/";
const ALLOWED_PATHS = [LOCK_REL, `${SKILLS_DIR_REL}LICENSE`, `${SKILLS_DIR_REL}README.md`, "docs/agent-teams.md"];
const ALLOWED_PATH_SET = new Set(ALLOWED_PATHS);
const LOCK_VERSION = 2;
const LOCK_TOP_LEVEL_KEYS = new Set(["version", "skills"]);
const ENTRY_FIELDS = ["source", "sourceType", "commit", "ref", "skillPath", "computedHash"];
const ENTRY_FIELD_SET = new Set(ENTRY_FIELDS);
const IGNORED_HASH_SEGMENTS = new Set([".git", "__pycache__", ".pypackages__"]);
const HEX40_RE = /^[0-9a-f]{40}$/;
const HEX64_RE = /^[0-9a-f]{64}$/;
const SKILL_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const SOURCE_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const SOURCE_TYPE_RE = /^[A-Za-z0-9_-]+$/;
const CHUNK_SIZE = 64 * 1024;
const MAX_GIT_STATUS_BYTES = 64 * 1024 * 1024;
const NULL_BYTE = Buffer.from([0]);
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, "..");
const USAGE = "usage: node scripts/refresh-skills.mjs <finalize --old <sha> | commit | info | verify | paths> [root]";

export class RefreshError extends Error {
  name = "RefreshError";
}

function validateSha(value, label) {
  if (typeof value !== "string" || !HEX40_RE.test(value)) {
    throw new RefreshError(`${label} must be a full 40-hex commit SHA`);
  }
  return value;
}

function assertChanged(previous, next, message) {
  if (previous === next) {
    throw new RefreshError(message);
  }
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function assertNonEmptyString(value, label) {
  if (typeof value !== "string" || value === "") {
    throw new RefreshError(`${label} must be a non-empty string`);
  }
}

function readText(path, label) {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    throw new RefreshError(`unable to read ${label}: ${error.message}`);
  }
}

function writeText(path, text, label) {
  try {
    writeFileSync(path, text, "utf8");
  } catch (error) {
    throw new RefreshError(`unable to write ${label}: ${error.message}`);
  }
}

function parseJson(text, label) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new RefreshError(`${label} is not valid JSON: ${error.message}`);
  }
}

export function loadLock(root) {
  return parseJson(readText(resolve(root, LOCK_REL), LOCK_REL), LOCK_REL);
}

function lockEntries(lock) {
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

function skillNames(entries) {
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

function skillCommit(entries, name) {
  const entry = entries[name];
  if (!isRecord(entry)) {
    throw new RefreshError(`${LOCK_REL} entry for '${name}' must be an object`);
  }
  return validateSha(entry.commit, `${LOCK_REL} '${name}' commit`);
}

function singleCommit(commits) {
  const unique = new Set(commits);
  if (unique.size !== 1) {
    throw new RefreshError(`${LOCK_REL} entries must all pin the same commit`);
  }
  return [...unique][0];
}

function assertEntryFields(name, entry) {
  const missing = ENTRY_FIELDS.filter((field) => !Object.hasOwn(entry, field));
  const extra = Object.keys(entry).filter((field) => !ENTRY_FIELD_SET.has(field));
  if (missing.length === 0 && extra.length === 0) {
    return;
  }
  const details = [];
  if (missing.length > 0) {
    details.push(`missing: ${missing.join(", ")}`);
  }
  if (extra.length > 0) {
    details.push(`unexpected: ${extra.join(", ")}`);
  }
  throw new RefreshError(`${LOCK_REL} entry for '${name}' has invalid fields (${details.join("; ")})`);
}

function assertEntryMetadata(name, entry, commit) {
  const label = `${LOCK_REL} '${name}'`;
  assertNonEmptyString(entry.source, `${label} source`);
  if (!SOURCE_RE.test(entry.source)) {
    throw new RefreshError(`${label} source must be a safe owner/repo string`);
  }
  assertNonEmptyString(entry.sourceType, `${label} sourceType`);
  if (!SOURCE_TYPE_RE.test(entry.sourceType)) {
    throw new RefreshError(`${label} sourceType must be a safe string`);
  }
  assertNonEmptyString(entry.skillPath, `${label} skillPath`);
  assertNonEmptyString(entry.ref, `${label} ref`);
  if (entry.ref !== commit) {
    throw new RefreshError(`${label} ref must equal commit`);
  }
}

function compareUtf8(left, right) {
  return Buffer.compare(Buffer.from(left, "utf8"), Buffer.from(right, "utf8"));
}

function compareSources(left, right) {
  return compareUtf8(left.source, right.source) || compareUtf8(left.sourceType, right.sourceType);
}

function uniqueSources(entries, names) {
  const byKey = new Map();
  for (const name of names) {
    const { source, sourceType } = entries[name];
    byKey.set(JSON.stringify([sourceType, source]), { source, sourceType });
  }
  return [...byKey.values()].sort(compareSources);
}

function summarizeEntries(entries) {
  const skills = skillNames(entries);
  const commit = singleCommit(skills.map((name) => skillCommit(entries, name)));
  for (const name of skills) {
    assertEntryFields(name, entries[name]);
    assertEntryMetadata(name, entries[name], commit);
  }
  const sources = uniqueSources(entries, skills);
  return { commit, skills: skills.sort(), sources };
}

export function lockState(lock) {
  return summarizeEntries(lockEntries(lock));
}

export function sharedCommit(lock) {
  return lockState(lock).commit;
}

function ignoredInHash(relative) {
  return relative === "metadata.json" || relative.split("/").some((part) => IGNORED_HASH_SEGMENTS.has(part));
}

function listSkillFiles(skillDir) {
  const files = [];
  const stack = [["", skillDir]];
  while (stack.length > 0) {
    const [prefix, dir] = stack.pop();
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) {
        continue;
      }
      const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!IGNORED_HASH_SEGMENTS.has(entry.name)) {
          stack.push([relative, join(dir, entry.name)]);
        }
      } else if (entry.isFile() && !ignoredInHash(relative)) {
        files.push(relative);
      }
    }
  }
  return files.sort(compareUtf8);
}

function scanFile(path) {
  const fd = openSync(path, "r");
  try {
    const buffer = Buffer.allocUnsafe(CHUNK_SIZE);
    let size = 0;
    let hasNul = false;
    let hasCr = false;
    let crlfCount = 0;
    let previousWasCr = false;
    while (true) {
      const bytes = readSync(fd, buffer, 0, CHUNK_SIZE, null);
      if (bytes === 0) {
        break;
      }
      size += bytes;
      for (let index = 0; index < bytes; index += 1) {
        const byte = buffer[index];
        if (byte === 0) {
          hasNul = true;
        }
        if (byte === 0x0d) {
          hasCr = true;
          previousWasCr = true;
        } else {
          if (byte === 0x0a && previousWasCr) {
            crlfCount += 1;
          }
          previousWasCr = false;
        }
      }
    }
    return { size, hasNul, hasCr, crlfCount };
  } finally {
    closeSync(fd);
  }
}

function hashRawFile(path, digest) {
  const fd = openSync(path, "r");
  try {
    const buffer = Buffer.allocUnsafe(CHUNK_SIZE);
    while (true) {
      const bytes = readSync(fd, buffer, 0, CHUNK_SIZE, null);
      if (bytes === 0) {
        return;
      }
      digest.update(buffer.subarray(0, bytes));
    }
  } finally {
    closeSync(fd);
  }
}

function hashNormalizedFile(path, digest) {
  const fd = openSync(path, "r");
  try {
    const input = Buffer.allocUnsafe(CHUNK_SIZE);
    const output = Buffer.allocUnsafe(CHUNK_SIZE + 1);
    let pendingCr = false;
    while (true) {
      const bytes = readSync(fd, input, 0, CHUNK_SIZE, null);
      if (bytes === 0) {
        break;
      }
      let outLength = 0;
      let start = 0;
      if (pendingCr) {
        if (input[0] === 0x0a) {
          output[outLength] = 0x0a;
          outLength += 1;
          start = 1;
        } else {
          output[outLength] = 0x0d;
          outLength += 1;
        }
        pendingCr = false;
      }
      for (let index = start; index < bytes; index += 1) {
        const byte = input[index];
        if (byte !== 0x0d) {
          output[outLength] = byte;
          outLength += 1;
          continue;
        }
        if (index + 1 < bytes) {
          if (input[index + 1] === 0x0a) {
            output[outLength] = 0x0a;
            outLength += 1;
            index += 1;
          } else {
            output[outLength] = 0x0d;
            outLength += 1;
          }
        } else {
          pendingCr = true;
        }
      }
      if (outLength > 0) {
        digest.update(output.subarray(0, outLength));
      }
    }
    if (pendingCr) {
      digest.update(Buffer.from([0x0d]));
    }
  } finally {
    closeSync(fd);
  }
}

export function computedSkillHash(skillDir) {
  const digest = createHash("sha256");
  for (const relative of listSkillFiles(skillDir)) {
    const path = join(skillDir, ...relative.split("/"));
    const stats = scanFile(path);
    const normalize = !stats.hasNul && stats.hasCr;
    const length = normalize ? stats.size - stats.crlfCount : stats.size;
    digest.update(relative, "utf8");
    digest.update(NULL_BYTE);
    digest.update(String(length), "ascii");
    digest.update(NULL_BYTE);
    if (normalize) {
      hashNormalizedFile(path, digest);
    } else {
      hashRawFile(path, digest);
    }
  }
  return digest.digest("hex");
}

function assertHex64(value, label) {
  if (typeof value !== "string" || !HEX64_RE.test(value)) {
    throw new RefreshError(`${label} must be a full 64-hex string`);
  }
}

function skillFolderHash(root, name) {
  try {
    return computedSkillHash(resolve(root, SKILLS_DIR_REL, name));
  } catch (error) {
    throw new RefreshError(`unable to hash skill '${name}': ${error.message}`);
  }
}

function verifySkillEntry(root, name, entry) {
  assertHex64(entry.computedHash, `${LOCK_REL} '${name}' computedHash`);
  if (skillFolderHash(root, name) !== entry.computedHash) {
    throw new RefreshError(`${LOCK_REL} '${name}' content does not match computedHash`);
  }
}

export function verifyLock(root, lock) {
  const entries = lockEntries(lock);
  const state = lockState(lock);
  for (const name of state.skills) {
    verifySkillEntry(root, name, entries[name]);
  }
  return state;
}

function skillSubpath(path) {
  return path.startsWith(SKILLS_DIR_REL) ? path.slice(SKILLS_DIR_REL.length) : null;
}

function splitSkillPath(relative) {
  const slash = relative.indexOf("/");
  if (slash <= 0 || slash === relative.length - 1) {
    return null;
  }
  return { skill: relative.slice(0, slash), child: relative.slice(slash + 1) };
}

export function isAllowedChange(path, skills) {
  if (ALLOWED_PATH_SET.has(path)) {
    return true;
  }
  const relative = skillSubpath(path);
  if (relative === null) {
    return false;
  }
  const parts = splitSkillPath(relative);
  return parts !== null && parts.child.length > 0 && skills.includes(parts.skill);
}

function splitNulTokens(data) {
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const tokens = [];
  let start = 0;
  for (let index = 0; index < buffer.length; index += 1) {
    if (buffer[index] === 0) {
      tokens.push(buffer.subarray(start, index));
      start = index + 1;
    }
  }
  if (start < buffer.length) {
    tokens.push(buffer.subarray(start));
  }
  return tokens;
}

function decodeStatusRecord(record) {
  if (record.length < 4 || record[2] !== 0x20) {
    throw new RefreshError(`unexpected git status record: ${JSON.stringify(record.toString("utf8"))}`);
  }
  return {
    status: record.subarray(0, 2).toString("ascii"),
    path: record.subarray(3).toString("utf8"),
  };
}

function hasRenameOrCopy(status) {
  return status.includes("R") || status.includes("C");
}

function parseStatusRecord(tokens, index) {
  const { status, path } = decodeStatusRecord(tokens[index]);
  const paths = [path];
  let nextIndex = index + 1;
  if (hasRenameOrCopy(status)) {
    if (nextIndex >= tokens.length) {
      throw new RefreshError("git status rename record is missing its source path");
    }
    paths.push(tokens[nextIndex].toString("utf8"));
    nextIndex += 1;
  }
  return { paths, nextIndex };
}

export function parsePorcelainZ(data) {
  const tokens = splitNulTokens(data);
  const paths = [];
  let index = 0;
  while (index < tokens.length) {
    const { paths: recordPaths, nextIndex } = parseStatusRecord(tokens, index);
    paths.push(...recordPaths);
    index = nextIndex;
  }
  return paths;
}

function gitErrorMessage(error) {
  const stderr = error.stderr ? error.stderr.toString("utf8").trim() : "";
  return stderr || error.status || error.message;
}

function runGitStatus(root) {
  try {
    return execFileSync("git", ["status", "--porcelain=v1", "-z", "--untracked-files=all"], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: MAX_GIT_STATUS_BYTES,
    });
  } catch (error) {
    throw new RefreshError(`git status failed: ${gitErrorMessage(error)}`);
  }
}

export function gitChangedPaths(root) {
  return parsePorcelainZ(runGitStatus(root));
}

function unexpectedPaths(paths, skills) {
  return [...new Set(paths.filter((path) => !isAllowedChange(path, skills)))].sort();
}

export function checkChangedPaths(paths, skills) {
  const unexpected = unexpectedPaths(paths, skills);
  if (unexpected.length > 0) {
    throw new RefreshError(`unexpected changed paths: ${unexpected.join(", ")}`);
  }
}

function planDocUpdate(root, docRel, oldSha, newSha) {
  const path = resolve(root, docRel);
  const text = readText(path, docRel);
  if (!text.includes(oldSha)) {
    throw new RefreshError(`${docRel} does not record pinned commit ${oldSha}`);
  }
  return { path, label: docRel, text: text.replaceAll(oldSha, newSha) };
}

function assertCommitChange(oldSha, newSha) {
  validateSha(oldSha, "old commit");
  validateSha(newSha, "new commit");
  assertChanged(oldSha, newSha, "old and new commits must differ");
}

function writeUpdatesAtomically(updates) {
  const attempted = [];
  try {
    for (const update of updates) {
      const tmp = `${update.path}.refresh-${process.pid}.tmp`;
      writeText(tmp, update.text, update.label);
      attempted.push({ ...update, tmp });
    }
    for (const { tmp, path, label } of attempted) {
      try {
        renameSync(tmp, path);
      } catch (error) {
        throw new RefreshError(`unable to replace ${label}: ${error.message}`);
      }
    }
  } catch (error) {
    for (const { tmp } of attempted) {
      try {
        unlinkSync(tmp);
      } catch {
        // The temporary file may already have been renamed or removed.
      }
    }
    throw error;
  }
}

export function syncPinnedCommit(root, oldSha, newSha) {
  assertCommitChange(oldSha, newSha);
  const updates = PINNED_COMMIT_DOCS.map((docRel) => planDocUpdate(root, docRel, oldSha, newSha));
  writeUpdatesAtomically(updates);
}

function assertPinnedDocsRecord(root, commit) {
  for (const docRel of PINNED_COMMIT_DOCS) {
    const text = readText(resolve(root, docRel), docRel);
    if (!text.includes(commit)) {
      throw new RefreshError(`${docRel} does not record pinned commit ${commit}`);
    }
  }
}

export function verify(root) {
  const state = verifyLock(root, loadLock(root));
  assertPinnedDocsRecord(root, state.commit);
  checkChangedPaths(gitChangedPaths(root), state.skills);
  return state;
}

export function finalize(root, oldSha, changedPaths = null) {
  validateSha(oldSha, "old commit");
  const { commit: newSha, skills } = verifyLock(root, loadLock(root));
  assertChanged(oldSha, newSha, `${LOCK_REL} still pins ${oldSha}; nothing to finalize`);
  checkChangedPaths(changedPaths ?? gitChangedPaths(root), skills);
  syncPinnedCommit(root, oldSha, newSha);
  return newSha;
}

export function allowedPathspecs(skills) {
  return [...ALLOWED_PATHS, ...skills.map((name) => `${SKILLS_DIR_REL}${name}/`)];
}

function parseCliArgs(argv) {
  return parseArgs({
    args: argv,
    options: {
      old: { type: "string" },
      root: { type: "string" },
    },
    allowPositionals: true,
  });
}

function readCliOptions({ values, positionals }) {
  const [command, positionalRoot] = positionals;
  const root = resolve(values.root ?? positionalRoot ?? REPO_ROOT);
  if (command === "finalize" && typeof values.old === "string") {
    return { command, old: values.old, root };
  }
  if (command === "commit" || command === "info" || command === "verify" || command === "paths") {
    return { command, root };
  }
  return null;
}

function reportCliError(error, io) {
  if (!(error instanceof RefreshError)) {
    throw error;
  }
  io.error(`refresh-skills: ${error.message}`);
  return 1;
}

function runWithErrors(action, io) {
  try {
    action();
    return 0;
  } catch (error) {
    return reportCliError(error, io);
  }
}

function runFinalize({ root, old }, io) {
  return runWithErrors(() => {
    const newSha = finalize(root, old);
    io.log(`Synced pinned commit documentation to ${newSha}`);
  }, io);
}

function runCommit({ root }, io) {
  return runWithErrors(() => io.log(lockState(loadLock(root)).commit), io);
}

function runInfo({ root }, io) {
  return runWithErrors(() => io.log(JSON.stringify(lockState(loadLock(root)))), io);
}

function runVerify({ root }, io) {
  return runWithErrors(() => {
    const state = verify(root);
    io.log(`Verified lock, hashes, pinned docs, and changed paths (${state.skills.length} skills).`);
  }, io);
}

function runPaths({ root }, io) {
  return runWithErrors(() => {
    const { skills } = lockState(loadLock(root));
    io.log(allowedPathspecs(skills).join("\n"));
  }, io);
}

function runCommand(options, io) {
  switch (options.command) {
    case "commit":
      return runCommit(options, io);
    case "info":
      return runInfo(options, io);
    case "verify":
      return runVerify(options, io);
    case "paths":
      return runPaths(options, io);
    default:
      return runFinalize(options, io);
  }
}

export function main(argv = process.argv.slice(2), io = console) {
  let parsed;
  try {
    parsed = parseCliArgs(argv);
  } catch (error) {
    io.error(`refresh-skills: ${error.message}`);
    return 2;
  }
  const options = readCliOptions(parsed);
  if (options === null) {
    io.error(USAGE);
    return 2;
  }
  return runCommand(options, io);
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
  process.exitCode = main();
}
