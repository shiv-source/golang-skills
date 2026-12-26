// Tests for the vendored-skill refresh finalizer.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  PINNED_COMMIT_DOCS,
  RefreshError,
  checkChangedPaths,
  computedSkillHash,
  finalize,
  gitChangedPaths,
  isAllowedChange,
  lockState,
  main,
  parsePorcelainZ,
  sharedCommit,
  syncPinnedCommit,
  verify,
  verifyLock,
} from "./refresh-skills.mjs";

const OLD_COMMIT = "522986dabe61efd8bee711a6ffe30df679cf6195";
const NEW_COMMIT = "a".repeat(40);
const OTHER_COMMIT = "b".repeat(40);
const FIXTURE_SKILLS = ["brainstorming", "receiving-code-review", "verification-before-completion", "writing-plans"];

function write(root, relative, text) {
  const path = join(root, relative);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, "utf8");
}

function makeLock(commit, names = FIXTURE_SKILLS) {
  const skills = {};
  for (const name of names) {
    skills[name] = {
      commit,
      computedHash: "0".repeat(64),
      ref: commit,
      skillPath: `skills/${name}/SKILL.md`,
      source: "obra/superpowers",
      sourceType: "github",
    };
  }
  return { version: 2, skills };
}

function writeValidLock(root, commit, names = FIXTURE_SKILLS) {
  const skills = {};
  for (const name of names) {
    write(root, `.agents/skills/${name}/SKILL.md`, `---\nname: ${name}\n---\n\nBody.\n`);
    skills[name] = {
      commit,
      computedHash: computedSkillHash(join(root, ".agents/skills", name)),
      ref: commit,
      skillPath: `skills/${name}/SKILL.md`,
      source: "obra/superpowers",
      sourceType: "github",
    };
  }
  write(root, "skills-lock.json", JSON.stringify({ version: 2, skills }));
}

