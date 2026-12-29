// GitHub REST client for weekly release issue synchronization.

import type { IssueWriteClient, JsonRecord, ReleaseIssueDraft, TrackedIssue } from "./types.ts";
import { isRecord } from "./utils.ts";

const API_BASE = "https://api.github.com";
const API_VERSION = "2022-11-28";

function issueNumber(value: number): number {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`invalid GitHub issue number: ${String(value)}`);
  }
  return value;
}

/** Minimal GitHub issue client using the ephemeral Actions token. */
export class GitHubIssues implements IssueWriteClient {
  private readonly token: string;
  private readonly repository: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: { token: string; repository: string; fetchImpl?: typeof fetch }) {
    if (!/^[^/\s]+\/[^/\s]+$/.test(options.repository)) {
      throw new Error(`invalid GitHub repository (expected owner/name): ${options.repository}`);
    }
    this.token = options.token;
    this.repository = options.repository;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async request(method: string, path: string, payload?: JsonRecord): Promise<unknown> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": API_VERSION,
      "User-Agent": "golang-skills-release-notify",
    };
    if (payload !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    let response: Response;
    try {
      response = await this.fetchImpl(`${API_BASE}/repos/${this.repository}${path}`, {
        method,
        headers,
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
    } catch (error) {
      throw new Error(
        `GitHub issues request failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    const text = await response.text();
    if (!response.ok) {
      let message = text.trim();
      try {
        const parsed: unknown = JSON.parse(text);
        if (isRecord(parsed) && typeof parsed.message === "string") {
          message = parsed.message;
        }
      } catch {
        // Keep the raw response text as the message.
      }
      message = message.replaceAll(this.token, "<redacted>");
      throw new Error(`GitHub issues request failed (${response.status}): ${message || "no response body"}`);
    }
    if (text.trim() === "") {
      return undefined;
    }
    return JSON.parse(text) as unknown;
  }

  async listTrackedIssues(): Promise<TrackedIssue[]> {
    const issues: TrackedIssue[] = [];
    for (let page = 1; ; page += 1) {
      const payload = await this.request(
        "GET",
        `/issues?state=all&labels=deps&per_page=100&page=${page}`,
      );
      if (!Array.isArray(payload)) {
        throw new Error("GitHub issues request returned a non-array payload");
      }
      for (const raw of payload) {
        if (!isRecord(raw) || (raw.pull_request !== undefined && raw.pull_request !== null)) {
          continue;
        }
        if (
          typeof raw.number !== "number" ||
          (raw.state !== "open" && raw.state !== "closed") ||
          typeof raw.title !== "string" ||
          (raw.body !== null && typeof raw.body !== "string")
        ) {
          throw new Error("GitHub issues request returned an invalid issue entry");
        }
        const labels = Array.isArray(raw.labels)
          ? raw.labels
              .map((label) => (isRecord(label) && typeof label.name === "string" ? label.name : null))
              .filter((name): name is string => name !== null)
          : [];
        issues.push({
          number: raw.number,
          state: raw.state,
          title: raw.title,
          body: raw.body ?? "",
          labels,
        });
      }
      if (payload.length < 100) {
        return issues;
      }
    }
  }

  async createIssue(draft: ReleaseIssueDraft): Promise<number> {
    const payload = await this.request("POST", "/issues", {
      title: draft.title,
      body: draft.body,
      labels: draft.labels,
    });
    if (!isRecord(payload) || typeof payload.number !== "number") {
      throw new Error("GitHub issue creation returned no issue number");
    }
    return issueNumber(payload.number);
  }

  async updateIssue(number: number, draft: ReleaseIssueDraft): Promise<void> {
    await this.request("PATCH", `/issues/${issueNumber(number)}`, {
      title: draft.title,
      body: draft.body,
      labels: draft.labels,
    });
  }

  async reopenIssue(number: number, draft: ReleaseIssueDraft, comment: string): Promise<void> {
    const issue = issueNumber(number);
    await this.request("POST", `/issues/${issue}/comments`, { body: comment });
    await this.request("PATCH", `/issues/${issue}`, {
      state: "open",
      title: draft.title,
      body: draft.body,
      labels: draft.labels,
    });
  }

  async closeIssue(number: number, comment: string): Promise<void> {
    const issue = issueNumber(number);
    await this.request("POST", `/issues/${issue}/comments`, { body: comment });
    await this.request("PATCH", `/issues/${issue}`, { state: "closed" });
  }
}
