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
export const REQUIRED_SKILLS = [
  "brainstorming",
  "receiving-code-review",
  "verification-before-completion",
  "writing-plans",
];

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

export class RefreshError extends Error {
  name = "RefreshError";
}

function validateSha(value, label) {
  if (typeof value !== "string" || !HEX40_RE.test(value)) {
    throw new RefreshError(`${label} must be a full 40-hex commit SHA`);
  }
  return value;
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function loadLock(root) {
  let text;
  try {
    text = readFileSync(resolve(root, LOCK_REL), "utf8");
  } catch (error) {
    throw new RefreshError(`unable to read ${LOCK_REL}: ${error.message}`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new RefreshError(`${LOCK_REL} is not valid JSON: ${error.message}`);
  }
}

export function sharedCommit(lock) {
  if (!isRecord(lock)) {
    throw new RefreshError(`${LOCK_REL} must be a JSON object`);
  }
  if (lock.version !== LOCK_VERSION) {
    throw new RefreshError(`${LOCK_REL} version must be ${LOCK_VERSION}`);
  }
  const entries = lock.skills;
  if (!isRecord(entries)) {
    throw new RefreshError(`${LOCK_REL} must contain a skills object`);
  }
  const missing = REQUIRED_SKILLS.filter((name) => !Object.hasOwn(entries, name));
  const extra = Object.keys(entries).filter((name) => !REQUIRED_SKILLS.includes(name));
  if (missing.length > 0 || extra.length > 0) {
    const details = [];
    if (missing.length > 0) {
      details.push(`missing: ${missing.join(", ")}`);
    }
    if (extra.length > 0) {
      details.push(`unexpected: ${extra.join(", ")}`);
    }
    throw new RefreshError(`${LOCK_REL} must contain exactly the vendored skills (${details.join("; ")})`);
  }
  const commits = new Set();
  for (const name of REQUIRED_SKILLS) {
    const entry = entries[name];
    if (!isRecord(entry)) {
      throw new RefreshError(`${LOCK_REL} entry for '${name}' must be an object`);
    }
    commits.add(validateSha(entry.commit, `${LOCK_REL} '${name}' commit`));
  }
  if (commits.size !== 1) {
    throw new RefreshError(`${LOCK_REL} entries must all pin the same commit`);
  }
  return [...commits][0];
}

export function isAllowedChange(path) {
  if (ALLOWED_PATHS.has(path)) {
    return true;
  }
  if (!path.startsWith(SKILLS_DIR_REL)) {
    return false;
  }
  const remainder = path.slice(SKILLS_DIR_REL.length);
  const slash = remainder.indexOf("/");
  if (slash <= 0 || slash === remainder.length - 1) {
    return false;
  }
  const skill = remainder.slice(0, slash);
  const child = remainder.slice(slash + 1);
  return REQUIRED_SKILLS.includes(skill) && child.length > 0;
}

export function parsePorcelainZ(data) {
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
  const paths = [];
  let index = 0;
  while (index < tokens.length) {
    const record = tokens[index];
    index += 1;
    if (record.length < 4 || record[2] !== 0x20) {
      throw new RefreshError(`unexpected git status record: ${JSON.stringify(record.toString("utf8"))}`);
    }
    const status = record.subarray(0, 2).toString("ascii");
    paths.push(record.subarray(3).toString("utf8"));
    if (status.includes("R") || status.includes("C")) {
      if (index >= tokens.length) {
        throw new RefreshError("git status rename record is missing its source path");
      }
      paths.push(tokens[index].toString("utf8"));
      index += 1;
    }
  }
  return paths;
}

export function gitChangedPaths(root) {
  let stdout;
  try {
    stdout = execFileSync("git", ["status", "--porcelain=v1", "-z"], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    const stderr = error.stderr ? error.stderr.toString("utf8").trim() : "";
    throw new RefreshError(`git status failed: ${stderr || error.status || error.message}`);
  }
  return parsePorcelainZ(stdout);
}

export function checkChangedPaths(paths) {
  const unexpected = [...new Set(paths.filter((path) => !isAllowedChange(path)))].sort();
  if (unexpected.length > 0) {
    throw new RefreshError(`unexpected changed paths: ${unexpected.join(", ")}`);
  }
}

export function syncPinnedCommit(root, oldSha, newSha) {
  validateSha(oldSha, "old commit");
  validateSha(newSha, "new commit");
  if (oldSha === newSha) {
    throw new RefreshError("old and new commits must differ");
  }
  const updates = [];
  for (const docRel of PINNED_COMMIT_DOCS) {
    const path = resolve(root, docRel);
    let text;
    try {
      text = readFileSync(path, "utf8");
    } catch (error) {
      throw new RefreshError(`unable to read ${docRel}: ${error.message}`);
    }
    if (!text.includes(oldSha)) {
      throw new RefreshError(`${docRel} does not record pinned commit ${oldSha}`);
    }
    updates.push([path, text.replaceAll(oldSha, newSha)]);
  }
  for (const [path, text] of updates) {
    writeFileSync(path, text, "utf8");
  }
}

export function finalize(root, oldSha, changedPaths = null) {
  validateSha(oldSha, "old commit");
  const newSha = sharedCommit(loadLock(root));
  if (newSha === oldSha) {
    throw new RefreshError(`${LOCK_REL} still pins ${oldSha}; nothing to finalize`);
  }
  checkChangedPaths(changedPaths ?? gitChangedPaths(root));
  syncPinnedCommit(root, oldSha, newSha);
  return newSha;
}

export function main(argv = process.argv.slice(2), io = console) {
  let values;
  let positionals;
  try {
    ({ values, positionals } = parseArgs({
      args: argv,
      options: {
        old: { type: "string" },
        root: { type: "string" },
      },
      allowPositionals: true,
    }));
  } catch (error) {
    io.error(`refresh-skills: ${error.message}`);
    return 2;
  }
  const [command, positionalRoot] = positionals;
  if (command !== "finalize" || typeof values.old !== "string") {
    io.error("usage: node scripts/refresh-skills.mjs finalize --old <sha> [root]");
    return 2;
  }
  const root = resolve(values.root ?? positionalRoot ?? REPO_ROOT);
  try {
    const newSha = finalize(root, values.old);
    io.log(`Synced pinned commit documentation to ${newSha}`);
    return 0;
  } catch (error) {
    if (!(error instanceof RefreshError)) {
      throw error;
    }
    io.error(`refresh-skills: ${error.message}`);
    return 1;
  }
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