function setup(t, names = FIXTURE_SKILLS) {
  const root = mkdtempSync(join(tmpdir(), "refresh-skills-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeValidLock(root, OLD_COMMIT, names);
  for (const doc of PINNED_COMMIT_DOCS) {
    write(root, doc, `Pinned at \`${OLD_COMMIT}\`.\n`);
  }
  write(root, ".agents/skills/LICENSE", "MIT\n");
  return root;
}

function makeGitTemp(t) {
  const root = mkdtempSync(join(tmpdir(), "refresh-git-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q"], { cwd: root });
  return root;
}

function initGitRepo(root) {
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["add", "-A"], { cwd: root });
  execFileSync(
    "git",
    [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-q",
      "-m",
      "fixture",
    ],
    { cwd: root },
  );
}

function assertRefreshError(fn, expected) {
  assert.throws(fn, (error) => {
    assert.ok(error instanceof RefreshError, `expected RefreshError, got ${error}`);
    assert.ok(error.message.includes(expected), `expected message to include "${expected}", got "${error.message}"`);
    return true;
  });
}

test("parsePorcelainZ handles renames, untracked, spaces, and deletes", () => {
  const data = Buffer.from(
    " M skills-lock.json\0" +
      "R  .agents/skills/brainstorming/new.md\0" +
      ".agents/skills/brainstorming/old.md\0" +
      "?? docs/new file.md\0" +
      " D .agents/skills/writing-plans/gone.md\0",
  );
  assert.deepEqual(parsePorcelainZ(data), [
    "skills-lock.json",
    ".agents/skills/brainstorming/new.md",
    ".agents/skills/brainstorming/old.md",
    "docs/new file.md",
    ".agents/skills/writing-plans/gone.md",
  ]);
  assert.deepEqual(parsePorcelainZ(Buffer.alloc(0)), []);
});

test("parsePorcelainZ rejects malformed records", () => {
  assertRefreshError(() => parsePorcelainZ(Buffer.from("bad\0")), "unexpected git status record");
  assertRefreshError(() => parsePorcelainZ(Buffer.from("R  new.md\0")), "missing its source path");
});

test("isAllowedChange accepts shared metadata and lock-listed skill files", () => {
  const allowed = [
    "skills-lock.json",
    ".agents/skills/LICENSE",
    ".agents/skills/README.md",
    "docs/agent-teams.md",
    ".agents/skills/brainstorming/SKILL.md",
    ".agents/skills/writing-plans/new/helper.md",
  ];
  for (const path of allowed) {
    assert.equal(isAllowedChange(path, FIXTURE_SKILLS), true, path);
  }
});

test("isAllowedChange rejects paths outside the lock's skill list", () => {
  const rejected = [
    ".agents/skills/golang-skills-maintainer/SKILL.md",
    ".agents/skills/golang-skills-maintainer/references/verification.md",
    ".agents/skills/extra/SKILL.md",
    ".agents/skills/brainstorming",
    ".agents/skills/brainstorming/",
    ".claude/skills",
    ".github/workflows/refresh-skills.yml",
    "AGENTS.md",
    "skills-lock.json.bak",
    "docs/other.md",
  ];
  for (const path of rejected) {
    assert.equal(isAllowedChange(path, FIXTURE_SKILLS), false, path);
  }
});

test("isAllowedChange accepts a custom skill only when listed in the lock", () => {
  assert.equal(isAllowedChange(".agents/skills/custom-skill/SKILL.md", ["custom-skill"]), true);
  assert.equal(isAllowedChange(".agents/skills/brainstorming/SKILL.md", ["custom-skill"]), false);
});

test("checkChangedPaths lists unexpected paths", () => {
  checkChangedPaths(["skills-lock.json", ".agents/skills/brainstorming/SKILL.md"], FIXTURE_SKILLS);
  assertRefreshError(
    () => checkChangedPaths(["skills-lock.json", ".claude/skills", "docs/agent-teams.md"], FIXTURE_SKILLS),
    "unexpected changed paths: .claude/skills",
  );
});

test("lockState derives the shared commit, sorted skills, and sources", () => {
  assert.deepEqual(lockState(makeLock(NEW_COMMIT)), {
    commit: NEW_COMMIT,
    skills: [...FIXTURE_SKILLS].sort(),
    sources: [{ source: "obra/superpowers", sourceType: "github" }],
  });
  assert.equal(sharedCommit(makeLock(NEW_COMMIT)), NEW_COMMIT);
  assert.deepEqual(lockState(makeLock(NEW_COMMIT, ["zeta", "alpha"])), {
    commit: NEW_COMMIT,
    skills: ["alpha", "zeta"],
    sources: [{ source: "obra/superpowers", sourceType: "github" }],
  });
});

test("lockState derives multiple sources from lock entries", () => {
  const lock = makeLock(NEW_COMMIT, ["zeta", "alpha"]);
  lock.skills.zeta.source = "other/repo";
  lock.skills.zeta.sourceType = "gitlab";
  assert.deepEqual(lockState(lock).sources, [
    { source: "obra/superpowers", sourceType: "github" },
    { source: "other/repo", sourceType: "gitlab" },
  ]);
});

test("lockState rejects an invalid lock envelope", () => {
  assertRefreshError(() => lockState([]), "must be a JSON object");
  const badVersion = makeLock(NEW_COMMIT);
  badVersion.version = 1;
  assertRefreshError(() => lockState(badVersion), "version must be 2");
  assertRefreshError(() => lockState({ version: 2, skills: [] }), "must contain a skills object");
});

test("lockState requires at least one vendored skill", () => {
  assertRefreshError(() => lockState({ version: 2, skills: {} }), "at least one vendored skill");
});

test("lockState rejects non-object entries and invalid or mixed commits", () => {
  const nonObject = makeLock(NEW_COMMIT);
  nonObject.skills.brainstorming = "not-an-object";
  assertRefreshError(() => lockState(nonObject), "must be an object");

  const shortSha = makeLock(NEW_COMMIT);
  shortSha.skills.brainstorming.commit = "abc";
  assertRefreshError(() => lockState(shortSha), "full 40-hex");

  const mixed = makeLock(NEW_COMMIT);
  mixed.skills.brainstorming.commit = OTHER_COMMIT;
  assertRefreshError(() => lockState(mixed), "must all pin the same commit");
});

test("lockState rejects unsafe skill names", () => {
  for (const name of ["", ".", "..", "a/b", "a\\b", "bad\nname", " leading", "-leading"]) {
    const unsafe = { version: 2, skills: { [name]: { commit: NEW_COMMIT } } };
    assertRefreshError(() => lockState(unsafe), "unsafe skill name");
  }
});

test("lockState rejects extra top-level keys and unsafe metadata", () => {
  const extra = makeLock(NEW_COMMIT);
  extra.extra = true;
  assertRefreshError(() => lockState(extra), "unexpected top-level keys: extra");

  const unsafeSource = makeLock(NEW_COMMIT);
  unsafeSource.skills.brainstorming.source = "bad source";
  assertRefreshError(() => lockState(unsafeSource), "safe owner/repo string");

  const unsafeType = makeLock(NEW_COMMIT);
  unsafeType.skills.brainstorming.sourceType = "git lab";
  assertRefreshError(() => lockState(unsafeType), "sourceType must be a safe string");

  const wrongRef = makeLock(NEW_COMMIT);
  wrongRef.skills.brainstorming.ref = OTHER_COMMIT;
  assertRefreshError(() => lockState(wrongRef), "ref must equal commit");
});

test("computedSkillHash matches a known manifest", (t) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-hash-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, "demo/SKILL.md", "hello\n");
  assert.equal(
    computedSkillHash(join(root, "demo")),
    "e89a4e45e0c8e8d871d53ddcd2f899f4dcb559b83cfc1779a6f0557a88286f19",
  );
});

