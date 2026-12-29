// Detection of same-line updates and notices for one golang-lock scope.

import type { NoticeKind, PendingContext, PendingNotice, PendingUpdate, UpgradeSource } from "./types.ts";
import {
  DEFAULT_RETRIES,
  DEFAULT_RETRY_DELAY_MS,
  DEFAULT_TIMEOUT_MS,
  FETCH_CONCURRENCY,
  PROXY_BASE,
} from "./constants.ts";
import {
  type DetectOptions,
  type ResolvedDetectOptions,
  fetchJson,
  fetchOptions,
  goCandidates,
  mapLimit,
  maxVersion,
  moduleCandidates,
} from "./candidates.ts";
import { SkillUpgradeError, errorMessage } from "./errors.ts";
import { validateTimestamp } from "./validation.ts";
import { validateLockSchema } from "./schema.ts";
import { hasOwn, isRecord } from "./utils.ts";
import { compareVersions, inSeries, versionLine } from "./version.ts";

interface ReleaseUrls {
  releaseUrl: string;
  compareUrl: string | null;
  packageUrl: string;
}

export function releaseUrls(source: UpgradeSource, from: string, to: string): ReleaseUrls {
  if (source.kind === "go") {
    return {
      releaseUrl: `https://go.dev/doc/devel/release#go${to}`,
      compareUrl: null,
      packageUrl: `https://go.dev/dl/#go${to}`,
    };
  }
  const modulePath = source.module;
  if (modulePath === undefined) {
    throw new SkillUpgradeError(`source ${source.id}: module source is missing module`);
  }
  const packageUrl = `https://pkg.go.dev/${modulePath}@${to}`;
  if (source.repo) {
    return {
      releaseUrl: `https://github.com/${source.repo}/releases/tag/${to}`,
      compareUrl: `https://github.com/${source.repo}/compare/${from}...${to}`,
      packageUrl,
    };
  }
  return { releaseUrl: packageUrl, compareUrl: null, packageUrl };
}

async function releaseDate(
  source: UpgradeSource,
  version: string,
  options: ResolvedDetectOptions,
): Promise<string | null> {
  if (source.kind === "go") {
    return null;
  }
  const modulePath = source.module;
  if (modulePath === undefined) {
    return null;
  }
  const url = `${PROXY_BASE}/${modulePath}/@v/${version}.info`;
  try {
    const payload = await fetchJson(url, fetchOptions(source, options));
    return isRecord(payload) && typeof payload.Time === "string" && payload.Time !== "" ? payload.Time : null;
  } catch (error) {
    options.warn(`warning: ${errorMessage(error)}`);
    return null;
  }
}

