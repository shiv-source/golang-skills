// Static checks for the weekly release issue workflow wiring.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { REPO_ROOT } from "./helpers.ts";

const WORKFLOW_PATH = join(REPO_ROOT, ".github/workflows/notify-releases.yml");

test("weekly release workflow is issue-only, scheduled, and least-privilege", () => {
  const workflow = readFileSync(WORKFLOW_PATH, "utf8");
  const lines = workflow.split("\n").map((line) => line.trimEnd());

  assert.match(workflow, /^name: .+$/m);
  assert.match(workflow, /cron: "0 2 \* \* 0"/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /dry_run:/);
  assert.match(
    workflow,
    /description: "Detect and report only; do not create, adopt, update, reopen, or close issues"/,
  );
  assert.match(workflow, /default: false/);
  assert.match(workflow, /if: github\.repository == 'shiv-source\/golang-skills'/);

  const permissions = workflow.match(/permissions:\n((?: {4,}.*\n)+)/);
  assert.ok(permissions, "job permissions block not found");
  assert.match(permissions[0]!, /contents: read/);
  assert.match(permissions[0]!, /issues: write/);
  assert.doesNotMatch(workflow, /contents: write/);
  assert.doesNotMatch(workflow, /pull-requests: write/);
  assert.doesNotMatch(workflow, /secrets\./);
  assert.doesNotMatch(workflow, /anthropics\/claude-code-action|claude/i);

  assert.match(workflow, /group: notify-releases/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.match(workflow, /timeout-minutes: 15/);

  assert.match(workflow, /ref: \$\{\{ github\.event\.repository\.default_branch \|\| github\.ref_name \}\}/);
  assert.match(workflow, /persist-credentials: false/);
  assert.match(workflow, /node-version-file: \.nvmrc/);
  assert.match(workflow, /run: npm ci --ignore-scripts --no-audit --no-fund/);

  assert.match(workflow, /GITHUB_TOKEN: \$\{\{ github\.token \}\}/);
  assert.match(workflow, /GITHUB_REPOSITORY: \$\{\{ github\.repository \}\}/);
  assert.match(workflow, /inputs\.dry_run/);
  assert.match(workflow, /args\+=\(--dry-run\)/);
  assert.match(workflow, /args=\(notify-releases --lock golang-lock\.json\)/);
  assert.match(workflow, /\.\/node_modules\/\.bin\/tsx tools\/skill-upgrades\/cli\.ts "\$\{args\[@\]\}"/);

  assert.ok(lines.some((line) => line.includes("actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1")));
  assert.ok(
    lines.some((line) => line.includes("actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0")),
  );
  const uses = lines.filter((line) => /^\s*-?\s*uses:/.test(line));
  assert.equal(uses.length, 2);
  for (const line of uses) {
    assert.match(line, /@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
  }
});
