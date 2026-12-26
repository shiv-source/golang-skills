// Shared fixtures and helpers for skill-upgrade tests.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import type { CliIo } from "../types.ts";
import { serializeLock } from "../lock.ts";

export const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
export const TS = "2026-12-26T15:00:00Z";
export const LATER = "2026-12-26T18:00:00Z";
export const LOCK_PATH = "golang-lock.json";
export const SCHEMA_PATH = "schema/golang-lock.schema.json";

// Fixtures are deliberately mutated with invalid values throughout the suite,
// so they use permissive record types instead of the validated domain types.
export type TestLock = Record<string, any> & { $schema: any; version: any; scopes: Record<string, any> };
export type TestUpdate = Record<string, any> & {
  id: string;
  from: string;
  to: string;
  skills: string[];
  allowedPaths?: string[];
};
export type TestFetch = (
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<Response>;

export function write(root: string, relative: string, text: string): void {
  const path = join(root, relative);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, "utf8");
}

export function makeLock(): TestLock {
  return {
    $schema: "./schema/golang-lock.schema.json",
    version: "1.0.0",
    scopes: {
      golang: {
        branch: "chore/upgrade-golang-skills",
        labels: ["golang", "golang-migration"],
        skills: ["golang", "golang-migration"],
        lastUpdatedAt: TS,
        sources: {
          "go-1.27": {
            name: "Go",
            kind: "go",
            series: "1.27",
            pinned: "1.27.5",
            lastUpdatedAt: TS,
            sourceUrl: "https://go.dev/doc/devel/release",
            skills: ["golang", "golang-migration"],
          },
          viper: {
            name: "Viper",
            kind: "module",
            module: "github.com/spf13/viper",
            repo: "spf13/viper",
            series: "v1.21",
            pinned: "v1.21.0",
            lastUpdatedAt: TS,
            sourceUrl: "https://github.com/spf13/viper",
            skills: ["golang"],
          },
        },
      },
      packages: {
        branch: "chore/upgrade-package-skills",
        labels: ["golang-cobra", "golang-echo", "golang-echo-migration", "golang-jose"],
        skills: ["golang-cobra", "golang-echo", "golang-echo-migration", "golang-jose"],
        lastUpdatedAt: TS,
        sources: {
          cobra: {
            name: "Cobra",
            kind: "module",
            module: "github.com/spf13/cobra",
            repo: "spf13/cobra",
            series: "v1.10",
            pinned: "v1.10.2",
            lastUpdatedAt: TS,
            sourceUrl: "https://github.com/spf13/cobra",
            skills: ["golang-cobra"],
          },
          "echo-v5.5": {
            name: "Echo",
            kind: "module",
            module: "github.com/labstack/echo/v5",
            repo: "labstack/echo",
            series: "v5.5",
            pinned: "v5.5.0",
            lastUpdatedAt: TS,
            sourceUrl: "https://github.com/labstack/echo",
            skills: ["golang-echo", "golang-echo-migration"],
          },
          viper: {
            name: "Viper",
            kind: "module",
            module: "github.com/spf13/viper",
            repo: "spf13/viper",
            series: "v1.21",
            pinned: "v1.21.0",
            lastUpdatedAt: TS,
            sourceUrl: "https://github.com/spf13/viper",
            skills: ["golang-cobra"],
          },
        },
      },
    },
  };
}

export function makePending(
  scope: string,
  updates: TestUpdate[],
  overrides: Record<string, any> = {},
): Record<string, any> {
  return {
    scope,
    lockPath: LOCK_PATH,
    lockVersion: "1.0.0",
    checkedAt: TS,
    updates: updates.map((update) => ({
      ...update,
      skills: [...update.skills].sort(),
      allowedPaths: update.allowedPaths ?? [...update.skills].sort().map((skill) => `skills/${skill}`),
    })),
    notices: [],
    counts: { updates: updates.length, notices: 0 },
    ...overrides,
  };
}

export function goUpdate(overrides: Record<string, any> = {}): TestUpdate {
  return {
    id: "go-1.27",
    from: "1.27.5",
    to: "1.27.6",
    skills: ["golang", "golang-migration"],
    ...overrides,
  };
}

export function viperUpdate(overrides: Record<string, any> = {}): TestUpdate {
  return {
    id: "viper",
    from: "v1.21.0",
    to: "v1.21.1",
    skills: ["golang"],
    ...overrides,
  };
}

export function cobraUpdate(overrides: Record<string, any> = {}): TestUpdate {
  return {
    id: "cobra",
    from: "v1.10.2",
    to: "v1.10.3",
    skills: ["golang-cobra"],
    ...overrides,
  };
}

