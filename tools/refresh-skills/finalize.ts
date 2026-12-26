// Pinned-doc synchronization and top-level verification for vendored-skill refreshes.

import { renameSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";

import { RefreshError, errorMessage } from "./errors.ts";
import { verifyLock } from "./hash.ts";
import { LOCK_REL, assertChanged, loadLock, validateSha } from "./lock.ts";
import { checkChangedPaths, gitChangedPaths } from "./paths.ts";
import { readText, writeText } from "./utils.ts";
import type { RefreshLockState } from "./types.ts";

export const PINNED_COMMIT_DOCS = [".agents/skills/README.md", "docs/agent-teams.md"] as const;

interface DocUpdate {
  path: string;
  label: string;
  text: string;
}

function planDocUpdate(root: string, docRel: string, oldSha: string, newSha: string): DocUpdate {
  const path = resolve(root, docRel);
  const text = readText(path, docRel);
  if (!text.includes(oldSha)) {
    throw new RefreshError(`${docRel} does not record pinned commit ${oldSha}`);
  }
  return { path, label: docRel, text: text.replaceAll(oldSha, newSha) };
}

function assertCommitChange(oldSha: string, newSha: string): void {
  const validOld = validateSha(oldSha, "old commit");
  const validNew = validateSha(newSha, "new commit");
  assertChanged(validOld, validNew, "old and new commits must differ");
}

// Replace each doc via a same-directory temp file. Temp files are cleaned on failure, but a crash between
// renames can leave one doc updated and the other pending; the scheduled workflow reruns validation next time.
function writeDocUpdates(updates: DocUpdate[]): void {
  const attempted: Array<DocUpdate & { tmp: string }> = [];
  try {
    for (const update of updates) {
      const tmp = `${update.path}.refresh-${process.pid}.tmp`;
      // Track the temp path before writing so a failed write is still cleaned up.
      attempted.push({ ...update, tmp });
      writeText(tmp, update.text, update.label);
    }
    for (const { tmp, path, label } of attempted) {
      try {
        renameSync(tmp, path);
      } catch (error) {
        throw new RefreshError(`unable to replace ${label}: ${errorMessage(error)}`);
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

/** Rewrite pinned commit references in the owner docs from `oldSha` to `newSha`. */
export function syncPinnedCommit(root: string, oldSha: string, newSha: string): void {
  assertCommitChange(oldSha, newSha);
  const updates = PINNED_COMMIT_DOCS.map((docRel) => planDocUpdate(root, docRel, oldSha, newSha));
  writeDocUpdates(updates);
}

function assertPinnedDocsRecord(root: string, commit: string): void {
  for (const docRel of PINNED_COMMIT_DOCS) {
    const text = readText(resolve(root, docRel), docRel);
    if (!text.includes(commit)) {
      throw new RefreshError(`${docRel} does not record pinned commit ${commit}`);
    }
  }
}

/** Verify the lock, skill hashes, pinned docs, and changed paths in one pass. */
export function verify(root: string): RefreshLockState {
  const state = verifyLock(root, loadLock(root));
  assertPinnedDocsRecord(root, state.commit);
  checkChangedPaths(gitChangedPaths(root), state.skills);
  return state;
}

/** Validate a refresh and rewrite pinned docs for the new shared commit. */
export function finalize(root: string, oldSha: string, changedPaths: string[] | null = null): string {
  validateSha(oldSha, "old commit");
  const { commit: newSha, skills } = verifyLock(root, loadLock(root));
  assertChanged(oldSha, newSha, `${LOCK_REL} still pins ${oldSha}; nothing to finalize`);
  checkChangedPaths(changedPaths ?? gitChangedPaths(root), skills);
  syncPinnedCommit(root, oldSha, newSha);
  return newSha;
}
