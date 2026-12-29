// Tests for weekly release notification orchestration.

import assert from "node:assert/strict";
import test from "node:test";

import { DUPLICATE_CLOSE_COMMENT, notifyReleases } from "../notify-releases.ts";
import { RELEASE_MARKER_PREFIX, renderReleaseIssue } from "../release-issues.ts";
import type { IssueWriteClient, ReleaseIssueDraft, TrackedIssue } from "../types.ts";
import { fixtureFetch, response } from "./helpers.ts";

const LIST_URL = "https://proxy.golang.org/example.com/pkg/@v/list";
const CLOSE_COMMENT = "Closing automatically: pinned versions in golang-lock.json now cover the reported release.";
const REOPEN_COMMENT = "A newer release in this line is now available.";

class FakeIssueClient implements IssueWriteClient {
  issues: TrackedIssue[] = [];
  calls: string[] = [];
  mutations = 0;
  failList = false;
  private nextNumber = 100;

  async listTrackedIssues(): Promise<TrackedIssue[]> {
    this.calls.push("list");
    if (this.failList) {
      throw new Error("list failed");
    }
    return this.issues.map((issue) => ({ ...issue, labels: [...issue.labels] }));
  }

  async createIssue(draft: ReleaseIssueDraft): Promise<number> {
    this.calls.push("create");
    this.mutations += 1;
    const number = this.nextNumber;
    this.nextNumber += 1;
    this.issues.push({
      number,
      state: "open",
      title: draft.title,
      body: draft.body,
      labels: [...draft.labels],
    });
    return number;
  }

  async updateIssue(number: number, draft: ReleaseIssueDraft): Promise<void> {
    this.calls.push(`update:${number}`);
    this.mutations += 1;
    this.change(number, (issue) => {
      issue.title = draft.title;
      issue.body = draft.body;
      issue.labels = [...draft.labels];
    });
  }

  async reopenIssue(number: number, draft: ReleaseIssueDraft, comment: string): Promise<void> {
    this.calls.push(`reopen:${number}:${comment}`);
    this.mutations += 1;
    this.change(number, (issue) => {
      issue.state = "open";
      issue.title = draft.title;
      issue.body = draft.body;
      issue.labels = [...draft.labels];
    });
  }

  async closeIssue(number: number, comment: string): Promise<void> {
    this.calls.push(`close:${number}:${comment}`);
    this.mutations += 1;
    this.change(number, (issue) => {
      issue.state = "closed";
    });
  }

  private change(number: number, update: (issue: TrackedIssue) => void): void {
    const issue = this.issues.find((candidate) => candidate.number === number);
    if (issue === undefined) {
      throw new Error(`missing fake issue ${number}`);
    }
    update(issue);
  }
}

function makeLock(): Record<string, any> {
  return {
    $schema: "./schema/golang-lock.schema.json",
    version: "1.0.0",
    scopes: {
      packages: {
        branch: "chore/upgrade-package-skills",
        labels: ["golang-cobra"],
        skills: ["golang-cobra"],
        lastUpdatedAt: "2026-12-26T16:19:25Z",
        sources: {
          pkg: {
            name: "Pkg",
            kind: "module",
            module: "example.com/pkg",
            series: "v1.0",
            pinned: "v1.0.0",
            lastUpdatedAt: "2026-12-26T16:19:25Z",
            sourceUrl: "https://pkg.go.dev/example.com/pkg",
            skills: ["golang-cobra"],
          },
        },
      },
    },
  };
}

function routes(versions: string[]): Record<string, any> {
  const result: Record<string, any> = { [LIST_URL]: `${versions.join("\n")}\n` };
  for (const version of versions) {
    if (version !== "v1.0.0") {
      result[`https://proxy.golang.org/example.com/pkg/@v/${version}.info`] = {
        Version: version,
        Time: "2026-12-20T00:00:00Z",
      };
    }
  }
  return result;
}

function options(client: FakeIssueClient, fetchImpl: ReturnType<typeof fixtureFetch>, dryRun = false) {
  return {
    lock: makeLock() as any,
    lockPath: "golang-lock.json",
    token: "token",
    repository: "owner/repo",
    dryRun,
    fetchImpl: fetchImpl as unknown as typeof fetch,
    client,
  };
}

test("a scan failure happens before the issue client is touched", async () => {
  const client = new FakeIssueClient();
  await assert.rejects(
    () => notifyReleases(options(client, fixtureFetch({ [LIST_URL]: () => response("not found", 404) }))),
    /request failed/,
  );
  assert.deepEqual(client.calls, []);
  assert.equal(client.mutations, 0);
});

test("a list failure leaves all issues untouched", async () => {
  const client = new FakeIssueClient();
  client.failList = true;
  await assert.rejects(
    () => notifyReleases(options(client, fixtureFetch(routes(["v1.0.0", "v1.0.1"])))),
    /list failed/,
  );
  assert.deepEqual(client.calls, ["list"]);
  assert.equal(client.mutations, 0);
});

