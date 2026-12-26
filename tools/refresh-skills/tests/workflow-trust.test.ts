// Static checks for workflow tool resolution used by the refresh job.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

test("refresh workflow calls the installed tsx binary instead of npx resolution", () => {
  const workflow = readFileSync(join(REPO_ROOT, ".github/workflows/refresh-skills.yml"), "utf8");
  assert.doesNotMatch(workflow, /npx\s+tsx/);
  const invocations = workflow
    .split("\n")
    .filter((line) => line.includes("tools/refresh-skills/cli.ts") || line.includes("./node_modules/.bin/tsx"));
  assert.ok(invocations.length >= 8);
  for (const line of invocations) {
    assert.doesNotMatch(line, /(^|[\s(])node\s+tools\/refresh-skills/);
  }
});