export function setupRepo(t: TestContext, lock: TestLock = makeLock()): string {
  const root = mkdtempSync(join(tmpdir(), "skill-upgrades-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, "skills/golang/SKILL.md", "Go 1.27.5 and Viper v1.21.0.\n");
  write(root, "skills/golang-migration/SKILL.md", "Destination go1.27.5.\n");
  write(root, "skills/golang-cobra/SKILL.md", "Cobra v1.10.2 and Viper v1.21.0.\n");
  write(root, "skills/golang-echo/SKILL.md", "Echo v5.5.0.\n");
  write(root, "skills/golang-echo-migration/SKILL.md", "Echo v5.5.0.\n");
  write(root, "skills/golang-jose/SKILL.md", "Go 1.27.5.\n");
  write(root, LOCK_PATH, serializeLock(lock));
  return root;
}

export function response(body: string, status = 200): Response {
  return new Response(body, { status });
}

export function fixtureFetch(routes: Record<string, any>): TestFetch & { calls: string[] } {
  const calls: string[] = [];
  const fetchImpl = (async (url: string): Promise<Response> => {
    calls.push(String(url));
    const handler = routes[String(url)];
    if (!handler) {
      throw new Error(`unexpected fetch: ${url}`);
    }
    if (typeof handler === "function") {
      return handler(url);
    }
    return response(typeof handler === "string" ? handler : JSON.stringify(handler));
  }) as unknown as TestFetch & { calls: string[] };
  fetchImpl.calls = calls;
  return fetchImpl;
}

export function silentIo(): { logs: string[]; errors: string[]; io: CliIo } {
  const logs: string[] = [];
  const errors: string[] = [];
  return {
    logs,
    errors,
    io: {
      log: (message: string) => logs.push(message),
      error: (message: string) => errors.push(message),
    },
  };
}

export function scopeSlice(serialized: string, scopeName: string): string {
  const marker = `    "${scopeName}": {`;
  const start = serialized.indexOf(marker);
  if (start < 0) {
    throw new Error(`scope ${scopeName} not found`);
  }
  let depth = 0;
  for (let index = serialized.indexOf("{", start); index < serialized.length; index += 1) {
    if (serialized[index] === "{") {
      depth += 1;
    } else if (serialized[index] === "}") {
      depth -= 1;
      if (depth === 0) {
        return serialized.slice(start, index + 1);
      }
    }
  }
  throw new Error(`scope ${scopeName} not closed`);
}

export function loadSchema(): any {
  return JSON.parse(readFileSync(join(REPO_ROOT, SCHEMA_PATH), "utf8"));
}

export function collectRefs(value: unknown, refs: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectRefs(item, refs);
    }
  } else if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (key === "$ref" && typeof child === "string") {
        refs.push(child);
      }
      collectRefs(child, refs);
    }
  }
  return refs;
}

export function resolveSchemaRef(schema: any, ref: string): any {
  assert.match(ref, /^#\/\$defs\//);
  const parts = ref
    .slice(2)
    .split("/")
    .map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"));
  let current = schema;
  for (const part of parts) {
    assert.ok(current && Object.prototype.hasOwnProperty.call(current, part), `unresolved schema ref ${ref}`);
    current = current[part];
  }
  return current;
}

export const GO_URL = "https://go.dev/dl/?mode=json&include=all";
export const VIPER_LIST = "https://proxy.golang.org/github.com/spf13/viper/@v/list";
export const VIPER_INFO = "https://proxy.golang.org/github.com/spf13/viper/@v/v1.21.1.info";
export const VIPER_RELEASES = "https://api.github.com/repos/spf13/viper/releases?per_page=100";
export const COBRA_LIST = "https://proxy.golang.org/github.com/spf13/cobra/@v/list";
export const COBRA_INFO = "https://proxy.golang.org/github.com/spf13/cobra/@v/v1.10.3.info";
export const COBRA_RELEASES = "https://api.github.com/repos/spf13/cobra/releases?per_page=100";
export const ECHO_RELEASES = "https://api.github.com/repos/labstack/echo/releases?per_page=100";

export function goPayload(versions: string[]): Array<{ version: string; stable: boolean }> {
  return versions.map((version) => ({ version: `go${version}`, stable: !version.includes("-") }));
}

export function golangOnlyLock(sources: Record<string, any>[], overrides: Record<string, any> = {}): TestLock {
  const lock = makeLock();
  lock.scopes.golang!.sources = Object.fromEntries(
    sources.map(({ id, ...source }) => [id, { lastUpdatedAt: TS, ...source }]),
  );
  lock.scopes.golang!.lastUpdatedAt = TS;
  Object.assign(lock.scopes.golang!, overrides);
  return lock;
}

export function packagesOnlyLock(sources: Record<string, any>[], overrides: Record<string, any> = {}): TestLock {
  const lock = makeLock();
  lock.scopes.packages!.sources = Object.fromEntries(
    sources.map(({ id, ...source }) => [id, { lastUpdatedAt: TS, ...source }]),
  );
  lock.scopes.packages!.lastUpdatedAt = TS;
  Object.assign(lock.scopes.packages!, overrides);
  return lock;
}
