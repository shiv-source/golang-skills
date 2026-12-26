// Static checks for the security-sensitive workflow wiring that runs this tool.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { REPO_ROOT } from "./helpers.ts";

test("upgrade publisher runs trusted snapshot commands with plain node, never npx", () => {
  const workflow = readFileSync(join(REPO_ROOT, ".github/workflows/skill-upgrade.yml"), "utf8");
  const trustedCommands = workflow
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.includes("$TRUSTED_DIR/tools/skill-upgrades/cli.ts"));
  assert.equal(trustedCommands.length, 3);
  for (const command of trustedCommands) {
    assert.match(command, /^node "\$TRUSTED_DIR\/tools\/skill-upgrades\/cli\.ts"/);
  }
  assert.doesNotMatch(workflow, /npx\s+tsx\s+"?\$TRUSTED_DIR/);
  assert.match(workflow, /git archive HEAD tools\/skill-upgrades/);
});
