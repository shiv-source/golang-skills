// Tests for cross-scope release finding collection.

import assert from "node:assert/strict";
import test from "node:test";

import { collectReleaseFindings, moduleIdentity, releaseLine } from "../release-findings.ts";
import { COBRA_INFO, COBRA_LIST, COBRA_RELEASES, ECHO_RELEASES, GO_URL, fixtureFetch, goPayload } from "./helpers.ts";

function proxyRoutes(module: string, versions: string[], releases: unknown = []): Record<string, any> {
  const routes: Record<string, any> = {
    [`https://proxy.golang.org/${module}/@v/list`]: `${versions.join("\n")}\n`,
    [`https://api.github.com/repos/example/mono/releases?per_page=100`]: releases,
  };
  for (const version of versions) {
    routes[`https://proxy.golang.org/${module}/@v/${version}.info`] = {
      Version: version,
      Time: "2026-12-20T00:00:00Z",
    };
  }
  return routes;
}

test("moduleIdentity strips only major module suffixes of v2 or newer", () => {
  assert.equal(moduleIdentity("github.com/labstack/echo/v5"), "github.com/labstack/echo");
  assert.equal(moduleIdentity("github.com/golangci/golangci-lint/v2"), "github.com/golangci/golangci-lint");
  assert.equal(moduleIdentity("github.com/spf13/cobra"), "github.com/spf13/cobra");
  assert.equal(moduleIdentity("example.com/pkg/v1"), "example.com/pkg/v1");
  assert.equal(moduleIdentity("example.com/pkg/v0"), "example.com/pkg/v0");
});

test("releaseLine preserves configured series and separates new lines by policy", () => {
  assert.equal(releaseLine("go", "1.27", "1.27.6"), "1.27");
  assert.equal(releaseLine("go", "1.27", "1.28.0"), "1.28");
  assert.equal(releaseLine("module", "v1.10", "v1.10.3"), "v1.10");
  assert.equal(releaseLine("module", "v1.10", "v1.11.0"), "v1.11");
  assert.equal(releaseLine("module", "v1.10", "v2.0.0"), "v2");
  assert.equal(releaseLine("module", "v0.62", "v0.63.0"), "v0.63");
  assert.equal(releaseLine("module", "v0.62", "v1.0.0"), "v1");
  assert.equal(releaseLine("module", "v5.5", "v6.0.0"), "v6");
});

test("an in-series module update produces a finding with the configured line", async () => {
  const lock = makeCobraLock();
  const before = structuredClone(lock);
  const fetchImpl = fixtureFetch({
    [GO_URL]: goPayload(["1.27.5"]),
    [COBRA_LIST]: "v1.10.2\nv1.10.3\n",
    [COBRA_INFO]: { Version: "v1.10.3", Time: "2026-12-20T00:00:00Z" },
    [COBRA_RELEASES]: [],
  });

  const findings = await collectReleaseFindings(lock as any, { fetchImpl, lockPath: "golang-lock.json" });

  assert.deepEqual(lock, before);
  assert.equal(findings.length, 1);
  assert.equal(findings[0]!.key, "module:github.com/spf13/cobra:v1.10");
  assert.equal(findings[0]!.line, "v1.10");
  assert.equal(findings[0]!.available, "v1.10.3");
  assert.equal(findings[0]!.withinSeries, true);
  assert.deepEqual(findings[0]!.legacyTitles, []);
  assert.deepEqual(findings[0]!.skills, ["golang-cobra"]);
  assert.equal(findings[0]!.releaseUrl, "https://github.com/spf13/cobra/releases/tag/v1.10.3");
  assert.equal(findings[0]!.compareUrl, "https://github.com/spf13/cobra/compare/v1.10.2...v1.10.3");
  assert.equal(findings[0]!.packageUrl, "https://pkg.go.dev/github.com/spf13/cobra@v1.10.3");
});

test("a shared source repeated across scopes merges into one finding with sorted skills", async () => {
  const lock = makeCobraLock();
  lock.scopes.golang!.sources.pflag = {
    name: "pflag",
    kind: "module",
    module: "github.com/spf13/pflag",
    series: "v1.1",
    pinned: "v1.1.0",
    lastUpdatedAt: lock.scopes.golang!.lastUpdatedAt,
    sourceUrl: "https://pkg.go.dev/github.com/spf13/pflag",
    skills: ["golang"],
  };
  lock.scopes.packages!.sources.pflag = {
    name: "pflag",
    kind: "module",
    module: "github.com/spf13/pflag",
    series: "v1.1",
    pinned: "v1.1.0",
    lastUpdatedAt: lock.scopes.packages!.lastUpdatedAt,
    sourceUrl: "https://pkg.go.dev/github.com/spf13/pflag",
    skills: ["golang-cobra"],
  };
  const fetchImpl = fixtureFetch({
    [GO_URL]: goPayload(["1.27.5"]),
    [COBRA_LIST]: "v1.10.2\n",
    [COBRA_RELEASES]: [],
    "https://proxy.golang.org/github.com/spf13/pflag/@v/list": "v1.1.0\nv1.1.1\n",
    "https://proxy.golang.org/github.com/spf13/pflag/@v/v1.1.1.info": {
      Version: "v1.1.1",
      Time: "2026-12-20T00:00:00Z",
    },
  });

  const findings = await collectReleaseFindings(lock as any, { fetchImpl });
  const pflag = findings.find((finding) => finding.key === "module:github.com/spf13/pflag:v1.1");

  assert.ok(pflag);
  assert.deepEqual(
    pflag.occurrences.map((occurrence) => occurrence.scope),
    ["golang", "packages"],
  );
  assert.deepEqual(pflag.skills, ["golang", "golang-cobra"]);
  assert.equal(pflag.packageUrl, "https://pkg.go.dev/github.com/spf13/pflag@v1.1.1");
});

