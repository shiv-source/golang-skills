// Version parsing, comparison, and series matching for skill upgrades.

import { SkillUpgradeError } from "./errors.ts";

function normalizedParts(value: unknown): number[] | null {
  if (typeof value !== "string") {
    return null;
  }
  const bare = value.replace(/^go/, "").replace(/^v/, "");
  const core = bare.split("-")[0];
  if (core === undefined || !/^\d+(?:\.\d+)*$/.test(core)) {
    return null;
  }
  return core.split(".").map((part) => Number(part));
}

/** Compare two version strings (`go1.27.6`/`1.27.6`/`v1.21.0`) numerically. */
export function compareVersions(left: string, right: string): number {
  const a = normalizedParts(left);
  const b = normalizedParts(right);
  if (a === null || b === null) {
    throw new SkillUpgradeError(`invalid version comparison: ${left} vs ${right}`);
  }
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0);
    if (diff !== 0) {
      return diff > 0 ? 1 : -1;
    }
  }
  return 0;
}

/** Return whether `version` falls inside the supported `series` prefix. */
export function inSeries(version: string, series: string): boolean {
  const versionParts = normalizedParts(version);
  const seriesParts = normalizedParts(series);
  if (versionParts === null || seriesParts === null || versionParts.length < seriesParts.length) {
    return false;
  }
  return seriesParts.every((part, index) => versionParts[index] === part);
}

export function isStableVersion(value: unknown, { requireV = false }: { requireV?: boolean } = {}): boolean {
  if (typeof value !== "string" || value.includes("-")) {
    return false;
  }
  if (requireV && !value.startsWith("v")) {
    return false;
  }
  return normalizedParts(value) !== null;
}

export function isIgnored(version: string, ignore: string[] | undefined): boolean {
  if (!ignore || ignore.length === 0) {
    return false;
  }
  const candidate = version.replace(/^go/, "").replace(/^v/, "");
  return ignore.some((entry) => entry === version || entry.replace(/^go/, "").replace(/^v/, "") === candidate);
}

export function versionLine(version: string, series: string): string {
  const seriesParts = normalizedParts(series);
  const versionParts = normalizedParts(version);
  if (seriesParts === null || versionParts === null) {
    return version;
  }
  const line = versionParts.slice(0, seriesParts.length).join(".");
  return version.startsWith("v") ? `v${line}` : line;
}
