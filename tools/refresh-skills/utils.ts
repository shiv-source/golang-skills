// Filesystem, JSON, and text helpers shared by the vendored-skill refresh modules.

import { readFileSync, writeFileSync } from "node:fs";

import type { JsonRecord } from "./types.ts";
import { RefreshError, errorMessage } from "./errors.ts";

/** Return whether a parsed JSON value is a plain object. */
export function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Throw unless `value` is a non-empty string. */
export function assertNonEmptyString(value: unknown, label: string): asserts value is string {
  if (typeof value !== "string" || value === "") {
    throw new RefreshError(`${label} must be a non-empty string`);
  }
}

/** Read a UTF-8 text file, wrapping filesystem failures as `RefreshError`. */
export function readText(path: string, label: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    throw new RefreshError(`unable to read ${label}: ${errorMessage(error)}`);
  }
}

/** Write a UTF-8 text file, wrapping filesystem failures as `RefreshError`. */
export function writeText(path: string, text: string, label: string): void {
  try {
    writeFileSync(path, text, "utf8");
  } catch (error) {
    throw new RefreshError(`unable to write ${label}: ${errorMessage(error)}`);
  }
}

/** Parse JSON text, wrapping syntax errors as `RefreshError`. */
export function parseJson(text: string, label: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new RefreshError(`${label} is not valid JSON: ${errorMessage(error)}`);
  }
}

/** Compare two strings by their UTF-8 byte order. */
export function compareUtf8(left: string, right: string): number {
  return Buffer.compare(Buffer.from(left, "utf8"), Buffer.from(right, "utf8"));
}
