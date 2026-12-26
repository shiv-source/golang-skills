// Tests for skill-upgrades: version.

import assert from "node:assert/strict";
import test from "node:test";
import { compareVersions, inSeries } from "../version.ts";

test("compareVersions orders numerically and inSeries matches leading segments", () => {
  assert.equal(compareVersions("v1.10.0", "v1.9.9"), 1);
  assert.equal(compareVersions("v5.5.0", "v5.5.0"), 0);
  assert.equal(compareVersions("1.27.6", "1.27.5"), 1);
  assert.equal(inSeries("v1.21.1", "v1.21"), true);
  assert.equal(inSeries("v1.22.0", "v1.21"), false);
  assert.equal(inSeries("go1.27.6", "1.27"), true);
});
