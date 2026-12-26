// Type-only domain definitions for the skill-upgrade tooling.
//
// Import with `import type` so runtime modules stay self-contained when run
// through tsx or Node's type stripping and snapshotted into a trusted directory.

/** A parsed JSON object whose fields have not been structurally validated yet. */
export type JsonRecord = Record<string, unknown>;

/** Minimal console surface used by CLI entry points and test doubles. */
export interface CliIo {
  log(message: string): void;
  error(message: string): void;
}

/** Source kind tracked in `golang-lock.json`. */
export type UpgradeKind = "go" | "module";

/** Whether a source advances automatically or only reports new releases. */
export type UpgradeMode = "update" | "notify";

/** A watched upstream source after its scope key (`id`) is attached. */
export interface UpgradeSource {
  id: string;
  name: string;
  kind: UpgradeKind;
  series: string;
  pinned: string;
  lastUpdatedAt: string;
  sourceUrl: string;
  skills: string[];
  module?: string;
  repo?: string;
  mode?: UpgradeMode;
  ignore?: string[];
}

/** Source entry stored inside a lock scope (the scope key is the source id). */
export type ScopeSource = Omit<UpgradeSource, "id">;

/** One scope in `golang-lock.json`. */
export interface UpgradeScope {
  branch: string;
  labels: string[];
  skills: string[];
  lastUpdatedAt: string;
  sources: Record<string, ScopeSource>;
}

/** Root `golang-lock.json` shape. */
export interface UpgradeLock {
  $schema: string;
  version: string;
  scopes: Record<string, UpgradeScope>;
}

/** Notice kind emitted by detection. */
export type NoticeKind = "new-line" | "notify";

/** Auto-updatable release entry written to `pending.json`. */
export interface PendingUpdate {
  id: string;
  name: string;
  kind: UpgradeKind;
  from: string;
  to: string;
  releaseDate: string | null;
  releaseUrl: string;
  compareUrl: string | null;
  packageUrl: string;
  sourceUrl: string;
  skills: string[];
  allowedPaths: string[];
}

/** Notice entry written to `pending.json` for human review. */
export interface PendingNotice {
  id: string;
  name: string;
  kind: NoticeKind;
  version: string;
  supported: string;
  skills: string[];
  title: string;
  body: string;
  releaseUrl: string;
  sourceUrl: string;
}

/** `pending.json` shape produced by `tools/skill-upgrades/detect.ts`. */
export interface PendingContext {
  scope: string;
  lockPath: string;
  lockVersion: string;
  checkedAt: string;
  updates: PendingUpdate[];
  notices: PendingNotice[];
  counts: { updates: number; notices: number };
}

/** A `git diff --name-status` entry. */
export interface NameStatusEntry {
  status: string;
  path: string;
  from?: string;
}
