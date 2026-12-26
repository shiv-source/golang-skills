// Content hashing and lock verification for vendored skill folders.

import { createHash } from "node:crypto";
import type { Hash } from "node:crypto";
import { closeSync, openSync, readSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

import type { RefreshLockState } from "./types.ts";
import { RefreshError, errorMessage } from "./errors.ts";
import { LOCK_REL, SKILLS_DIR_REL, lockEntries, lockState } from "./lock.ts";
import { compareUtf8, isRecord } from "./utils.ts";

const IGNORED_HASH_SEGMENTS = new Set([".git", "__pycache__", ".pypackages__"]);
const HEX64_RE = /^[0-9a-f]{64}$/;
const CHUNK_SIZE = 64 * 1024;
const NULL_BYTE = Buffer.from([0]);

function ignoredInHash(relative: string): boolean {
  return relative === "metadata.json" || relative.split("/").some((part) => IGNORED_HASH_SEGMENTS.has(part));
}

function listSkillFiles(skillDir: string): string[] {
  const files: string[] = [];
  const stack: Array<[string, string]> = [["", skillDir]];
  while (stack.length > 0) {
    const top = stack.pop();
    if (top === undefined) {
      break;
    }
    const [prefix, dir] = top;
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

interface FileScan {
  size: number;
  hasNul: boolean;
  hasCr: boolean;
  crlfCount: number;
}

function scanFile(path: string): FileScan {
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
        if (byte === undefined) {
          continue;
        }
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

function hashRawFile(path: string, digest: Hash): void {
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

function hashNormalizedFile(path: string, digest: Hash): void {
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
        if (byte === undefined) {
          continue;
        }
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

/**
 * Compute the lock's `computedHash` for a vendored skill folder.
 * LF-normalizes CRLF text files, keeps binary files raw, ignores metadata and
 * cache directories, and skips symlinks.
 */
export function computedSkillHash(skillDir: string): string {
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

function assertHex64(value: unknown, label: string): asserts value is string {
  if (typeof value !== "string" || !HEX64_RE.test(value)) {
    throw new RefreshError(`${label} must be a full 64-hex string`);
  }
}

function skillFolderHash(root: string, name: string): string {
  try {
    return computedSkillHash(resolve(root, SKILLS_DIR_REL, name));
  } catch (error) {
    throw new RefreshError(`unable to hash skill '${name}': ${errorMessage(error)}`);
  }
}

function verifySkillEntry(root: string, name: string, entry: unknown): void {
  if (!isRecord(entry)) {
    throw new RefreshError(`${LOCK_REL} entry for '${name}' must be an object`);
  }
  const computedHash = entry.computedHash;
  assertHex64(computedHash, `${LOCK_REL} '${name}' computedHash`);
  if (skillFolderHash(root, name) !== computedHash) {
    throw new RefreshError(`${LOCK_REL} '${name}' content does not match computedHash`);
  }
}

/** Validate lock entries against the vendored skill folders under `root`. */
export function verifyLock(root: string, lock: unknown): RefreshLockState {
  const entries = lockEntries(lock);
  const state = lockState(lock);
  for (const name of state.skills) {
    verifySkillEntry(root, name, entries[name]);
  }
  return state;
}