test("Echo v6.0 and v6.1 share one unsupported-major key and keep the monthly legacy title", async () => {
  const lock = makeEchoLock();
  const baseRoutes = {
    "https://proxy.golang.org/github.com/labstack/echo/v5/@v/list": "v5.5.0\n",
    [ECHO_RELEASES]: [{ tag_name: "v6.0.0", draft: false, prerelease: false }],
  };
  const first = await collectReleaseFindings(lock as any, { fetchImpl: fixtureFetch(baseRoutes) });
  assert.equal(first.length, 1);
  assert.equal(first[0]!.key, "module:github.com/labstack/echo:v6");
  assert.equal(first[0]!.line, "v6");
  assert.equal(first[0]!.withinSeries, false);
  assert.deepEqual(first[0]!.legacyTitles, ["chore(deps): review Echo v6.0 (supported v5.5)"]);

  const second = await collectReleaseFindings(lock as any, {
    fetchImpl: fixtureFetch({
      [GO_URL]: goPayload(["1.27.5"]),
      ...baseRoutes,
      [ECHO_RELEASES]: [{ tag_name: "v6.1.0", draft: false, prerelease: false }],
    }),
  });
  assert.equal(second.length, 1);
  assert.equal(second[0]!.key, first[0]!.key);
  assert.equal(second[0]!.line, "v6");
  assert.equal(second[0]!.available, "v6.1.0");
});

test("Cobra keeps v1.11 separate from v1.10 and groups v2 into a major line", async () => {
  const lock = makeCobraLock();
  const minor = await collectReleaseFindings(lock as any, {
    fetchImpl: fixtureFetch({
      [GO_URL]: goPayload(["1.27.5"]),
      [COBRA_LIST]: "v1.10.2\nv1.11.0\n",
      [COBRA_RELEASES]: [],
    }),
  });
  assert.deepEqual(
    minor.map((finding) => [finding.key, finding.line]),
    [["module:github.com/spf13/cobra:v1.11", "v1.11"]],
  );

  const major = await collectReleaseFindings(lock as any, {
    fetchImpl: fixtureFetch({
      [GO_URL]: goPayload(["1.27.5"]),
      [COBRA_LIST]: "v1.10.2\n",
      [COBRA_RELEASES]: [{ tag_name: "v2.0.0", draft: false, prerelease: false }],
    }),
  });
  assert.deepEqual(
    major.map((finding) => [finding.key, finding.line, finding.withinSeries]),
    [["module:github.com/spf13/cobra:v2", "v2", false]],
  );
});

test("independent modules in one repository do not merge", async () => {
  const lock = makeCobraLock();
  lock.scopes.packages!.sources["mono-a"] = {
    name: "mono-a",
    kind: "module",
    module: "example.com/mono/a",
    repo: "example/mono",
    series: "v1.0",
    pinned: "v1.0.0",
    lastUpdatedAt: lock.scopes.packages!.lastUpdatedAt,
    sourceUrl: "https://github.com/example/mono",
    skills: ["golang-cobra"],
  };
  lock.scopes.packages!.sources["mono-b"] = {
    name: "mono-b",
    kind: "module",
    module: "example.com/mono/b",
    repo: "example/mono",
    series: "v1.0",
    pinned: "v1.0.0",
    lastUpdatedAt: lock.scopes.packages!.lastUpdatedAt,
    sourceUrl: "https://github.com/example/mono",
    skills: ["golang-cobra"],
  };
  const fetchImpl = fixtureFetch({
    [GO_URL]: goPayload(["1.27.5"]),
    [COBRA_LIST]: "v1.10.2\n",
    [COBRA_RELEASES]: [],
    ...proxyRoutes("example.com/mono/a", ["v1.0.0", "v1.0.1"]),
    ...proxyRoutes("example.com/mono/b", ["v1.0.0", "v1.0.1"]),
  });

  const findings = await collectReleaseFindings(lock as any, { fetchImpl });
  const keys = findings.map((finding) => finding.key).filter((key) => key.includes("example.com"));
  assert.deepEqual(keys.sort(), ["module:example.com/mono/a:v1.0", "module:example.com/mono/b:v1.0"]);
});

