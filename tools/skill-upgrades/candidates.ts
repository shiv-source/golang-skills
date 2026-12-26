// Upstream candidate fetching (fetches, retries, Go releases, module proxy, GitHub releases).

import type { JsonRecord, UpgradeSource } from "./types.ts";
import { GITHUB_RELEASES_BASE, GO_RELEASES_URL, PROXY_BASE } from "./constants.ts";
import { HttpStatusError, SkillUpgradeError, errorMessage, errorStatus } from "./errors.ts";
import { isRecord } from "./utils.ts";
import { compareVersions, isIgnored, isStableVersion } from "./version.ts";

function delay(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise<void>((resolveDelay) => setTimeout(resolveDelay, ms));
}

export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new SkillUpgradeError("mapLimit limit must be a positive integer");
  }
  const results: R[] = new Array(items.length);
  let next = 0;
  const workerCount = Math.min(limit, items.length);
  const workers: Array<Promise<void>> = [];
  for (let workerIndex = 0; workerIndex < workerCount; workerIndex += 1) {
    workers.push(
      (async () => {
        while (true) {
          const index = next;
          next += 1;
          if (index >= items.length) {
            return;
          }
          const item = items[index];
          if (item === undefined) {
            throw new SkillUpgradeError(`mapLimit index out of range: ${index}`);
          }
          results[index] = await mapper(item, index);
        }
      })(),
    );
  }
  await Promise.all(workers);
  return results;
}

/** Minimal response surface used to keep fetch injectable in tests. */
interface FetchResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}

/** Injectable fetch signature matching the subset of global `fetch` used here. */
export type FetchImpl = (
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<FetchResponse>;

/** Resolved retry/timeout options for `fetchText` and `fetchJson`. */
export interface FetchOptions {
  fetchImpl: FetchImpl;
  retries: number;
  timeoutMs: number;
  retryDelayMs: number;
  headers?: Record<string, string>;
  label: string;
}

/** Caller-supplied options for `detect`. */
export interface DetectOptions {
  fetchImpl?: FetchImpl;
  retries?: number;
  timeoutMs?: number;
  retryDelayMs?: number;
  githubToken?: string;
  warn?: (message: string) => void;
  lockPath?: string;
  checkedAt?: string;
}

/** Options after defaults are applied inside `detect`. */
export interface ResolvedDetectOptions {
  fetchImpl: FetchImpl;
  retries: number;
  timeoutMs: number;
  retryDelayMs: number;
  githubToken?: string;
  warn: (message: string) => void;
}

async function fetchText(url: string, options: FetchOptions): Promise<string> {
  const { fetchImpl, retries, timeoutMs, retryDelayMs, headers = {}, label } = options;
  const totalRetries = Math.max(0, Math.trunc(retries));
  let lastError: unknown;
  for (let attempt = 0; attempt <= totalRetries; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        headers: { "User-Agent": "golang-skills-upgrade", ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        // Preserve the status so callers can treat 404 as a reachable, empty source.
        throw new HttpStatusError(response.status);
      }
      return await response.text();
    } catch (error) {
      lastError = error;
      if (errorStatus(error) === 404 || attempt === totalRetries) {
        break;
      }
      await delay(retryDelayMs);
    }
  }
  const wrapped = new SkillUpgradeError(`${label}: request failed: ${errorMessage(lastError)} (${url})`);
  const status = errorStatus(lastError);
  if (status !== undefined) {
    wrapped.status = status;
  }
  throw wrapped;
}

export async function fetchJson(url: string, options: FetchOptions): Promise<unknown> {
  const text = await fetchText(url, options);
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new SkillUpgradeError(`${options.label}: invalid JSON from ${url}: ${errorMessage(error)}`);
  }
}

export function fetchOptions(source: UpgradeSource, options: ResolvedDetectOptions): FetchOptions {
  return {
    fetchImpl: options.fetchImpl,
    retries: options.retries,
    timeoutMs: options.timeoutMs,
    retryDelayMs: options.retryDelayMs,
    label: `source ${source.id}`,
  };
}

export async function goCandidates(
  source: UpgradeSource,
  options: ResolvedDetectOptions,
  cache: Map<string, Promise<unknown>>,
): Promise<string[]> {
  const cacheKey = GO_RELEASES_URL;
  let pending = cache.get(cacheKey);
  if (pending === undefined) {
    pending = fetchJson(GO_RELEASES_URL, { ...fetchOptions(source, options), label: "Go releases" });
    cache.set(cacheKey, pending);
  }
  const payload = await pending;
  if (!Array.isArray(payload)) {
    throw new SkillUpgradeError(`source ${source.id}: unexpected Go releases payload`);
  }
  return payload
    .filter(
      (entry): entry is JsonRecord & { version: string } =>
        isRecord(entry) && entry.stable === true && typeof entry.version === "string",
    )
    .map((entry) => entry.version.replace(/^go/, ""))
    .filter((version) => isStableVersion(version) && !isIgnored(version, source.ignore));
}

export async function githubReleaseTags(source: UpgradeSource, options: ResolvedDetectOptions): Promise<string[]> {
  if (!source.repo) {
    return [];
  }
  const url = `${GITHUB_RELEASES_BASE}/${source.repo}/releases?per_page=100`;
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
  if (options.githubToken) {
    headers.Authorization = `Bearer ${options.githubToken}`;
  }
  let payload: unknown;
  try {
    payload = await fetchJson(url, {
      ...fetchOptions(source, options),
      headers,
      label: `source ${source.id} releases`,
    });
  } catch (error) {
    if (error instanceof SkillUpgradeError && error.status === 404) {
      return [];
    }
    throw error;
  }
  if (!Array.isArray(payload)) {
    throw new SkillUpgradeError(`source ${source.id}: unexpected GitHub releases payload`);
  }
  return payload
    .filter(
      (release): release is JsonRecord => isRecord(release) && release.draft !== true && release.prerelease !== true,
    )
    .map((release) => release.tag_name)
    .filter((tag): tag is string => isStableVersion(tag, { requireV: true }));
}

export async function moduleCandidates(source: UpgradeSource, options: ResolvedDetectOptions): Promise<string[]> {
  const modulePath = source.module;
  if (modulePath === undefined) {
    throw new SkillUpgradeError(`source ${source.id}: module source is missing module`);
  }
  const listUrl = `${PROXY_BASE}/${modulePath}/@v/list`;
  const [text, releaseVersions] = await Promise.all([
    fetchText(listUrl, fetchOptions(source, options)),
    githubReleaseTags(source, options),
  ]);
  const proxyVersions = text
    .split(/\s+/)
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .filter((version) => isStableVersion(version) && version.startsWith("v"));
  return [...new Set([...proxyVersions, ...releaseVersions])].filter((version) => !isIgnored(version, source.ignore));
}

export function maxVersion(versions: string[]): string | undefined {
  let best: string | undefined;
  for (const version of versions) {
    if (best === undefined || compareVersions(version, best) > 0) {
      best = version;
    }
  }
  return best;
}
