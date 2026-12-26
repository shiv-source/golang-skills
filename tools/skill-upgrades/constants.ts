// Shared constants and repository paths for the skill-upgrade tooling.

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { UpgradeKind, UpgradeMode } from "./types.ts";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(SCRIPT_DIR, "../..");

export const GO_RELEASES_URL = "https://go.dev/dl/?mode=json&include=all";
export const PROXY_BASE = "https://proxy.golang.org";
export const GITHUB_RELEASES_BASE = "https://api.github.com/repos";
export const DEFAULT_TIMEOUT_MS = 20_000;
export const DEFAULT_RETRIES = 2;
export const DEFAULT_RETRY_DELAY_MS = 1_000;
export const FETCH_CONCURRENCY = 4;
export const LOCK_SCHEMA_REF = "./schema/golang-lock.schema.json";
export const LOCK_VERSION = "1.0.0";
export const LOCK_ROOT_KEYS = ["$schema", "version", "scopes"];
export const LOCK_SCOPE_KEYS = ["branch", "labels", "skills", "lastUpdatedAt", "sources"];
export const LEGACY_CONFIG_KEYS = ["scope", "branch", "labels", "skills", "sources"];
export const LEGACY_SOURCE_KEYS = [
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
export const SOURCE_REQUIRED_KEYS = ["name", "kind", "series", "pinned", "lastUpdatedAt", "sourceUrl", "skills"];
export const UPGRADE_KINDS = ["go", "module"] as const satisfies readonly UpgradeKind[];
export const UPGRADE_MODES = ["update", "notify"] as const satisfies readonly UpgradeMode[];
export const SOURCE_URL_HOSTS = new Set(["go.dev", "github.com", "raw.githubusercontent.com", "pkg.go.dev"]);
export const SAFE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
export const BRANCH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
export const SCOPE_SLUG_RE = /^[a-z][a-z0-9-]*$/;
export const SOURCE_ID_RE = /^[a-z0-9][a-z0-9.-]*$/;
export const REPO_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
export const MODULE_RE = /^[A-Za-z0-9][A-Za-z0-9._~-]*(?:\/[A-Za-z0-9][A-Za-z0-9._~-]*)*$/;
export const GO_VERSION_RE = /^\d+(?:\.\d+)*$/;
export const MODULE_VERSION_RE = /^v\d+(?:\.\d+)*$/;
export const ISO_UTC_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{3}))?Z$/;
export const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;
