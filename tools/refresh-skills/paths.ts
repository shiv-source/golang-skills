// Changed-path parsing and allowlist checks for vendored-skill refreshes.

import { execFileSync } from "node:child_process";

import type { ChangeEntry } from "./types.ts";
import { RefreshError } from "./errors.ts";
import { LOCK_REL, SKILLS_DIR_REL } from "./lock.ts";

const ALLOWED_PATHS = [LOCK_REL, `${SKILLS_DIR_REL}LICENSE`, `${SKILLS_DIR_REL}README.md`, "docs/agent-teams.md"];
const ALLOWED_PATH_SET = new Set(ALLOWED_PATHS);
const MAX_GIT_STATUS_BYTES = 64 * 1024 * 1024;

function skillSubpath(path: string): string | null {
  return path.startsWith(SKILLS_DIR_REL) ? path.slice(SKILLS_DIR_REL.length) : null;
}

function splitSkillPath(relative: string): { skill: string; child: string } | null {
  const slash = relative.indexOf("/");
  if (slash <= 0 || slash === relative.length - 1) {
    return null;
  }
  return { skill: relative.slice(0, slash), child: relative.slice(slash + 1) };
}

function hasUnsafePathSegments(relative: string): boolean {
  return relative.split("/").some((segment) => segment === "" || segment === "." || segment === "..");
}

/** Return whether a changed path is allowed by the lock's skill list and metadata allowlist. */
export function isAllowedChange(path: string, skills: string[]): boolean {
  if (ALLOWED_PATH_SET.has(path)) {
    return true;
  }
  const relative = skillSubpath(path);
  if (relative === null || hasUnsafePathSegments(relative)) {
    return false;
  }
  const parts = splitSkillPath(relative);
  return parts !== null && parts.child.length > 0 && skills.includes(parts.skill);
}

function splitNulTokens(data: Uint8Array | string): Buffer[] {
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const tokens: Buffer[] = [];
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

function decodeStatusRecord(record: Buffer): ChangeEntry {
  if (record.length < 4 || record[2] !== 0x20) {
    throw new RefreshError(`unexpected git status record: ${JSON.stringify(record.toString("utf8"))}`);
  }
  return {
    status: record.subarray(0, 2).toString("ascii"),
    path: record.subarray(3).toString("utf8"),
  };
}

function hasRenameOrCopy(status: string): boolean {
  return status.includes("R") || status.includes("C");
}

function parseStatusRecord(tokens: Buffer[], index: number): { paths: string[]; nextIndex: number } {
  const token = tokens[index];
  if (token === undefined) {
    throw new RefreshError("git status record is missing");
  }
  const { status, path } = decodeStatusRecord(token);
  const paths = [path];
  let nextIndex = index + 1;
  if (hasRenameOrCopy(status)) {
    const source = tokens[nextIndex];
    if (source === undefined) {
      throw new RefreshError("git status rename record is missing its source path");
    }
    paths.push(source.toString("utf8"));
    nextIndex += 1;
  }
  return { paths, nextIndex };
}

/** Parse `git status --porcelain=v1 -z` output into the paths it mentions. */
export function parsePorcelainZ(data: Uint8Array | string): string[] {
  const tokens = splitNulTokens(data);
  const paths: string[] = [];
  let index = 0;
  while (index < tokens.length) {
    const { paths: recordPaths, nextIndex } = parseStatusRecord(tokens, index);
    paths.push(...recordPaths);
    index = nextIndex;
  }
  return paths;
}

/** Node exec errors carry optional stderr/status fields on the Error instance. */
interface ExecFailure extends Error {
  stderr?: Buffer | string;
  status?: number | null;
}

function isExecFailure(error: unknown): error is ExecFailure {
  return error instanceof Error;
}

function gitErrorMessage(error: unknown): string {
  if (isExecFailure(error)) {
    const stderr = error.stderr ? error.stderr.toString().trim() : "";
    return stderr || (error.status == null ? "" : String(error.status)) || error.message;
  }
  return String(error);
}

function runGitStatus(root: string): Buffer {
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

/** Return the paths reported by `git status` in `root` (including untracked files). */
export function gitChangedPaths(root: string): string[] {
  return parsePorcelainZ(runGitStatus(root));
}

function unexpectedPaths(paths: string[], skills: string[]): string[] {
  return [...new Set(paths.filter((path) => !isAllowedChange(path, skills)))].sort();
}

/** Throw when any changed path falls outside the lock's allowed skill folders and metadata files. */
export function checkChangedPaths(paths: string[], skills: string[]): void {
  const unexpected = unexpectedPaths(paths, skills);
  if (unexpected.length > 0) {
    throw new RefreshError(`unexpected changed paths: ${unexpected.join(", ")}`);
  }
}

/** Return the git pathspecs allowed to change for a refresh of `skills`. */
export function allowedPathSpecs(skills: string[]): string[] {
  return [...ALLOWED_PATHS, ...skills.map((name) => `${SKILLS_DIR_REL}${name}/`)];
}
