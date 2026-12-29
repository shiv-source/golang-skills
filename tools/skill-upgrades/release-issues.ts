// Render release issue content and plan idempotent GitHub issue synchronization.

import type { IssueSyncAction, ReleaseFinding, ReleaseIssueDraft, TrackedIssue } from "./types.ts";
import { compareVersions } from "./version.ts";

export const RELEASE_MARKER_PREFIX = "golang-skills-release-check";

const MARKER_RE = /<!-- golang-skills-release-check key=(\S+) available=(\S+) -->/;
const MONTHLY_AVAILABLE_RE = /^- Available: `([^`]+)`$/m;

function matchesMonthlyTitle(title: string, finding: ReleaseFinding): boolean {
  if (finding.legacyTitles.includes(title)) {
    return true;
  }
  const prefix = `chore(deps): review ${finding.name} `;
  if (!title.startsWith(prefix)) {
    return false;
  }
  for (const occurrence of finding.occurrences) {
    if (!finding.withinSeries) {
      const suffix = ` (supported ${occurrence.series})`;
      if (title.endsWith(suffix) && title.length > prefix.length + suffix.length) {
        return true;
      }
    } else if (occurrence.mode === "notify") {
      const suffix = " (notify-only)";
      if (title.endsWith(suffix) && title.length > prefix.length + suffix.length) {
        return true;
      }
    }
  }
  return false;
}

function monthlyAvailableVersion(body: string): string | null {
  const match = MONTHLY_AVAILABLE_RE.exec(body);
  return match?.[1] ?? null;
}

function labelsFor(finding: ReleaseFinding): string[] {
  return ["deps", ...[...new Set(finding.skills)].sort().filter((label) => label !== "deps")];
}

function nextStep(finding: ReleaseFinding): string {
  const notifyOnly = finding.occurrences.some((occurrence) => occurrence.mode === "notify");
  if (!finding.withinSeries) {
    return "Update `series` and `pinned` in `golang-lock.json` together with the affected skill docs when adopting this release line. This issue closes automatically once every affected scope covers this release.";
  }
  if (notifyOnly) {
    return "Re-verify the source facts manually and update the affected skills or lock pin if appropriate; the monthly upgrade workflow will not edit notify-only sources. This issue closes automatically once every affected scope covers this release.";
  }
  return "This is a same-line update handled by the monthly upgrade workflow. This issue closes automatically once every affected scope covers this release.";
}

/** Render deterministic title, body, and labels for one finding. */
export function renderReleaseIssue(finding: ReleaseFinding): ReleaseIssueDraft {
  const title =
    [...finding.legacyTitles].sort()[0] ?? `chore(deps): new ${finding.name} ${finding.line} release available`;
  const notifyOnly = finding.occurrences.some((occurrence) => occurrence.mode === "notify");
  const classification = finding.withinSeries
    ? "Within the configured series"
    : "Outside the configured series (new release line)";
  const releaseLabel = finding.kind === "go" ? "Go release notes" : "GitHub release";
  const packageLabel = finding.kind === "go" ? "Go downloads" : "Package documentation";
  const alerts: string[] = [];
  if (!finding.withinSeries) {
    alerts.push(
      "> [!IMPORTANT]",
      "> This release is outside the configured support series and needs a human decision before adoption.",
      "",
    );
  }
  if (notifyOnly) {
    alerts.push("> [!NOTE]", "> At least one source is notify-only and is not edited automatically.", "");
  }
  const lines = [
    `<!-- ${RELEASE_MARKER_PREFIX} key=${finding.key} available=${finding.available} -->`,
    "",
    `## New ${finding.name} release in ${finding.line}`,
    "",
    finding.withinSeries
      ? "A newer stable release is available in the configured support series."
      : "A newer stable release is available outside the configured support series.",
    "",
    ...alerts,
    "| Scope | Source | Pinned | Series | Mode |",
    "| --- | --- | --- | --- | --- |",
    ...finding.occurrences.map(
      (occurrence) =>
        `| ${occurrence.scope} | \`${occurrence.id}\` | \`${occurrence.pinned}\` | \`${occurrence.series}\` | ${occurrence.mode} |`,
    ),
    "",
    "### Release details",
    "",
    `- **Available:** \`${finding.available}\``,
    `- **Classification:** ${classification}`,
    ...(finding.releaseUrl === finding.packageUrl ? [] : [`- **Release:** [${releaseLabel}](${finding.releaseUrl})`]),
    ...(finding.compareUrl === null ? [] : [`- **Compare:** [Compare changes](${finding.compareUrl})`]),
    `- **Package:** [${packageLabel}](${finding.packageUrl})`,
    "",
    "### Affected skills",
    "",
    ...finding.skills.map((skill) => `- \`${skill}\``),
    "",
    "### Next step",
    "",
    nextStep(finding),
    "",
    "_This issue is maintained automatically by the weekly release check. Comment with context; the body may update while the release is pending._",
    "",
  ];
  return {
    key: finding.key,
    available: finding.available,
    title,
    body: lines.join("\n"),
    labels: labelsFor(finding),
  };
}