test("create, idempotent second run, and in-place update", async () => {
  const client = new FakeIssueClient();
  const first = await notifyReleases(options(client, fixtureFetch(routes(["v1.0.0", "v1.0.1"]))));
  assert.equal(first.applied, true);
  assert.deepEqual(
    first.actions.map((action) => action.action),
    ["create"],
  );
  assert.deepEqual(client.calls, ["list", "create"]);
  assert.equal(client.issues.length, 1);
  assert.match(client.issues[0]!.body, /key=module:example\.com\/pkg:v1\.0 available=v1\.0\.1/);

  const second = await notifyReleases(options(client, fixtureFetch(routes(["v1.0.0", "v1.0.1"]))));
  assert.deepEqual(
    second.actions.map((action) => action.action),
    ["noop"],
  );
  assert.deepEqual(client.calls, ["list", "create", "list"]);
  assert.equal(client.mutations, 1);

  const third = await notifyReleases(options(client, fixtureFetch(routes(["v1.0.0", "v1.0.2"]))));
  assert.deepEqual(
    third.actions.map((action) => action.action),
    ["update"],
  );
  assert.deepEqual(client.calls, ["list", "create", "list", "list", "update:100"]);
  assert.match(client.issues[0]!.body, /available=v1\.0\.2/);
});

test("a matching monthly notice is adopted once and extra legacy notices are closed", async () => {
  const legacyTitle = "chore(deps): review Pkg v2.0 (supported v1.0)";
  const client = new FakeIssueClient();
  client.issues = [
    { number: 4, state: "open", title: legacyTitle, body: "monthly", labels: ["deps", "golang-cobra"] },
    { number: 9, state: "open", title: legacyTitle, body: "monthly duplicate", labels: ["deps", "golang-cobra"] },
    {
      number: 12,
      state: "open",
      title: "unrelated human issue",
      body: "do not touch",
      labels: ["question"],
    },
  ];
  const fetchImpl = fixtureFetch(routes(["v1.0.0", "v2.0.0"]));

  const result = await notifyReleases(options(client, fetchImpl));

  assert.deepEqual(
    result.actions.map((action) => action.action),
    ["adopt", "close-duplicate"],
  );
  assert.deepEqual(client.calls, ["list", "update:4", `close:9:${DUPLICATE_CLOSE_COMMENT}`]);
  assert.equal(client.issues.find((issue) => issue.number === 4)!.title, legacyTitle);
  assert.match(client.issues.find((issue) => issue.number === 4)!.body, /golang-skills-release-check/);
  assert.equal(client.issues.find((issue) => issue.number === 9)!.state, "closed");
  assert.equal(client.issues.find((issue) => issue.number === 12)!.body, "do not touch");

  const again = await notifyReleases(options(client, fetchImpl));
  assert.deepEqual(
    again.actions.map((action) => action.action),
    ["noop"],
  );
  assert.equal(client.calls.at(-1), "list");
});

test("duplicate open marked issues close without creating another", async () => {
  const client = new FakeIssueClient();
  await notifyReleases(options(client, fixtureFetch(routes(["v1.0.0", "v1.0.1"]))));
  const original = client.issues[0]!;
  client.issues.push({ ...original, number: 101 });
  client.calls = [];

  const result = await notifyReleases(options(client, fixtureFetch(routes(["v1.0.0", "v1.0.1"]))));

  assert.deepEqual(
    result.actions.map((action) => action.action),
    ["noop", "close-duplicate"],
  );
  assert.deepEqual(client.calls, ["list", `close:101:${DUPLICATE_CLOSE_COMMENT}`]);
  assert.equal(client.issues.length, 2);
});

test("dry-run lists issues and returns actions without mutating them", async () => {
  const client = new FakeIssueClient();
  const result = await notifyReleases(options(client, fixtureFetch(routes(["v1.0.0", "v1.0.1"])), true));
  assert.equal(result.applied, false);
  assert.deepEqual(
    result.actions.map((action) => action.action),
    ["create"],
  );
  assert.deepEqual(client.calls, ["list"]);
  assert.equal(client.mutations, 0);
  assert.equal(client.issues.length, 0);
});

test("closed issues are respected at the same version, reopened for newer ones, and closed when covered", async () => {
  const finding = (await notifyReleases(options(new FakeIssueClient(), fixtureFetch(routes(["v1.0.0", "v1.0.1"])))))
    .findings[0]!;
  const oldDraft = renderReleaseIssue(finding);
  const client = new FakeIssueClient();
  client.issues = [
    {
      number: 7,
      state: "closed",
      title: oldDraft.title,
      body: oldDraft.body,
      labels: [...oldDraft.labels],
    },
  ];

  const same = await notifyReleases(options(client, fixtureFetch(routes(["v1.0.0", "v1.0.1"]))));
  assert.deepEqual(
    same.actions.map((action) => action.action),
    ["noop"],
  );
  assert.deepEqual(client.calls, ["list"]);
  assert.equal(client.issues[0]!.state, "closed");

  client.calls = [];
  const newer = await notifyReleases(options(client, fixtureFetch(routes(["v1.0.0", "v1.0.2"]))));
  assert.deepEqual(
    newer.actions.map((action) => action.action),
    ["reopen"],
  );
  assert.deepEqual(client.calls, ["list", `reopen:7:${REOPEN_COMMENT}`]);
  assert.equal(client.issues[0]!.state, "open");
  assert.match(client.issues[0]!.body, /available=v1\.0\.2/);

  client.calls = [];
  const covered = await notifyReleases(options(client, fixtureFetch(routes(["v1.0.0"]))));
  assert.deepEqual(
    covered.actions.map((action) => action.action),
    ["close"],
  );
  assert.deepEqual(client.calls, ["list", `close:7:${CLOSE_COMMENT}`]);
  assert.equal(client.issues[0]!.state, "closed");
});

test("render marker helper remains compatible with the test fixtures", () => {
  assert.match(
    `${RELEASE_MARKER_PREFIX} key=module:example.com/pkg:v1.0 available=v1.0.1`,
    /golang-skills-release-check/,
  );
});
