// Tests for the GitHub issues REST client.

import assert from "node:assert/strict";
import test from "node:test";

import { GitHubIssues } from "../github-issues.ts";
import type { ReleaseIssueDraft } from "../types.ts";

interface RecordedRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function mockFetch(handler: (request: RecordedRequest) => Response | Promise<Response>): {
  calls: RecordedRequest[];
  fetchImpl: typeof fetch;
} {
  const calls: RecordedRequest[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    const request = { url, method: init?.method ?? "GET", headers, body };
    calls.push(request);
    return await handler(request);
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const draft: ReleaseIssueDraft = {
  key: "module:github.com/spf13/cobra:v1.10",
  available: "v1.10.3",
  title: "chore(deps): new Cobra v1.10 release available",
  body: "<!-- marker -->\nbody",
  labels: ["deps", "golang-cobra"],
};

test("lists paginated issues with auth headers and maps fields", async () => {
  const firstPage = [
    ...Array.from({ length: 99 }, (_, index) => ({
      number: index + 1,
      state: "open",
      title: `Issue ${index + 1}`,
      body: "body",
      labels: [{ name: "deps" }],
    })),
    { number: 100, state: "open", title: "Pull request", body: null, labels: [], pull_request: {} },
  ];
  const secondPage = [
    { number: 101, state: "closed", title: "Last", body: null, labels: [{ name: "deps" }, { name: "golang" }] },
  ];
  const { calls, fetchImpl } = mockFetch((request) => {
    const page = new URL(request.url).searchParams.get("page");
    return jsonResponse(page === "1" ? firstPage : secondPage);
  });
  const client = new GitHubIssues({ token: "secret-token", repository: "shiv-source/golang-skills", fetchImpl });

  const issues = await client.listTrackedIssues();

  assert.equal(calls.length, 2);
  assert.equal(
    calls[0]!.url,
    "https://api.github.com/repos/shiv-source/golang-skills/issues?state=all&labels=deps&per_page=100&page=1",
  );
  assert.equal(new URL(calls[1]!.url).searchParams.get("page"), "2");
  assert.equal(calls[0]!.headers.authorization, "Bearer secret-token");
  assert.equal(calls[0]!.headers.accept, "application/vnd.github+json");
  assert.equal(calls[0]!.headers["x-github-api-version"], "2022-11-28");
  assert.equal(issues.length, 100);
  assert.ok(!issues.some((issue) => issue.number === 100));
  assert.deepEqual(issues[99], {
    number: 101,
    state: "closed",
    title: "Last",
    body: "",
    labels: ["deps", "golang"],
  });
});

test("creates, updates, reopens, and closes issues through the expected endpoints", async () => {
  let nextNumber = 42;
  const { calls, fetchImpl } = mockFetch((request) => {
    if (request.method === "POST" && request.url.endsWith("/issues")) {
      return jsonResponse({ number: nextNumber++ }, 201);
    }
    return jsonResponse({});
  });
  const client = new GitHubIssues({ token: "t", repository: "owner/repo", fetchImpl });

  assert.equal(await client.createIssue(draft), 42);
  await client.updateIssue(42, draft);
  await client.reopenIssue(42, draft, "newer release");
  await client.closeIssue(42, "covered");

  assert.deepEqual(
    calls.map((call) => [call.method, call.url, call.body]),
    [
      [
        "POST",
        "https://api.github.com/repos/owner/repo/issues",
        { title: draft.title, body: draft.body, labels: draft.labels },
      ],
      [
        "PATCH",
        "https://api.github.com/repos/owner/repo/issues/42",
        { title: draft.title, body: draft.body, labels: draft.labels },
      ],
      ["POST", "https://api.github.com/repos/owner/repo/issues/42/comments", { body: "newer release" }],
      [
        "PATCH",
        "https://api.github.com/repos/owner/repo/issues/42",
        { state: "open", title: draft.title, body: draft.body, labels: draft.labels },
      ],
      ["POST", "https://api.github.com/repos/owner/repo/issues/42/comments", { body: "covered" }],
      ["PATCH", "https://api.github.com/repos/owner/repo/issues/42", { state: "closed" }],
    ],
  );
  for (const call of calls) {
    assert.equal(call.headers.authorization, "Bearer t");
  }
});

test("reports API status and response message without leaking the token", async () => {
  const { fetchImpl } = mockFetch(
    () => new Response(JSON.stringify({ message: "Bad credentials secret-token" }), { status: 401 }),
  );
  const client = new GitHubIssues({ token: "secret-token", repository: "owner/repo", fetchImpl });
  await assert.rejects(
    () => client.listTrackedIssues(),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /401/);
      assert.match(error.message, /Bad credentials/);
      assert.doesNotMatch(error.message, /secret-token/);
      return true;
    },
  );
});

test("rejects repositories that are not owner/name", () => {
  assert.throws(() => new GitHubIssues({ token: "t", repository: "owner" }), /repository/);
  assert.throws(() => new GitHubIssues({ token: "t", repository: "a/b/c" }), /repository/);
});
