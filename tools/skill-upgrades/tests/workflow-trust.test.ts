// Static checks for the security-sensitive workflow wiring that runs this tool.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { REPO_ROOT } from "./helpers.ts";

test("upgrade publisher runs trusted snapshot commands with plain node, never npx", () => {
  const workflow = readFileSync(join(REPO_ROOT, ".github/workflows/skill-upgrade.yml"), "utf8");
  const normalized = workflow.replace(/\\\r?\n\s*/g, " ");
  const lines = normalized.split("\n").map((line) => line.trim().replace(/\s+/g, " "));
  const commands = lines.filter(
    (line) => !line.startsWith("#") && line.includes("$TRUSTED_DIR/tools/skill-upgrades/cli.ts"),
  );
  assert.equal(commands.length, 3);
  for (const command of commands) {
    assert.match(command, /^node "\$TRUSTED_DIR\/tools\/skill-upgrades\/cli\.ts"/);
    assert.match(command, /--root "\$GITHUB_WORKSPACE"/);
    assert.doesNotMatch(command, /\bnpx\b/);
  }
  assert.ok(workflow.includes('printf \'{"type":"module"}\\n\' > "$TRUSTED_DIR/package.json"'));
  assert.ok(normalized.includes('git show "HEAD:${LOCK_PATH}" > "$TRUSTED_DIR/base-lock.json"'));
  assert.match(workflow, /git archive HEAD tools\/skill-upgrades/);

  const lineIndex = (needle: string, from = 0): number => {
    const index = lines.findIndex((line, i) => i >= from && line.includes(needle));
    assert.notEqual(index, -1, `missing workflow line: ${needle}`);
    return index;
  };
  const snapshotAt = lineIndex("git archive HEAD tools/skill-upgrades");
  const packageAt = lineIndex('> "$TRUSTED_DIR/package.json"');
  const applyAt = lineIndex("git apply --index");
  const guardPatchAt = lineIndex('cli.ts" guard-patch');
  const prettierAt = lineIndex("npx prettier --write");
  const finalGuardAt = lineIndex('cli.ts" guard --lock');
  assert.ok(snapshotAt < packageAt && packageAt < applyAt);
  assert.ok(applyAt < guardPatchAt && guardPatchAt < prettierAt && prettierAt < finalGuardAt);
  assert.equal(lines[applyAt], 'git apply --index "$UPGRADE_DIR/changes.patch"');
  for (const line of lines.slice(applyAt + 1, guardPatchAt)) {
    assert.ok(
      line === "" ||
        line.startsWith("#") ||
        line === 'git diff --cached --name-status HEAD > "$UPGRADE_DIR/patch-changes.txt"',
      `unexpected workspace tooling between git apply and guard-patch: ${line}`,
    );
  }
});