test("computedSkillHash normalizes CRLF and ignores metadata and cache paths", (t) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-hash-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, "demo/SKILL.md", "line1\r\nline2\r\n");
  write(root, "demo/metadata.json", "ignored");
  write(root, "demo/.git/config", "ignored");
  write(root, "demo/__pycache__/file.pyc", "ignored");
  write(root, "demo/sub/.pypackages__/file", "ignored");
  const crlf = computedSkillHash(join(root, "demo"));
  write(root, "demo/SKILL.md", "line1\nline2\n");
  assert.equal(computedSkillHash(join(root, "demo")), crlf);
});

test("computedSkillHash preserves CRLF in binary files containing NUL", (t) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-hash-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "a"));
  mkdirSync(join(root, "b"));
  writeFileSync(join(root, "a/data.bin"), Buffer.from("a\r\nb\0"));
  writeFileSync(join(root, "b/data.bin"), Buffer.from("a\nb\0"));
  assert.notEqual(computedSkillHash(join(root, "a")), computedSkillHash(join(root, "b")));
});

test("computedSkillHash ignores symlinks consistently", (t) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-hash-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, "demo/SKILL.md", "hello\n");
  write(root, "outside.txt", "outside\n");
  mkdirSync(join(root, "outside-dir"));
  write(root, "outside-dir/file.txt", "outside\n");
  symlinkSync(join(root, "outside.txt"), join(root, "demo/link.txt"));
  symlinkSync(join(root, "outside-dir"), join(root, "demo/link-dir"));
  assert.equal(
    computedSkillHash(join(root, "demo")),
    "e89a4e45e0c8e8d871d53ddcd2f899f4dcb559b83cfc1779a6f0557a88286f19",
  );
});

test("computedSkillHash normalizes CRLF across chunk boundaries", (t) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-hash-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const prefix = "a".repeat(64 * 1024 - 1);
  write(root, "crlf/SKILL.md", `${prefix}\r\n${"b".repeat(10)}\r\n`);
  write(root, "lf/SKILL.md", `${prefix}\n${"b".repeat(10)}\n`);
  assert.equal(computedSkillHash(join(root, "crlf")), computedSkillHash(join(root, "lf")));
});