/** Extract the bot marker from a tracked issue body. */
export function parseTrackedIssue(issue: TrackedIssue): { key: string; available: string } | null {
  const match = MARKER_RE.exec(issue.body);
  if (match === null) {
    return null;
  }
  const key = match[1];
  const available = match[2];
  if (key === undefined || available === undefined) {
    return null;
  }
  return { key, available };
}

function sameLabels(left: string[], right: string[]): boolean {
  const a = [...new Set(left)].sort();
  const b = [...new Set(right)].sort();
  return a.length === b.length && a.every((label, index) => label === b[index]);
}

function sameDraft(issue: TrackedIssue, draft: ReleaseIssueDraft): boolean {
  return issue.title === draft.title && issue.body === draft.body && sameLabels(issue.labels, draft.labels);
}

interface MarkedIssue {
  issue: TrackedIssue;
  marker: { key: string; available: string };
}

/** Plan deterministic issue actions without performing writes. */
export function planIssueSync(findings: ReleaseFinding[], issues: TrackedIssue[]): IssueSyncAction[] {
  const sortedFindings = [...findings].sort((left, right) => left.key.localeCompare(right.key));
  const markedByKey = new Map<string, MarkedIssue[]>();
  const unmarkedOpen: TrackedIssue[] = [];
  const unmarkedClosed: TrackedIssue[] = [];
  for (const issue of issues) {
    const parsed = parseTrackedIssue(issue);
    if (parsed === null) {
      if (issue.state === "open") {
        unmarkedOpen.push(issue);
      } else {
        unmarkedClosed.push(issue);
      }
      continue;
    }
    const list = markedByKey.get(parsed.key) ?? [];
    list.push({ issue, marker: parsed });
    markedByKey.set(parsed.key, list);
  }

  const actions: IssueSyncAction[] = [];
  const currentKeys = new Set(sortedFindings.map((finding) => finding.key));
  const consumedUnmarked = new Set<number>();

  for (const finding of sortedFindings) {
    const draft = renderReleaseIssue(finding);
    const marked = markedByKey.get(finding.key) ?? [];
    const openMarked = marked
      .filter((entry) => entry.issue.state === "open")
      .map((entry) => entry.issue)
      .sort((left, right) => left.number - right.number);
    const closedMarked = marked
      .filter((entry) => entry.issue.state === "closed")
      .sort((left, right) => right.issue.number - left.issue.number);
    const legacyMatches = unmarkedOpen
      .filter((issue) => !consumedUnmarked.has(issue.number) && matchesMonthlyTitle(issue.title, finding))
      .sort((left, right) => left.number - right.number);

    if (openMarked.length > 0) {
      const canonical = openMarked[0]!;
      actions.push(
        sameDraft(canonical, draft)
          ? { action: "noop", issueNumber: canonical.number, key: finding.key }
          : { action: "update", issueNumber: canonical.number, draft },
      );
      for (const duplicate of openMarked.slice(1)) {
        actions.push({ action: "close-duplicate", issueNumber: duplicate.number, key: finding.key });
      }
      for (const legacy of legacyMatches) {
        consumedUnmarked.add(legacy.number);
        actions.push({ action: "close-duplicate", issueNumber: legacy.number, key: finding.key });
      }
      continue;
    }

    if (legacyMatches.length > 0) {
      const canonical = legacyMatches[0]!;
      consumedUnmarked.add(canonical.number);
      actions.push({ action: "adopt", issueNumber: canonical.number, draft });
      for (const duplicate of legacyMatches.slice(1)) {
        consumedUnmarked.add(duplicate.number);
        actions.push({ action: "close-duplicate", issueNumber: duplicate.number, key: finding.key });
      }
      continue;
    }

    const latestClosed = closedMarked[0];
    if (latestClosed !== undefined) {
      const marker = parseTrackedIssue(latestClosed.issue);
      if (marker !== null && compareVersions(finding.available, marker.available) > 0) {
        actions.push({ action: "reopen", issueNumber: latestClosed.issue.number, draft });
      } else {
        actions.push({ action: "noop", issueNumber: latestClosed.issue.number, key: finding.key });
      }
      continue;
    }

    const latestClosedLegacy = unmarkedClosed
      .filter((issue) => matchesMonthlyTitle(issue.title, finding))
      .sort((left, right) => right.number - left.number)[0];
    if (latestClosedLegacy !== undefined) {
      const available = monthlyAvailableVersion(latestClosedLegacy.body);
      if (available !== null && compareVersions(finding.available, available) > 0) {
        actions.push({ action: "reopen", issueNumber: latestClosedLegacy.number, draft });
      } else {
        actions.push({ action: "noop", issueNumber: latestClosedLegacy.number, key: finding.key });
      }
      continue;
    }

    actions.push({ action: "create", draft });
  }

  const orphanedMarked = [...markedByKey.entries()]
    .filter(([key]) => !currentKeys.has(key))
    .flatMap(([, entries]) => entries.filter((entry) => entry.issue.state === "open"))
    .sort((left, right) => left.issue.number - right.issue.number);
  for (const orphan of orphanedMarked) {
    actions.push({ action: "close", issueNumber: orphan.issue.number, key: orphan.marker.key });
  }

  return actions;
}
