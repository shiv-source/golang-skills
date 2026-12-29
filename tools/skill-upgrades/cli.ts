#!/usr/bin/env node
// Detect same-line upstream releases, validate the versioned lock, apply pins,
// and guard the paths an automated skill-upgrade PR may change.
//
// Runtime self-containment: this command and the modules it imports use only
// `node:*` builtins and type-only local modules. The publisher snapshots the
// whole tools/skill-upgrades directory from HEAD and runs guard commands with
// plain Node (never npx/workspace bins) before any workspace tooling executes.

import { realpathSync, writeFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import type { CliIo } from "./types.ts";
import { REPO_ROOT } from "./constants.ts";
import { detect } from "./detect.ts";
import { notifyReleases } from "./notify-releases.ts";
import { SkillUpgradeError, errorMessage } from "./errors.ts";
import { deepEqual, guardChanges, guardPatch, parseNameStatus } from "./guard.ts";
import { loadLock, serializeLock } from "./lock.ts";
import { applyPins } from "./pending.ts";
import { validateLock } from "./schema.ts";
import { isRecord, readJson, readText, writeText } from "./utils.ts";

const USAGE = [
  "usage: npx tsx tools/skill-upgrades/cli.ts <command> [options]",
  "  validate --lock <path> [--root <dir>]",
  "  detect --lock <path> --scope <name> [--out <file>] [--root <dir>]",
  "  notify-releases --lock <path> [--out <file>] [--dry-run] [--root <dir>]",
  "  apply-pins --lock <path> --scope <name> --pending <file> [--root <dir>]",
  "  guard --lock <path> --scope <name> --pending <file> --changed <file> [--base-lock <file>] [--root <dir>]",
  "  guard-patch --lock <path> --lock-path <path> --scope <name> --pending <file> --changed <file> [--root <dir>]",
].join("\n");

function resolveRoot(rootOption: string | undefined): string {
  return rootOption ? resolve(rootOption) : REPO_ROOT;
}

function relativeLockPath(root: string, lockOption: string): string {
  const absolute = isAbsolute(lockOption) ? lockOption : resolve(root, lockOption);
  return relative(root, absolute).split(sep).join("/");
}

function appendOutputs(outputs: Record<string, string | number>): void {
  const target = process.env.GITHUB_OUTPUT;
  if (!target) {
    return;
  }
  const lines: string[] = [];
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

interface BaseCliOptions {
  root?: string;
  out?: string;
}

interface ValidateCliOptions extends BaseCliOptions {
  command: "validate";
  lock: string;
}

interface DetectCliOptions extends BaseCliOptions {
  command: "detect";
  lock: string;
  scope: string;
}

interface NotifyReleasesCliOptions extends BaseCliOptions {
  command: "notify-releases";
  lock: string;
  "dry-run"?: boolean;
}

interface ApplyPinsCliOptions extends BaseCliOptions {
  command: "apply-pins";
  lock: string;
  scope: string;
  pending: string;
}

interface GuardCliOptions extends BaseCliOptions {
  command: "guard";
  lock: string;
  scope: string;
  pending: string;
  changed: string;
  "base-lock"?: string;
}

interface GuardPatchCliOptions extends BaseCliOptions {
  command: "guard-patch";
  lock: string;
  "lock-path": string;
  scope: string;
  pending: string;
  changed: string;
}

type CliOptions =
  | ValidateCliOptions
  | DetectCliOptions
  | NotifyReleasesCliOptions
  | ApplyPinsCliOptions
  | GuardCliOptions
  | GuardPatchCliOptions;

function runValidate(options: ValidateCliOptions, io: CliIo): number {
  const root = resolveRoot(options.root);
  const lockPath = isAbsolute(options.lock) ? options.lock : resolve(root, options.lock);
  const lock = loadLock(lockPath);
  validateLock(lock, root);
  const scopeCount = Object.keys(lock.scopes).length;
  const sourceCount = Object.values(lock.scopes).reduce((count, scope) => count + Object.keys(scope.sources).length, 0);
  io.log(`Lock is valid (${scopeCount} scopes, ${sourceCount} sources).`);
  return 0;
}

async function runDetect(options: DetectCliOptions, io: CliIo): Promise<number> {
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

async function runNotifyReleases(options: NotifyReleasesCliOptions, io: CliIo): Promise<number> {
  const root = resolveRoot(options.root);
  const lockPath = isAbsolute(options.lock) ? options.lock : resolve(root, options.lock);
  const token = process.env.GITHUB_TOKEN;
  const repository = process.env.GITHUB_REPOSITORY;
  if (!token) {
    throw new SkillUpgradeError("notify-releases requires the GITHUB_TOKEN environment variable");
  }
  if (!repository) {
    throw new SkillUpgradeError("notify-releases requires the GITHUB_REPOSITORY environment variable");
  }
  const lock = loadLock(lockPath);
  validateLock(lock, root);
  const dryRun = options["dry-run"] === true;
  const result = await notifyReleases({
    lock,
    lockPath: relativeLockPath(root, options.lock),
    token,
    repository,
    dryRun,
    warning: (message) => io.error(message),
  });
  if (options.out) {
    writeText(options.out, `${JSON.stringify(result, null, 2)}\n`);
  }
  const actionCount = result.actions.filter((action) => action.action !== "noop").length;
  if (dryRun) {
    io.log(
      `Dry run: planned ${actionCount} issue action(s) for ${result.findings.length} finding(s); no writes performed.`,
    );
  } else {
    io.log(`Applied ${actionCount} issue action(s) for ${result.findings.length} finding(s).`);
  }
  for (const action of result.actions) {
    switch (action.action) {
      case "noop":
        io.log(`  noop: issue #${action.issueNumber} (${action.key})`);
        break;
      case "create":
        io.log(`  create: ${action.draft.key} ${action.draft.available}`);
        break;
      case "adopt":
      case "update":
      case "reopen":
        io.log(`  ${action.action}: issue #${action.issueNumber} (${action.draft.key} ${action.draft.available})`);
        break;
      case "close":
      case "close-duplicate":
        io.log(`  ${action.action}: issue #${action.issueNumber} (${action.key})`);
        break;
    }
  }
  return 0;
}

function runApplyPins(options: ApplyPinsCliOptions, io: CliIo): number {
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
  const pendingUpdates = isRecord(pending) && Array.isArray(pending.updates) ? pending.updates.length : 0;
  io.log(`Applied ${pendingUpdates} pin update(s) to ${relativeLockPath(root, options.lock)} (${options.scope}).`);
  return 0;
}

function runGuard(options: GuardCliOptions, io: CliIo): number {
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

function runGuardPatch(options: GuardPatchCliOptions, io: CliIo): number {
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

const CLI_OPTIONS = {
  lock: { type: "string" },
  scope: { type: "string" },
  "lock-path": { type: "string" },
  "base-lock": { type: "string" },
  out: { type: "string" },
  pending: { type: "string" },
  changed: { type: "string" },
  root: { type: "string" },
  "dry-run": { type: "boolean" },
} as const;

function requiredOption(value: string | undefined, key: string, command: string): string {
  if (value === undefined || value === "") {
    throw new SkillUpgradeError(`${command} requires --${key}`);
  }
  return value;
}

function parseCliArgs(argv: string[]): CliOptions {
  const parsed = parseArgs({
    args: argv,
    allowPositionals: true,
    options: CLI_OPTIONS,
  });
  if (parsed.positionals.length !== 1) {
    throw new SkillUpgradeError("exactly one command is required");
  }
  const command = parsed.positionals[0];
  if (command === undefined) {
    throw new SkillUpgradeError("exactly one command is required");
  }
  const values = parsed.values;
  switch (command) {
    case "validate":
      return {
        command,
        lock: requiredOption(values.lock, "lock", command),
        root: values.root,
        out: values.out,
      };
    case "detect":
      return {
        command,
        lock: requiredOption(values.lock, "lock", command),
        scope: requiredOption(values.scope, "scope", command),
        root: values.root,
        out: values.out,
      };
    case "notify-releases":
      return {
        command,
        lock: requiredOption(values.lock, "lock", command),
        root: values.root,
        out: values.out,
        "dry-run": values["dry-run"],
      };
    case "apply-pins":
      return {
        command,
        lock: requiredOption(values.lock, "lock", command),
        scope: requiredOption(values.scope, "scope", command),
        pending: requiredOption(values.pending, "pending", command),
        root: values.root,
        out: values.out,
      };
    case "guard":
      return {
        command,
        lock: requiredOption(values.lock, "lock", command),
        scope: requiredOption(values.scope, "scope", command),
        pending: requiredOption(values.pending, "pending", command),
        changed: requiredOption(values.changed, "changed", command),
        root: values.root,
        out: values.out,
        "base-lock": values["base-lock"],
      };
    case "guard-patch":
      return {
        command,
        lock: requiredOption(values.lock, "lock", command),
        "lock-path": requiredOption(values["lock-path"], "lock-path", command),
        scope: requiredOption(values.scope, "scope", command),
        pending: requiredOption(values.pending, "pending", command),
        changed: requiredOption(values.changed, "changed", command),
        root: values.root,
        out: values.out,
      };
    default:
      throw new SkillUpgradeError(`unknown command: ${command}`);
  }
}

/** CLI entry point; resolves to the process exit code instead of exiting. */
export async function main(argv: string[] = process.argv.slice(2), io: CliIo = console): Promise<number> {
  let options: CliOptions;
  try {
    options = parseCliArgs(argv);
  } catch (error) {
    io.error(`skill-upgrades: ${errorMessage(error)}`);
    io.error(USAGE);
    return 2;
  }
  try {
    switch (options.command) {
      case "validate":
        return runValidate(options, io);
      case "detect":
        return await runDetect(options, io);
      case "notify-releases":
        return await runNotifyReleases(options, io);
      case "apply-pins":
        return runApplyPins(options, io);
      case "guard":
        return runGuard(options, io);
      case "guard-patch":
        return runGuardPatch(options, io);
      default: {
        const unreachable: never = options;
        io.error(`skill-upgrades: unknown command: ${String(unreachable)}`);
        return 2;
      }
    }
  } catch (error) {
    io.error(`skill-upgrades: ${error instanceof SkillUpgradeError ? error.message : String(error)}`);
    return 1;
  }
}

function isDirectRun(): boolean {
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