test("computedSkillHash matches the repository lock", () => {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const lock = JSON.parse(readFileSync(join(repoRoot, "skills-lock.json"), "utf8"));
  for (const [name, entry] of Object.entries(lock.skills)) {
    assert.equal(computedSkillHash(join(repoRoot, ".agents/skills", name)), entry.computedHash, name);
  }
});

test("verifyLock accepts a valid lock and skill folders", (t) => {
  const root = setup(t);
  const lock = JSON.parse(readFileSync(join(root, "skills-lock.json"), "utf8"));
  assert.deepEqual(verifyLock(root, lock), {
    commit: OLD_COMMIT,
    skills: [...FIXTURE_SKILLS].sort(),
    sources: [{ source: "obra/superpowers", sourceType: "github" }],
  });
});

test("verifyLock accepts sources and source types read from the lock", (t) => {
  const root = setup(t);
  const lock = JSON.parse(readFileSync(join(root, "skills-lock.json"), "utf8"));
  for (const entry of Object.values(lock.skills)) {
    entry.source = "other/skills";
    entry.sourceType = "gitlab";
    entry.skillPath = "vendor/custom/SKILL.md";
  }
  assert.deepEqual(verifyLock(root, lock), {
    commit: OLD_COMMIT,
    skills: [...FIXTURE_SKILLS].sort(),
    sources: [{ source: "other/skills", sourceType: "gitlab" }],
  });
});

test("verifyLock rejects entry field and metadata problems", (t) => {
  const root = setup(t);
  const base = JSON.parse(readFileSync(join(root, "skills-lock.json"), "utf8"));
  const cases = [
    [
      "missing field",
      (lock) => {
        delete lock.skills.brainstorming.source;
      },
      "invalid fields (missing: source)",
    ],
    [
      "extra field",
      (lock) => {
        lock.skills.brainstorming.extra = true;
      },
      "unexpected: extra",
    ],
    [
      "empty source",
      (lock) => {
        lock.skills.brainstorming.source = "";
      },
      "source must be a non-empty string",
    ],
    [
      "empty source type",
      (lock) => {
        lock.skills.brainstorming.sourceType = "";
      },
      "sourceType must be a non-empty string",
    ],
    [
      "empty ref",
      (lock) => {
        lock.skills.brainstorming.ref = "";
      },
      "ref must be a non-empty string",
    ],
    [
      "empty skill path",
      (lock) => {
        lock.skills.brainstorming.skillPath = "";
      },
      "skillPath must be a non-empty string",
    ],
    [
      "bad hash format",
      (lock) => {
        lock.skills.brainstorming.computedHash = "abc";
      },
      "full 64-hex",
    ],
  ];
  for (const [, mutate, expected] of cases) {
    const lock = structuredClone(base);
    mutate(lock);
    assertRefreshError(() => verifyLock(root, lock), expected);
  }
});

test("verifyLock rejects hash mismatches and missing skill folders", (t) => {
  const root = setup(t);
  const valid = JSON.parse(readFileSync(join(root, "skills-lock.json"), "utf8"));
  const tampered = structuredClone(valid);
  tampered.skills.brainstorming.computedHash = "0".repeat(64);
  assertRefreshError(() => verifyLock(root, tampered), "content does not match computedHash");
  rmSync(join(root, ".agents/skills/writing-plans"), { recursive: true });
  assertRefreshError(() => verifyLock(root, valid), "unable to hash skill 'writing-plans'");
});

test("loadLock reports missing and invalid JSON", (t) => {
  const root = setup(t);
  write(root, "skills-lock.json", "{");
  assertRefreshError(() => finalize(root, OLD_COMMIT), "not valid JSON");
  rmSync(join(root, "skills-lock.json"));
  assertRefreshError(() => finalize(root, OLD_COMMIT), "unable to read");
});

