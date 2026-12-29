// Tests for release issue rendering and sync planning.

import assert from "node:assert/strict";
import test from "node:test";

import type { IssueSyncAction, ReleaseFinding, TrackedIssue } from "../types.ts";
import { RELEASE_MARKER_PREFIX, parseTrackedIssue, planIssueSync, renderReleaseIssue } from "../release-issues.ts";

function issueNumberOf(action: IssueSyncAction): number | null {
  return "issueNumber" in action ? action.issueNumber : null;
}

function makeFinding(overrides: Partial<ReleaseFinding> = {}): ReleaseFinding {
  return {
    key: "module:github.com/spf13/cobra:v1.10",
    name: "Cobra",
    kind: "module",
    line: "v1.10",
    available: "v1.10.3",
    withinSeries: true,
    occurrences: [
      {
        scope: "packages",
        id: "cobra",
        pinned: "v1.10.2",
        series: "v1.10",
        mode: "update",
        skills: ["golang-cobra"],
      },
    ],
    skills: ["golang-cobra"],
    legacyTitles: [],
    releaseUrl: "https://github.com/spf13/cobra/releases/tag/v1.10.3",
    compareUrl: "https://github.com/spf13/cobra/compare/v1.10.2...v1.10.3",
    packageUrl: "https://pkg.go.dev/github.com/spf13/cobra@v1.10.3",
    ...overrides,
  };
}

function marker(key: string, available: string): string {
  return `<!-- ${RELEASE_MARKER_PREFIX} key=${key} available=${available} -->`;
}

function makeIssue(overrides: Partial<TrackedIssue> = {}): TrackedIssue {
  const finding = makeFinding();
  const draft = renderReleaseIssue(finding);
  return {
    number: 1,
    state: "open",
    title: draft.title,
    body: draft.body,
    labels: draft.labels,
    ...overrides,
  };
}

test("renders an in-series finding with a stable title, marker, links, and labels", () => {
  const finding = makeFinding({
    occurrences: [
      ...makeFinding().occurrences,
      {
        scope: "golang",
        id: "cobra",
        pinned: "v1.10.1",
        series: "v1.10",
        mode: "notify",
        skills: ["golang"],
      },
    ],
    skills: ["golang", "golang-cobra"],
  });
  const draft = renderReleaseIssue(finding);

  assert.equal(draft.title, "chore(deps): new Cobra v1.10 release available");
  assert.ok(draft.body.startsWith(`${marker(finding.key, "v1.10.3")}\n`));
  assert.deepEqual(draft.labels, ["deps", "golang", "golang-cobra"]);
  assert.match(draft.body, /\| packages \| cobra \| `v1\.10\.2` \| `v1\.10` \| update \|/);
  assert.match(draft.body, /\| golang \| cobra \| `v1\.10\.1` \| `v1\.10` \| notify \|/);
  assert.match(draft.body, /Available: `v1\.10\.3`/);
  assert.match(draft.body, /within configured series/);
  assert.match(draft.body, /https:\/\/github\.com\/spf13\/cobra\/releases\/tag\/v1\.10\.3/);
  assert.match(draft.body, /https:\/\/github\.com\/spf13\/cobra\/compare\/v1\.10\.2\.\.\.v1\.10\.3/);
  assert.match(draft.body, /https:\/\/pkg\.go\.dev\/github\.com\/spf13\/cobra@v1\.10\.3/);
  assert.match(draft.body, /- `golang`/);
  assert.match(draft.body, /- `golang-cobra`/);
  assert.match(draft.body, /monthly upgrade workflow/);
  assert.doesNotMatch(draft.body, /2026-|checked at/i);
  assert.deepEqual(renderReleaseIssue(finding), draft);
});

test("uses the first sorted monthly legacy title when present", () => {
  const draft = renderReleaseIssue(
    makeFinding({
      withinSeries: false,
      legacyTitles: [
        "chore(deps): review Cobra v2 (supported v1.10)",
        "chore(deps): review Cobra alt (supported v1.10)",
      ],
    }),
  );
  assert.equal(draft.title, "chore(deps): review Cobra alt (supported v1.10)");
  assert.match(draft.body, /new release line/);
  assert.match(draft.body, /needs a human decision/);
});

test("parseTrackedIssue recognizes only a complete bot marker", () => {
  assert.deepEqual(parseTrackedIssue(makeIssue()), {
    key: "module:github.com/spf13/cobra:v1.10",
    available: "v1.10.3",
  });
  assert.equal(parseTrackedIssue(makeIssue({ body: "human issue" })), null);
  assert.equal(parseTrackedIssue(makeIssue({ body: `<!-- ${RELEASE_MARKER_PREFIX} key=x -->` })), null);
});

