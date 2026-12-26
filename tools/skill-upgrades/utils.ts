// Filesystem, JSON, and object helpers for the skill-upgrade tooling.

import { readFileSync, writeFileSync } from "node:fs";

import type { JsonRecord } from "./types.ts";
import { SkillUpgradeError, errorMessage } from "./errors.ts";

export function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function hasOwn(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

export function readText(path: string, label: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    throw new SkillUpgradeError(`unable to read ${label}: ${errorMessage(error)}`);
  }
}

export function readJson(path: string, label: string): unknown {
  const text = readText(path, label);
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new SkillUpgradeError(`${label} is not valid JSON: ${errorMessage(error)}`);
  }
}

export function writeText(path: string, text: string): void {
  try {
    writeFileSync(path, text, "utf8");
  } catch (error) {
    throw new SkillUpgradeError(`unable to write ${path}: ${errorMessage(error)}`);
  }
}