test("syncPinnedCommit updates every occurrence", (t) => {
  const root = setup(t);
  write(root, PINNED_COMMIT_DOCS[0], `Old ${OLD_COMMIT}; again ${OLD_COMMIT}.\n`);
  syncPinnedCommit(root, OLD_COMMIT, NEW_COMMIT);
  for (const doc of PINNED_COMMIT_DOCS) {
    const text = readFileSync(join(root, doc), "utf8");
    assert.ok(text.includes(NEW_COMMIT), doc);
    assert.ok(!text.includes(OLD_COMMIT), doc);
  }
});

test("syncPinnedCommit requires the old SHA in every doc without partial writes", (t) => {
  const root = setup(t);
  const before = readFileSync(join(root, PINNED_COMMIT_DOCS[0]), "utf8");
  write(root, PINNED_COMMIT_DOCS[1], "No pinned commit here.\n");
  assertRefreshError(() => syncPinnedCommit(root, OLD_COMMIT, NEW_COMMIT), "docs/agent-teams.md does not record");
  assert.equal(readFileSync(join(root, PINNED_COMMIT_DOCS[0]), "utf8"), before);
});

test("syncPinnedCommit rejects equal or invalid commits", (t) => {
  const root = setup(t);
  assertRefreshError(() => syncPinnedCommit(root, OLD_COMMIT, OLD_COMMIT), "must differ");
  assertRefreshError(() => syncPinnedCommit(root, OLD_COMMIT, "not-a-sha"), "full 40-hex");
});

test("finalize updates docs and returns the new commit", (t) => {
  const root = setup(t);
  writeValidLock(root, NEW_COMMIT);
  assert.equal(finalize(root, OLD_COMMIT, ["skills-lock.json"]), NEW_COMMIT);
  for (const doc of PINNED_COMMIT_DOCS) {
    const text = readFileSync(join(root, doc), "utf8");
    assert.ok(text.includes(NEW_COMMIT), doc);
    assert.ok(!text.includes(OLD_COMMIT), doc);
  }
});

test("finalize rejects unexpected paths before editing docs", (t) => {
  const root = setup(t);
  writeValidLock(root, NEW_COMMIT);
  assertRefreshError(() => finalize(root, OLD_COMMIT, ["skills-lock.json", ".claude/skills"]), ".claude/skills");
  for (const doc of PINNED_COMMIT_DOCS) {
    assert.ok(readFileSync(join(root, doc), "utf8").includes(OLD_COMMIT), doc);
  }
});

test("finalize limits skill folders to those listed in the lock", (t) => {
  const root = setup(t, ["alpha"]);
  writeValidLock(root, NEW_COMMIT, ["alpha"]);
  assertRefreshError(
    () => finalize(root, OLD_COMMIT, ["skills-lock.json", ".agents/skills/brainstorming/SKILL.md"]),
    ".agents/skills/brainstorming/SKILL.md",
  );
  assert.equal(finalize(root, OLD_COMMIT, ["skills-lock.json", ".agents/skills/alpha/SKILL.md"]), NEW_COMMIT);
  for (const doc of PINNED_COMMIT_DOCS) {
    assert.ok(readFileSync(join(root, doc), "utf8").includes(NEW_COMMIT), doc);
  }
});

test("finalize never touches custom or project skills", (t) => {
  const root = setup(t);
  writeValidLock(root, NEW_COMMIT);
  const customPaths = [
    ".agents/skills/golang-skills-maintainer/SKILL.md",
    "skills/golang/SKILL.md",
    "skills/golang-echo/SKILL.md",
  ];
  for (const path of customPaths) {
    assertRefreshError(() => finalize(root, OLD_COMMIT, ["skills-lock.json", path]), path);
  }
  for (const doc of PINNED_COMMIT_DOCS) {
    assert.ok(readFileSync(join(root, doc), "utf8").includes(OLD_COMMIT), doc);
  }
});