function makeNotice(
  source: UpgradeSource,
  version: string,
  kind: NoticeKind,
  lockPath: string,
  scopeName: string,
): PendingNotice {
  const { releaseUrl, compareUrl, packageUrl } = releaseUrls(source, source.pinned, version);
  const titlePrefix = kind === "new-line" ? "new stable line" : "notify-only update";
  const title =
    kind === "new-line"
      ? `chore(deps): review ${source.name} ${versionLine(version, source.series)} (supported ${source.series})`
      : `chore(deps): review ${source.name} ${version} (notify-only)`;
  const skillList = [...source.skills]
    .sort()
    .map((skill) => `- \`skills/${skill}/\``)
    .join("\n");
  const links = [
    `- Source: ${source.sourceUrl}`,
    `- Release: ${releaseUrl}`,
    compareUrl ? `- Compare: ${compareUrl}` : null,
    `- Package: ${packageUrl}`,
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n");
  const decision =
    kind === "new-line"
      ? [
          "A newer stable release exists outside the configured supported series. This needs a human design decision (new migration hop, version-floor rewrite, or explicit support policy); the automated updater will not edit skills for it.",
          "",
          `When adopting the new line, update \`scopes.${scopeName}.sources.${source.id}\` (series and pinned) in \`${lockPath || "golang-lock.json"}\` and the affected skill docs in the same PR.`,
        ].join("\n")
      : [
          "A newer in-series release is available for a notify-only pin. This pin is a frozen source/evidence snapshot, so it is not auto-edited.",
          "",
          "Re-verify the source facts manually and update the skill or the lock if the pin should move.",
        ].join("\n");
  const body = [
    `Source: ${source.name} (\`${source.id}\`), ${titlePrefix}`,
    "",
    `- Pinned: \`${source.pinned}\` (series \`${source.series}\`)`,
    `- Available: \`${version}\``,
    links,
    "",
    "Affected skills:",
    "",
    skillList,
    "",
    decision,
    "",
  ].join("\n");
  return {
    id: source.id,
    name: source.name,
    kind,
    version,
    supported: source.series,
    skills: [...source.skills].sort(),
    title,
    body,
    releaseUrl,
    sourceUrl: source.sourceUrl,
  };
}

/** Detect same-line updates and notices for one lock scope. */
export async function detect(lock: unknown, scopeName: string, options: DetectOptions = {}): Promise<PendingContext> {
  validateLockSchema(lock);
  const scope = lock.scopes[scopeName];
  if (!hasOwn(lock.scopes, scopeName) || scope === undefined) {
    throw new SkillUpgradeError(`unknown scope: ${scopeName}`);
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const resolved: ResolvedDetectOptions = {
    fetchImpl,
    retries: options.retries ?? DEFAULT_RETRIES,
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    retryDelayMs: options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS,
    githubToken: options.githubToken,
    warn: options.warn ?? (() => {}),
  };
  const lockPath = options.lockPath ?? "";
  const checkedAt = validateTimestamp(options.checkedAt ?? new Date().toISOString(), "pending checkedAt");
  const cache = new Map<string, Promise<unknown>>();
  const groups = new Map<string, UpgradeSource[]>();
  const sources: UpgradeSource[] = Object.entries(scope.sources).map(([id, source]) => ({ id, ...source }));
  for (const source of sources) {
    const key = source.kind === "go" ? "go" : `module:${source.module}`;
    let group = groups.get(key);
    if (group === undefined) {
      group = [];
      groups.set(key, group);
    }
    group.push(source);
  }
  const groupResults = await mapLimit([...groups.values()], FETCH_CONCURRENCY, async (groupSources) => {
    const candidates = await Promise.all(
      groupSources.map((source) =>
        source.kind === "go" ? goCandidates(source, resolved, cache) : moduleCandidates(source, resolved),
      ),
    );
    return { sources: groupSources, candidates };
  });
  const notices: PendingNotice[] = [];
  const pendingUpdates: Array<{
    source: UpgradeSource;
    to: string;
    fields: Omit<PendingUpdate, "releaseDate">;
  }> = [];
  for (const { sources: groupSources, candidates } of groupResults) {
    const candidatesBySource = new Map<UpgradeSource, string[]>();
    groupSources.forEach((source, index) => {
      const sourceCandidates = candidates[index];
      if (sourceCandidates === undefined) {
        throw new SkillUpgradeError(`source ${source.id}: missing candidate result`);
      }
      candidatesBySource.set(source, sourceCandidates);
    });
    const supportedSeries = groupSources.map((source) => source.series);
    const representative = groupSources.reduce((best, source) =>
      compareVersions(source.pinned, best.pinned) > 0 ? source : best,
    );
    const allCandidates = [...new Set(groupSources.flatMap((source) => candidatesBySource.get(source) ?? []))];
    const newerOutOfSeries = maxVersion(
      allCandidates.filter(
        (version) =>
          !supportedSeries.some((series) => inSeries(version, series)) &&
          compareVersions(version, representative.pinned) > 0,
      ),
    );
    if (newerOutOfSeries !== undefined) {
      notices.push(makeNotice(representative, newerOutOfSeries, "new-line", lockPath, scopeName));
    }
    for (const source of groupSources) {
      const sourceCandidates = candidatesBySource.get(source) ?? [];
      const latestInSeries = maxVersion(sourceCandidates.filter((version) => inSeries(version, source.series)));
      const newerInSeries =
        latestInSeries !== undefined && compareVersions(latestInSeries, source.pinned) > 0 ? latestInSeries : undefined;
      if (newerInSeries === undefined) {
        continue;
      }
      if ((source.mode ?? "update") === "notify") {
        notices.push(makeNotice(source, newerInSeries, "notify", lockPath, scopeName));
        continue;
      }
      const urls = releaseUrls(source, source.pinned, newerInSeries);
      const skills = [...source.skills].sort();
      pendingUpdates.push({
        source,
        to: newerInSeries,
        fields: {
          id: source.id,
          name: source.name,
          kind: source.kind,
          from: source.pinned,
          to: newerInSeries,
          releaseUrl: urls.releaseUrl,
          compareUrl: urls.compareUrl,
          packageUrl: urls.packageUrl,
          sourceUrl: source.sourceUrl,
          skills,
          allowedPaths: skills.map((skill) => `skills/${skill}`),
        },
      });
    }
  }
  const updates: PendingUpdate[] = await mapLimit(
    pendingUpdates,
    FETCH_CONCURRENCY,
    async ({ source, to, fields }) => ({
      id: fields.id,
      name: fields.name,
      kind: fields.kind,
      from: fields.from,
      to: fields.to,
      releaseDate: await releaseDate(source, to, resolved),
      releaseUrl: fields.releaseUrl,
      compareUrl: fields.compareUrl,
      packageUrl: fields.packageUrl,
      sourceUrl: fields.sourceUrl,
      skills: fields.skills,
      allowedPaths: fields.allowedPaths,
    }),
  );
  return {
    scope: scopeName,
    lockPath,
    lockVersion: lock.version,
    checkedAt,
    updates,
    notices,
    counts: { updates: updates.length, notices: notices.length },
  };
}
