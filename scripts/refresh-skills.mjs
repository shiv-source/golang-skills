#!/usr/bin/env node
// Finalize a vendored-skill refresh produced by `npx skills update`.
//
// Updates from the official CLI land in the working tree, then this script
// validates the lock, records the new shared commit in the owner docs, and
// rejects paths outside the vendored-skill update surface.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export const LOCK_REL = "skills-lock.json";
export const PINNED_COMMIT_DOCS = [".agents/skills/README.md", "docs/agent-teams.md"];

const SKILLS_DIR_REL = ".agents/skills/";
const ALLOWED_PATHS = new Set([
  LOCK_REL,
  `${SKILLS_DIR_REL}LICENSE`,
  `${SKILLS_DIR_REL}README.md`,
  "docs/agent-teams.md",
]);
const LOCK_VERSION = 2;
const HEX40_RE = /^[0-9a-f]{40}$/;
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, "..");
const USAGE = "usage: node scripts/refresh-skills.mjs finalize --old <sha> [root]";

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
  if (!isRecord(lock.skills)) {
    throw new RefreshError(`${LOCK_REL} must contain a skills object`);
  }
  return lock.skills;
}

function isSafeSkillName(name) {
  return name !== "" && name !== "." && name !== ".." && !name.includes("/") && !name.includes("\\");
}

function skillNames(entries) {
  const names = Object.keys(entries);
  if (names.length === 0) {
    throw new RefreshError(`${LOCK_REL} must list at least one vendored skill`);
  }
  for (const name of names) {
    if (!isSafeSkillName(name)) {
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

export function lockState(lock) {
  const entries = lockEntries(lock);
  const skills = skillNames(entries);
  const commit = singleCommit(skills.map((name) => skillCommit(entries, name)));
  return { commit, skills: skills.sort() };
}

export function sharedCommit(lock) {
  return lockState(lock).commit;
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
  if (ALLOWED_PATHS.has(path)) {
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
    return execFileSync("git", ["status", "--porcelain=v1", "-z"], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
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

export function syncPinnedCommit(root, oldSha, newSha) {
  assertCommitChange(oldSha, newSha);
  const updates = PINNED_COMMIT_DOCS.map((docRel) => planDocUpdate(root, docRel, oldSha, newSha));
  for (const { path, label, text } of updates) {
    writeText(path, text, label);
  }
}

export function finalize(root, oldSha, changedPaths = null) {
  validateSha(oldSha, "old commit");
  const { commit: newSha, skills } = lockState(loadLock(root));
  assertChanged(oldSha, newSha, `${LOCK_REL} still pins ${oldSha}; nothing to finalize`);
  checkChangedPaths(changedPaths ?? gitChangedPaths(root), skills);
  syncPinnedCommit(root, oldSha, newSha);
  return newSha;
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
  if (command !== "finalize" || typeof values.old !== "string") {
    return null;
  }
  return {
    old: values.old,
    root: resolve(values.root ?? positionalRoot ?? REPO_ROOT),
  };
}

function reportCliError(error, io) {
  if (!(error instanceof RefreshError)) {
    throw error;
  }
  io.error(`refresh-skills: ${error.message}`);
  return 1;
}

function runFinalize({ root, old }, io) {
  try {
    const newSha = finalize(root, old);
    io.log(`Synced pinned commit documentation to ${newSha}`);
    return 0;
  } catch (error) {
    return reportCliError(error, io);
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
  return runFinalize(options, io);
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