test("finalize rejects an unchanged commit", (t) => {
  const root = setup(t);
  assertRefreshError(() => finalize(root, OLD_COMMIT), "still pins");
});

test("gitChangedPaths lists untracked files in a new skill directory", (t) => {
  const root = makeGitTemp(t);
  write(root, ".agents/skills/news/SKILL.md", "new skill\n");
  const paths = gitChangedPaths(root);
  assert.deepEqual(paths, [".agents/skills/news/SKILL.md"]);
  assert.equal(isAllowedChange(paths[0], ["news"]), true);
});

test("gitChangedPaths fails clearly outside a git repository", (t) => {
  const root = mkdtempSync(join(tmpdir(), "refresh-nogit-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assertRefreshError(() => gitChangedPaths(root), "git status failed");
});

test("verify checks lock, hashes, pinned docs, and staged paths", (t) => {
  const root = setup(t);
  initGitRepo(root);
  writeValidLock(root, NEW_COMMIT);
  finalize(root, OLD_COMMIT);
  execFileSync("git", ["add", "-A"], { cwd: root });
  assert.equal(verify(root).commit, NEW_COMMIT);

  write(root, ".claude/skills", "unexpected\n");
  execFileSync("git", ["add", "-A"], { cwd: root });
  assertRefreshError(() => verify(root), ".claude/skills");
});

test("cli paths prints lock-derived pathspecs", (t) => {
  const root = setup(t, ["zeta", "alpha"]);
  const stdout = [];
  const stderr = [];
  const io = {
    log: (message) => stdout.push(message),
    error: (message) => stderr.push(message),
  };
  assert.equal(main(["paths", root], io), 0);
  assert.deepEqual(stdout[0].split("\n"), [
    "skills-lock.json",
    ".agents/skills/LICENSE",
    ".agents/skills/README.md",
    "docs/agent-teams.md",
    ".agents/skills/alpha/",
    ".agents/skills/zeta/",
  ]);
  assert.deepEqual(stderr, []);
});

test("cli reports validation and usage errors", (t) => {
  const root = setup(t);
  const stdout = [];
  const stderr = [];
  const io = {
    log: (message) => stdout.push(message),
    error: (message) => stderr.push(message),
  };
  assert.equal(main(["finalize", "--old", "not-a-sha", root], io), 1);
  assert.deepEqual(stdout, []);
  assert.match(stderr[0], /^refresh-skills: /);
  assert.equal(main(["unknown"], io), 2);
  assert.match(stderr[1], /^usage: /);
});

test("cli commit and info read the lock dynamically", (t) => {
  const root = setup(t, ["alpha", "beta"]);
  const stdout = [];
  const stderr = [];
  const io = {
    log: (message) => stdout.push(message),
    error: (message) => stderr.push(message),
  };
  assert.equal(main(["commit", root], io), 0);
  assert.equal(stdout[0], OLD_COMMIT);
  assert.equal(main(["info", root], io), 0);
  assert.deepEqual(JSON.parse(stdout[1]), {
    commit: OLD_COMMIT,
    skills: ["alpha", "beta"],
    sources: [{ source: "obra/superpowers", sourceType: "github" }],
  });
  assert.deepEqual(stderr, []);
});

test("cli finalize syncs docs in a git working tree", (t) => {
  const root = setup(t);
  initGitRepo(root);
  writeValidLock(root, NEW_COMMIT);
  const stdout = [];
  const stderr = [];
  const io = {
    log: (message) => stdout.push(message),
    error: (message) => stderr.push(message),
  };
  assert.equal(main(["finalize", "--old", OLD_COMMIT, root], io), 0);
  assert.deepEqual(stderr, []);
  assert.ok(stdout[0].includes(NEW_COMMIT));
  for (const doc of PINNED_COMMIT_DOCS) {
    const text = readFileSync(join(root, doc), "utf8");
    assert.ok(text.includes(NEW_COMMIT), doc);
    assert.ok(!text.includes(OLD_COMMIT), doc);
  }
});
