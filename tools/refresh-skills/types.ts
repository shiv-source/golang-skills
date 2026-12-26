// Type-only domain definitions for the vendored-skill refresh tooling.
//
// Import with `import type` so runtime modules stay self-contained when run
// through tsx or Node's native type stripping.

/** A parsed JSON object whose fields have not been structurally validated yet. */
export type JsonRecord = Record<string, unknown>;

/** Minimal console surface used by CLI entry points and test doubles. */
export interface CliIo {
  log(message: string): void;
  error(message: string): void;
}

/** One entry in `skills-lock.json` for a vendored skill. */
export interface RefreshLockEntry {
  source: string;
  sourceType: string;
  commit: string;
  ref: string;
  skillPath: string;
  computedHash: string;
}

/** Parsed `skills-lock.json` shape consumed by the vendored-skill refresh CLI. */
export interface RefreshLock {
  version: number;
  skills: Record<string, RefreshLockEntry>;
}

/** Derived summary of a vendored-skill lock. */
export interface RefreshLockState {
  commit: string;
  skills: string[];
  sources: Array<Pick<RefreshLockEntry, "source" | "sourceType">>;
}

/** A path entry reported by `git status --porcelain=v1 -z`. */
export interface ChangeEntry {
  status: string;
  path: string;
}
