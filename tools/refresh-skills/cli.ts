#!/usr/bin/env node
// Finalize or verify a vendored-skill refresh produced by `npx skills update`.
//
// Updates from the official CLI land in the working tree, then this command
// validates the lock and skill hashes, records the new shared commit in the
// owner docs, and rejects paths outside the lock-listed skill folders and
// metadata files. Run this entry point with tsx; modules keep erasable
// TypeScript syntax so they also work with Node's native type stripping.

import { realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import type { CliIo } from "./types.ts";
import { RefreshError, errorMessage } from "./errors.ts";
import { finalize, verify } from "./finalize.ts";
import { loadLock, lockState } from "./lock.ts";
import { allowedPathSpecs } from "./paths.ts";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, "../..");
const USAGE =
  "usage: npx tsx tools/refresh-skills/cli.ts <finalize --old <sha> | commit | info | verify | paths> [root]";

function parseCliArgs(argv: string[]) {
  return parseArgs({
    args: argv,
    options: {
      old: { type: "string" },
      root: { type: "string" },
    },
    allowPositionals: true,
  });
}

type CliOptions =
  | { command: "finalize"; old: string; root: string }
  | { command: "commit" | "info" | "verify" | "paths"; root: string };

function readCliOptions({ values, positionals }: ReturnType<typeof parseCliArgs>): CliOptions | null {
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

function reportCliError(error: unknown, io: CliIo): number {
  if (!(error instanceof RefreshError)) {
    throw error;
  }
  io.error(`refresh-skills: ${error.message}`);
  return 1;
}

function runWithErrors(action: () => void, io: CliIo): number {
  try {
    action();
    return 0;
  } catch (error) {
    return reportCliError(error, io);
  }
}

function runFinalize({ root, old }: { root: string; old: string }, io: CliIo): number {
  return runWithErrors(() => {
    const newSha = finalize(root, old);
    io.log(`Synced pinned commit documentation to ${newSha}`);
  }, io);
}

function runCommit({ root }: { root: string }, io: CliIo): number {
  return runWithErrors(() => io.log(lockState(loadLock(root)).commit), io);
}

function runInfo({ root }: { root: string }, io: CliIo): number {
  return runWithErrors(() => io.log(JSON.stringify(lockState(loadLock(root)))), io);
}

function runVerify({ root }: { root: string }, io: CliIo): number {
  return runWithErrors(() => {
    const state = verify(root);
    io.log(`Verified lock, hashes, pinned docs, and changed paths (${state.skills.length} skills).`);
  }, io);
}

function runPaths({ root }: { root: string }, io: CliIo): number {
  return runWithErrors(() => {
    const { skills } = lockState(loadLock(root));
    io.log(allowedPathSpecs(skills).join("\n"));
  }, io);
}

function runCommand(options: CliOptions, io: CliIo): number {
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

/** CLI entry point; returns the process exit code instead of exiting. */
export function main(argv: string[] = process.argv.slice(2), io: CliIo = console): number {
  let parsed: ReturnType<typeof parseCliArgs>;
  try {
    parsed = parseCliArgs(argv);
  } catch (error) {
    io.error(`refresh-skills: ${errorMessage(error)}`);
    return 2;
  }
  const options = readCliOptions(parsed);
  if (options === null) {
    io.error(USAGE);
    return 2;
  }
  return runCommand(options, io);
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
  process.exitCode = main();
}