test("planning creates one issue per finding when nothing is tracked", () => {
  const finding = makeFinding();
  const actions = planIssueSync([finding], []);
  assert.deepEqual(actions, [{ action: "create", draft: renderReleaseIssue(finding) }]);
});

test("an identical open marked issue is a noop", () => {
  const finding = makeFinding();
  const actions = planIssueSync([finding], [makeIssue()]);
  assert.equal(actions.length, 1);
  assert.equal(actions[0]!.action, "noop");
  assert.equal(actions[0]!.issueNumber, 1);
});

test("an open marked issue with a newer release updates in place", () => {
  const finding = makeFinding({ available: "v1.10.4" });
  const issue = makeIssue();
  const actions = planIssueSync([finding], [issue]);
  assert.equal(actions.length, 1);
  assert.equal(actions[0]!.action, "update");
  assert.equal(actions[0]!.issueNumber, 1);
  assert.equal(actions[0]!.action === "update" ? actions[0]!.draft.available : null, "v1.10.4");
});

test("an open marked issue with no current finding closes", () => {
  const issue = makeIssue();
  const actions = planIssueSync([], [issue]);
  assert.deepEqual(actions, [
    {
      action: "close",
      issueNumber: 1,
      key: "module:github.com/spf13/cobra:v1.10",
    },
  ]);
});

test("duplicate open marked issues keep the lowest number and close the rest", () => {
  const finding = makeFinding();
  const first = makeIssue({ number: 2, body: marker(finding.key, "v1.10.2") });
  const second = makeIssue({ number: 5 });
  const actions = planIssueSync([finding], [second, first]);
  assert.deepEqual(
    actions.map((action) => [action.action, issueNumberOf(action)]),
    [
      ["update", 2],
      ["close-duplicate", 5],
    ],
  );
});

test("an exact-title unmarked monthly notice is adopted rather than duplicated", () => {
  const legacyTitle = "chore(deps): review Echo v6.0 (supported v5.5)";
  const finding = makeFinding({
    key: "module:github.com/labstack/echo:v6",
    name: "Echo",
    line: "v6",
    available: "v6.0.0",
    withinSeries: false,
    legacyTitles: [legacyTitle],
    skills: ["golang-echo"],
  });
  const monthly = makeIssue({
    number: 9,
    title: legacyTitle,
    body: "Monthly notice body.",
    labels: ["deps", "golang-echo"],
  });
  const actions = planIssueSync([finding], [monthly]);
  assert.equal(actions.length, 1);
  assert.equal(actions[0]!.action, "adopt");
  assert.equal(actions[0]!.issueNumber, 9);
  assert.equal(actions[0]!.action === "adopt" ? actions[0]!.draft.title : null, legacyTitle);
});

test("a marked issue plus an extra unmarked legacy notice consolidates the notice", () => {
  const legacyTitle = "chore(deps): review Echo v6.0 (supported v5.5)";
  const finding = makeFinding({
    key: "module:github.com/labstack/echo:v6",
    name: "Echo",
    line: "v6",
    available: "v6.0.0",
    withinSeries: false,
    legacyTitles: [legacyTitle],
    skills: ["golang-echo"],
  });
  const draft = renderReleaseIssue(finding);
  const marked = makeIssue({ number: 3, title: draft.title, body: draft.body, labels: draft.labels });
  const monthly = makeIssue({ number: 8, title: legacyTitle, body: "old", labels: ["deps", "golang-echo"] });
  const actions = planIssueSync([finding], [marked, monthly]);
  assert.deepEqual(
    actions.map((action) => [action.action, issueNumberOf(action)]),
    [
      ["noop", 3],
      ["close-duplicate", 8],
    ],
  );
});

test("two matching unmarked legacy notices adopt the lowest and close the other", () => {
  const legacyTitle = "chore(deps): review Echo v6.0 (supported v5.5)";
  const finding = makeFinding({
    key: "module:github.com/labstack/echo:v6",
    name: "Echo",
    line: "v6",
    available: "v6.0.0",
    withinSeries: false,
    legacyTitles: [legacyTitle],
    skills: ["golang-echo"],
  });
  const older = makeIssue({ number: 4, title: legacyTitle, body: "a", labels: ["deps"] });
  const newer = makeIssue({ number: 7, title: legacyTitle, body: "b", labels: ["deps"] });
  const actions = planIssueSync([finding], [newer, older]);
  assert.deepEqual(
    actions.map((action) => [action.action, issueNumberOf(action)]),
    [
      ["adopt", 4],
      ["close-duplicate", 7],
    ],
  );
});

