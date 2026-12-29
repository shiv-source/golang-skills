// Cross-scope release finding collection for weekly issue notifications.

import type { ReleaseFinding, ReleaseOccurrence, UpgradeKind, UpgradeLock, UpgradeSource } from "./types.ts";
import { detect, releaseUrls } from "./detect.ts";
import type { FetchImpl } from "./candidates.ts";
import { compareVersions, inSeries } from "./version.ts";

function versionParts(value: string): number[] {
  return value
    .replace(/^go/, "")
    .replace(/^v/, "")
    .split(".")
    .map((part) => Number(part));
}

/** Remove a trailing Go major-version module suffix when it is v2 or newer. */
export function moduleIdentity(modulePath: string): string {
  return modulePath.replace(/\/v(\d+)$/, (match, raw: string) => (Number(raw) >= 2 ? "" : match));
}

/** Return the configured series or the stable target line for a newer release. */
export function releaseLine(kind: UpgradeKind, series: string, version: string): string {
  if (inSeries(version, series)) {
    return series;
  }
  const versionPartsList = versionParts(version);
  if (kind === "go") {
    return versionPartsList.slice(0, 2).join(".");
  }
  const seriesParts = versionParts(series);
  const seriesMajor = seriesParts[0] ?? 0;
  const versionMajor = versionPartsList[0] ?? 0;
  if (versionMajor > seriesMajor) {
    return `v${versionMajor}`;
  }
  return `v${versionMajor}.${versionPartsList[1] ?? 0}`;
}

interface Candidate {
  upstream: string;
  scope: string;
  source: UpgradeSource;
  version: string;
  line: string;
  legacyTitle: string | null;
}

interface MutableFinding {
  upstream: string;
  kind: UpgradeKind;
  line: string;
  available: string;
  representative: Candidate;
  candidates: Candidate[];
}

function candidateKey(candidate: Candidate): string {
  return `${candidate.upstream}:${candidate.line}`;
}

function createFinding(group: MutableFinding): ReleaseFinding {
  const { representative, available, candidates } = group;
  const occurrenceMap = new Map<string, ReleaseOccurrence>();
  for (const candidate of candidates) {
    const occurrenceKey = `${candidate.scope}\u0000${candidate.source.id}`;
    if (!occurrenceMap.has(occurrenceKey)) {
      occurrenceMap.set(occurrenceKey, {
        scope: candidate.scope,
        id: candidate.source.id,
        pinned: candidate.source.pinned,
        series: candidate.source.series,
        mode: candidate.source.mode ?? "update",
        skills: [...candidate.source.skills].sort(),
      });
    }
  }
  const occurrences = [...occurrenceMap.values()].sort(
    (left, right) => left.scope.localeCompare(right.scope) || left.id.localeCompare(right.id),
  );
  const skills = [...new Set(occurrences.flatMap((occurrence) => occurrence.skills))].sort();
  const links = releaseUrls(representative.source, representative.source.pinned, available);
  return {
    key: `${group.upstream}:${group.line}`,
    name: representative.source.name,
    kind: group.kind,
    line: group.line,
    available,
    withinSeries: occurrences.some((occurrence) => inSeries(available, occurrence.series)),
    occurrences,
    skills,
    legacyTitles: [
      ...new Set(
        candidates.map((candidate) => candidate.legacyTitle).filter((title): title is string => title !== null),
      ),
    ].sort(),
    releaseUrl: links.releaseUrl,
    compareUrl: links.compareUrl,
    packageUrl: links.packageUrl,
  };
}

function mergeByLine(candidates: Candidate[]): Map<string, MutableFinding> {
  const groups = new Map<string, MutableFinding>();
  for (const candidate of candidates) {
    const key = candidateKey(candidate);
    const existing = groups.get(key);
    if (existing === undefined) {
      groups.set(key, {
        upstream: candidate.upstream,
        kind: candidate.source.kind,
        line: candidate.line,
        available: candidate.version,
        representative: candidate,
        candidates: [candidate],
      });
      continue;
    }
    existing.candidates.push(candidate);
    const versionOrder = compareVersions(candidate.version, existing.available);
    if (versionOrder > 0) {
      existing.available = candidate.version;
      existing.representative = candidate;
    } else if (
      versionOrder === 0 &&
      compareVersions(candidate.source.pinned, existing.representative.source.pinned) > 0
    ) {
      existing.representative = candidate;
    }
  }
  return groups;
}

/** Collect and merge release findings for every lock scope. */
export async function collectReleaseFindings(
  lock: UpgradeLock,
  options: { fetchImpl?: FetchImpl; githubToken?: string; lockPath?: string; warn?: (message: string) => void },
): Promise<ReleaseFinding[]> {
  const candidates: Candidate[] = [];
  for (const scopeName of Object.keys(lock.scopes).sort()) {
    const pending = await detect(lock, scopeName, {
      fetchImpl: options.fetchImpl,
      githubToken: options.githubToken,
      lockPath: options.lockPath,
      warn: options.warn,
    });
    for (const update of pending.updates) {
      const source = lock.scopes[scopeName]?.sources[update.id];
      if (source === undefined) {
        continue;
      }
      const version = update.to;
      const module = source.module;
      const upstream = source.kind === "go" ? "go" : `module:${moduleIdentity(module ?? "")}`;
      candidates.push({
        upstream,
        scope: scopeName,
        source: { id: update.id, ...source },
        version,
        line: releaseLine(source.kind, source.series, version),
        legacyTitle: null,
      });
    }
    for (const notice of pending.notices) {
      const source = lock.scopes[scopeName]?.sources[notice.id];
      if (source === undefined) {
        continue;
      }
      const version = notice.version;
      const module = source.module;
      const upstream = source.kind === "go" ? "go" : `module:${moduleIdentity(module ?? "")}`;
      candidates.push({
        upstream,
        scope: scopeName,
        source: { id: notice.id, ...source },
        version,
        line: releaseLine(source.kind, source.series, version),
        legacyTitle: notice.title,
      });
    }
  }

  let groups = mergeByLine(candidates);
  // Recompute keys from the merged available version until no group changes line.
  for (let pass = 0; pass < 4; pass += 1) {
    let changed = false;
    for (const [key, group] of groups) {
      const line = releaseLine(group.kind, group.representative.source.series, group.available);
      if (line !== group.line) {
        changed = true;
        group.line = line;
      }
      if (`${group.upstream}:${group.line}` !== key) {
        changed = true;
      }
    }
    if (!changed) {
      break;
    }
    groups = mergeByLine(
      [...groups.values()].flatMap((group) =>
        group.candidates.map((candidate) => ({ ...candidate, line: group.line })),
      ),
    );
  }

  return [...groups.values()].map(createFinding).sort((left, right) => left.key.localeCompare(right.key));
}
