// Orchestrate weekly release finding collection and issue synchronization.

import type { IssueSyncAction, IssueWriteClient, ReleaseFinding, UpgradeLock } from "./types.ts";
import { collectReleaseFindings } from "./release-findings.ts";
import { planIssueSync } from "./release-issues.ts";
import { GitHubIssues } from "./github-issues.ts";

export const REOPEN_COMMENT = "A newer release in this line is now available.";
export const CLOSE_COMMENT =
  "Closing automatically: pinned versions in golang-lock.json now cover the reported release.";
export const DUPLICATE_CLOSE_COMMENT = "Closing as a duplicate of the active release issue.";

export interface NotifyReleasesResult {
  findings: ReleaseFinding[];
  actions: IssueSyncAction[];
  applied: boolean;
}

/** Collect all findings before listing or mutating issues. */
export async function notifyReleases(options: {
  lock: UpgradeLock;
  lockPath: string;
  token: string;
  repository: string;
  dryRun: boolean;
  fetchImpl?: typeof fetch;
  client?: IssueWriteClient;
  warning?: (message: string) => void;
}): Promise<NotifyReleasesResult> {
  const findings = await collectReleaseFindings(options.lock, {
    fetchImpl: options.fetchImpl,
    githubToken: options.token,
    lockPath: options.lockPath,
    warn: options.warning,
  });
  const client =
    options.client ??
    new GitHubIssues({
      token: options.token,
      repository: options.repository,
      fetchImpl: options.fetchImpl,
    });
  const issues = await client.listTrackedIssues();
  const actions = planIssueSync(findings, issues);
  if (!options.dryRun) {
    for (const action of actions) {
      await applyAction(client, action);
    }
  }
  return { findings, actions, applied: !options.dryRun };
}

async function applyAction(client: IssueWriteClient, action: IssueSyncAction): Promise<void> {
  switch (action.action) {
    case "create":
      await client.createIssue(action.draft);
      return;
    case "adopt":
    case "update":
      await client.updateIssue(action.issueNumber, action.draft);
      return;
    case "reopen":
      await client.reopenIssue(action.issueNumber, action.draft, REOPEN_COMMENT);
      return;
    case "close":
      await client.closeIssue(action.issueNumber, CLOSE_COMMENT);
      return;
    case "close-duplicate":
      await client.closeIssue(action.issueNumber, DUPLICATE_CLOSE_COMMENT);
      return;
    case "noop":
      return;
    default: {
      const unreachable: never = action;
      throw new Error(`unknown issue sync action: ${JSON.stringify(unreachable)}`);
    }
  }
}