test("an open monthly notice with an older generated title on the same line is adopted", () => {
  const currentTitle = "chore(deps): review Echo v6.1 (supported v5.5)";
  const oldTitle = "chore(deps): review Echo v6.0 (supported v5.5)";
  const finding = makeFinding({
    key: "module:github.com/labstack/echo:v6",
    name: "Echo",
    line: "v6",
    available: "v6.1.0",
    withinSeries: false,
    occurrences: [
      {
        scope: "packages",
        id: "echo-v5.5",
        pinned: "v5.5.0",
        series: "v5.5",
        mode: "update",
        skills: ["golang-echo"],
      },
    ],
    legacyTitles: [currentTitle],
    skills: ["golang-echo"],
  });
  const monthly = makeIssue({
    number: 14,
    title: oldTitle,
    body: "Monthly notice.\n\n- Available: `v6.0.0`\n",
    labels: ["deps", "golang-echo"],
  });
  const actions = planIssueSync([finding], [monthly]);
  assert.equal(actions.length, 1);
  assert.equal(actions[0]!.action, "adopt");
  assert.equal(actions[0]!.issueNumber, 14);
  assert.equal(actions[0]!.action === "adopt" ? actions[0]!.draft.title : null, currentTitle);
});

test("closed unmarked monthly notices are respected at the same version and reopened for newer ones", () => {
  const currentTitle = "chore(deps): review Echo v6.1 (supported v5.5)";
  const closedMonthly = makeIssue({
    number: 16,
    state: "closed",
    title: currentTitle,
    body: "Monthly notice.\n\n- Available: `v6.1.0`\n",
    labels: ["deps", "golang-echo"],
  });
  const sameFinding = makeFinding({
    key: "module:github.com/labstack/echo:v6",
    name: "Echo",
    line: "v6",
    available: "v6.1.0",
    withinSeries: false,
    occurrences: [
      {
        scope: "packages",
        id: "echo-v5.5",
        pinned: "v5.5.0",
        series: "v5.5",
        mode: "update",
        skills: ["golang-echo"],
      },
    ],
    legacyTitles: [currentTitle],
    skills: ["golang-echo"],
  });
  assert.deepEqual(planIssueSync([sameFinding], [closedMonthly]), [
    { action: "noop", issueNumber: 16, key: sameFinding.key },
  ]);

  const newerTitle = "chore(deps): review Echo v6.2 (supported v5.5)";
  const newerFinding = { ...sameFinding, available: "v6.2.0", legacyTitles: [newerTitle] };
  const actions = planIssueSync([newerFinding], [closedMonthly]);
  assert.equal(actions.length, 1);
  assert.equal(actions[0]!.action, "reopen");
  assert.equal(actions[0]!.issueNumber, 16);
  assert.equal(actions[0]!.action === "reopen" ? actions[0]!.draft.title : null, newerTitle);
});

test("a closed marked issue is respected for the same version and reopened for a newer one", () => {
  const finding = makeFinding();
  const closed = makeIssue({
    state: "closed",
    body: `${marker(finding.key, "v1.10.3")}\nold`,
  });
  const same = planIssueSync([finding], [closed]);
  assert.deepEqual(same, [{ action: "noop", issueNumber: 1, key: finding.key }]);

  const newerFinding = makeFinding({ available: "v1.10.4" });
  const newer = planIssueSync([newerFinding], [closed]);
  assert.equal(newer.length, 1);
  assert.equal(newer[0]!.action, "reopen");
  assert.equal(newer[0]!.issueNumber, 1);
  assert.equal(newer[0]!.action === "reopen" ? newer[0]!.draft.available : null, "v1.10.4");
});

test("a higher-numbered closed record is compared and historical closed records are ignored", () => {
  const finding = makeFinding({ available: "v1.10.4" });
  const older = makeIssue({ number: 2, state: "closed", body: marker(finding.key, "v1.10.3") });
  const newer = makeIssue({ number: 6, state: "closed", body: marker(finding.key, "v1.10.4") });
  const actions = planIssueSync([finding], [older, newer]);
  assert.deepEqual(actions, [{ action: "noop", issueNumber: 6, key: finding.key }]);
});

test("unmarked human issues with unrelated titles are ignored", () => {
  const finding = makeFinding();
  const human = makeIssue({ number: 11, title: "Something else", body: "human body", labels: ["question"] });
  const actions = planIssueSync([finding], [human]);
  assert.equal(actions.length, 1);
  assert.equal(actions[0]!.action, "create");
  assert.ok(!actions.some((action) => "issueNumber" in action && action.issueNumber === 11));
});