test("x/crypto without a repository is detected and linked through pkg.go.dev", async () => {
  const lock = makeCobraLock();
  lock.scopes.packages!.sources["x-crypto"] = {
    name: "x/crypto",
    kind: "module",
    module: "golang.org/x/crypto",
    series: "v0.62",
    pinned: "v0.62.0",
    lastUpdatedAt: lock.scopes.packages!.lastUpdatedAt,
    sourceUrl: "https://pkg.go.dev/golang.org/x/crypto",
    skills: ["golang-cobra"],
  };
  const fetchImpl = fixtureFetch({
    [GO_URL]: goPayload(["1.27.5"]),
    [COBRA_LIST]: "v1.10.2\n",
    [COBRA_RELEASES]: [],
    "https://proxy.golang.org/golang.org/x/crypto/@v/list": "v0.62.0\nv0.63.0\n",
    "https://proxy.golang.org/golang.org/x/crypto/@v/v0.63.0.info": {
      Version: "v0.63.0",
      Time: "2026-12-20T00:00:00Z",
    },
  });

  const findings = await collectReleaseFindings(lock as any, { fetchImpl });
  const crypto = findings.find((finding) => finding.name === "x/crypto");
  assert.ok(crypto);
  assert.equal(crypto.key, "module:golang.org/x/crypto:v0.63");
  assert.equal(crypto.releaseUrl, "https://pkg.go.dev/golang.org/x/crypto@v0.63.0");
  assert.equal(crypto.compareUrl, null);
  assert.equal(crypto.packageUrl, "https://pkg.go.dev/golang.org/x/crypto@v0.63.0");
});

test("prereleases and ignored versions do not produce findings", async () => {
  const lock = makeCobraLock();
  lock.scopes.packages!.sources.cobra.ignore = ["v1.10.4"];
  const fetchImpl = fixtureFetch({
    [GO_URL]: goPayload(["1.27.5"]),
    [COBRA_LIST]: "v1.10.2\nv1.10.3-rc1\nv1.10.4\n",
    [COBRA_RELEASES]: [],
  });

  const findings = await collectReleaseFindings(lock as any, { fetchImpl });
  assert.deepEqual(findings, []);
});

test("a stable Go release is collected alongside module releases", async () => {
  const lock = makeCobraLock();
  const fetchImpl = fixtureFetch({
    [GO_URL]: [
      { version: "go1.27.5", stable: true },
      { version: "go1.27.6", stable: true },
      { version: "go1.28.0-rc1", stable: false },
    ],
    [COBRA_LIST]: "v1.10.2\n",
    [COBRA_RELEASES]: [],
  });

  const findings = await collectReleaseFindings(lock as any, { fetchImpl });
  const go = findings.find((finding) => finding.kind === "go");
  assert.ok(go);
  assert.equal(go.key, "go:1.27");
  assert.equal(go.line, "1.27");
  assert.equal(go.releaseUrl, "https://go.dev/doc/devel/release#go1.27.6");
});

function makeCobraLock(): Record<string, any> {
  return {
    $schema: "./schema/golang-lock.schema.json",
    version: "1.0.0",
    scopes: {
      golang: {
        branch: "chore/upgrade-golang-skills",
        labels: ["golang", "golang-migration"],
        skills: ["golang", "golang-migration"],
        lastUpdatedAt: "2026-12-26T16:19:25Z",
        sources: {
          "go-1.27": {
            name: "Go",
            kind: "go",
            series: "1.27",
            pinned: "1.27.5",
            lastUpdatedAt: "2026-12-26T16:19:25Z",
            sourceUrl: "https://go.dev/doc/devel/release",
            skills: ["golang", "golang-migration"],
          },
        },
      },
      packages: {
        branch: "chore/upgrade-package-skills",
        labels: ["golang-cobra"],
        skills: ["golang-cobra"],
        lastUpdatedAt: "2026-12-26T16:19:25Z",
        sources: {
          cobra: {
            name: "Cobra",
            kind: "module",
            module: "github.com/spf13/cobra",
            repo: "spf13/cobra",
            series: "v1.10",
            pinned: "v1.10.2",
            lastUpdatedAt: "2026-12-26T16:19:25Z",
            sourceUrl: "https://github.com/spf13/cobra",
            skills: ["golang-cobra"],
          },
        },
      },
    },
  };
}

function makeEchoLock(): Record<string, any> {
  return {
    $schema: "./schema/golang-lock.schema.json",
    version: "1.0.0",
    scopes: {
      packages: {
        branch: "chore/upgrade-package-skills",
        labels: ["golang-echo"],
        skills: ["golang-echo"],
        lastUpdatedAt: "2026-12-26T16:19:25Z",
        sources: {
          "echo-v5.5": {
            name: "Echo",
            kind: "module",
            module: "github.com/labstack/echo/v5",
            repo: "labstack/echo",
            series: "v5.5",
            pinned: "v5.5.0",
            lastUpdatedAt: "2026-12-26T16:19:25Z",
            sourceUrl: "https://github.com/labstack/echo",
            skills: ["golang-echo"],
          },
        },
      },
    },
  };
}
