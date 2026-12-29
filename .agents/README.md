# Agent pipeline

File-based coordination for Claude Code agent-team runs in this repository. This directory is the canonical source for
project agent roles, kickoff commands, and pipeline templates; `.claude/agents` and `.claude/commands` are symlinks to
it so Claude Code discovers them. Repository rules in [AGENTS.md](../AGENTS.md) remain authoritative; the operator
playbook is [docs/agent-teams.md](../docs/agent-teams.md).

This file owns the stage/gate state table, handoff protocol, ownership, coordination, lifecycle, lean run rules, frozen
evidence/delta rules, area artifact naming, prompt and command ceilings, and pipeline verification gates. `AGENTS.md`
owns repository policy, [docs/agent-teams.md](../docs/agent-teams.md) is the operator playbook linking here, role
prompts own role procedure, templates own artifact formats, `tools/check_agent_assets` owns validation,
`.agents/skills/golang-skills-maintainer/` owns maintainer procedure (product skill authoring, verification matrix and
commands, repository operations), `.agents/skills/git-workflow/` owns repository Git procedure, and
[`.agents/skills/README.md`](skills/README.md) owns vendor provenance, overrides, and assignments. Full gate transition
tables live only here; safety invariants may be mirrored in commands and role prompts.

Use this pipeline for **team runs** that split work across multiple agents and for design-only `/team-discuss <idea>`
discussions that stop at an approved design. The pipeline is lean by default: risk tiers and active/spawn caps
([Risk tiers and lean runs](#risk-tiers-and-lean-runs)), scoped reads
([Read scopes and context packs](#read-scopes-and-context-packs)), soft artifact targets
([Lean artifacts](#lean-artifacts)), and mechanical prompt/command ceilings
([Prompt and command ceilings](#prompt-and-command-ceilings)) reduce fixed context without weakening any gate. Only the
Small/sequential tier skips the run (≤ ~2 files **and** no design decisions **and** no skill/validator/policy/gate
impact; serial or single-writer work alone does not qualify): the lead either directs the user to a normal session or
confirms the exact intended tracked edits with the user via `AskUserQuestion` before editing.

## Layout

```text
.agents/
  README.md                  # this contract
  agents/*.md                # Claude Code agent/teammate definitions
  commands/team.md           # /team <task> gated implementation kickoff command
  commands/team-discuss.md   # /team-discuss <idea> design-only discussion command
  templates/*.md             # tracked templates for pipeline artifacts
  skills/README.md           # vendor provenance, project-skill separation, overrides, update flow
  skills/LICENSE             # upstream MIT license for vendored skills
  skills/brainstorming/      # vendored upstream skill folder, unmodified
  skills/receiving-code-review/  # vendored upstream skill folder, unmodified
  skills/verification-before-completion/  # vendored upstream skill folder, unmodified
  skills/writing-plans/      # vendored upstream skill folder, unmodified
  skills/golang-skills-maintainer/  # local project skill: SKILL.md plus references, authored here, not locked
  skills/git-workflow/        # local project skill: Git workflow SKILL.md plus references, authored here, not locked
```

Claude Code wiring:

- `.claude/agents` is a relative symlink resolving to `.agents/agents`.
- `.claude/commands` is a relative symlink resolving to `.agents/commands`.
- `.claude/skills` is a relative symlink resolving to `.agents/skills`.
- `.claude/settings.json` is a regular file that enables teams and task tools.
- `skills-lock.json` at the repository root pins each vendored skill's source, commit, path, and content hash for
  `npx skills`; local project skills (`golang-skills-maintainer`, `git-workflow`) are not lock entries.

Per-run state lives at `.agents-runs/<YYYY-MM-DD-NNN-slug>/`:

```text
run.md                              # lead-maintained goal, Design approval, gate, ownership map, task board, stage history
design.md                           # skill-architect output with Status and User approval
handoffs/
  T1-lead-to-golang-author.md
  T2-golang-author-to-verifier.md
  ...
evidence/<topic>.md                 # source-researcher claims/evidence
evidence/changes-files.txt          # lead-owned frozen manifest (base, exclusions, status/diff/untracked)
evidence/changes.diff               # lead-owned scoped diff; diff-<area>.patch when large or disjoint
evidence/content-hashes.txt         # lead-owned mirror of PASS content hashes from verify-NN.md
evidence/removed/<path>             # removed-content artifact when deletion coverage is omitted
verification/verify-01.md           # verifier output; increment per rework round
verification/verify-01-<area>.md    # approved Heavy split only; primary verifier synthesizes verify-NN.md
reviews/review-01.md                # reviewer output; increment per rework round
reviews/review-01-<area>.md         # approved Heavy split only; primary reviewer synthesizes review-NN.md
release.md                          # final integration/release summary
```

`.agents-runs/` is local scratch like `.plans/`, `.superpowers/`, and `.playwright-mcp/`; it is gitignored and must
never be committed.

## Agent definition conventions

`tools/check_agent_assets` (`npm run check:agents`) enforces these rules:

- Agent frontmatter has `name` matching the filename (lowercase hyphenated), a trigger-oriented `description` starting
  with the `Use when` prefix, `tools`, and `model: inherit`.
- Agent prompts, commands, `AGENTS.md`, and local project-skill files stay within raw-character ceilings enforced by
  `agent-prompt-size`, `command-size`, `agents-md-size`, `project-skill-size`, and `project-reference-size` (see
  [Prompt and command ceilings](#prompt-and-command-ceilings)).
- `skills` is an optional YAML list of installed vendored skills; every listed skill must exist under `.agents/skills/`,
  must not be a local project skill (`agent-skill-project`), and agents that list skills must include `Skill` in
  `tools`. Supported forms: omitted, a single-line flow list (`skills: [a, b]`, quoted items, optional trailing comment
  after `]`, and empty `skills: []`), or a block list of `- item` lines indented or at the key's level (quoted items,
  optional trailing comments outside quotes, and blank or comment-only lines before or between items). Rejected with an
  `agent-skills` finding: non-list scalars (`skills: brainstorming`, `skills: null`), empty or null block values,
  multi-line or unclosed flow lists, comments or nested values inside flow lists, mappings, trailing commas, empty
  items, and unterminated or trailing-junk quoted items.
- Only `team-lead` may invoke `Agent(...)`, and every handle names a defined agent. `team-lead` is required.
- Every specialist (every role except `team-lead`) lists `SendMessage` and the shared Task tools (`TaskCreate`,
  `TaskGet`, `TaskList`, `TaskUpdate`); `team-lead` is exempt from this coordination requirement.
- Report-only roles (`skill-architect`, `source-researcher`, `verifier`, `reviewer`) do not list `Edit` or
  `NotebookEdit`.
- Agents that list `Grep` or `Glob` do not list `Bash`.
- Commands have frontmatter `description` and a non-empty body. `team.md` and `team-discuss.md` are both required; each
  adopts `.agents/agents/team-lead.md` and sets `disable-model-invocation: true` so only a user can start a team run or
  design-only discussion. Extra non-required commands keep only the generic frontmatter, description, and body checks.
- The 7 templates cover the required stage sections; `TEMPLATE_SECTIONS` stays unchanged and is verified by the tracked
  static gate-preservation tests.
- Tracked static gate-preservation tests in `tools/check_agent_assets/tests/test_check_agent_assets.py` read the final
  repository assets and assert unchanged gate state/approval values, safety/gate markers, lead-only `AskUserQuestion`,
  and unchanged `TEMPLATE_SECTIONS`; they run under `npm run check:agents`.
- `.claude/settings.json` contains exactly the required `env` keys with value `"1"` (no extra top-level or `env` keys);
  changing settings requires updating the validator, tests, and `docs/agent-teams.md` together.
- Required scratch entries (`.agents-runs/`, `.plans/`, `.superpowers/`, `.playwright-mcp/`) stay in `.gitignore`
  without unignore negations.
- Vendored `.agents/skills/<name>/**` folders for the skills listed in `skills-lock.json` (with `SKILL.md` and upstream
  helpers) plus `.agents/skills/LICENSE` and `.agents/skills/README.md` are present, and the lock validates: schema,
  shared commit, computed hashes over each skill folder, and pinned-commit agreement with `.agents/skills/README.md` and
  `docs/agent-teams.md`.
- Local project skills in `PROJECT_SKILLS` (`golang-skills-maintainer`, `git-workflow`) are validated separately from
  vendored skills: `SKILL.md` frontmatter (`name` matches the directory, `description` starts with `Use when` and stays
  under 1,024 characters), required references from `PROJECT_SKILL_REFERENCES` per skill (`skill-reference` when
  missing: maintainer's `skill-authoring.md`, `verification.md`, `repo-operations.md`; Git workflow's
  `branching-and-commits.md`, `pull-requests-and-review.md`, `releasing.md`, `safety-and-recovery.md`), and
  raw-character ceilings (`agents-md-size` on `AGENTS.md`, `project-skill-size` on project `SKILL.md`, and
  `project-reference-size` on each project reference). Local skills are never vendored, never enter `skills-lock.json`,
  and are never assigned through `skills:`; unlisted extra directories under `.agents/skills/` still fail `skill-extra`.

Manual conventions (not checked by the script):

- Report-only roles use `Write` only for their assigned run artifact and stay read-only on tracked files.
- Role prompts enforce each agent's editing scope.
- `verifier` uses `Bash` only for checks.
- `team-lead` uses `ListAgents` and `TaskStop` for monitoring and shutdown.
- `team-lead` is the only role that lists `AskUserQuestion` and is the sole user communicator; teammates never ask the
  user directly and route questions to `main`.
- `team-lead` writes `run.md` and handoffs; `skill-architect` writes `design.md` and applies user decisions relayed by
  the lead.
- `skills:` assignments match the tables in `docs/agent-teams.md` and `.agents/skills/README.md`; the local project
  skills are not assigned, and role prompts point directly to their owning references.
- Writers and `repo-steward` never commit, push, merge, rewrite history, or run destructive Git; `verifier` runs
  read-only checks; the lead follows the Git scope in [Ownership rules](#ownership-rules).

## Vendored skills

Upstream skills from [obra/superpowers](https://github.com/obra/superpowers) are vendored under `.agents/skills/` and
assigned through agent `skills:` frontmatter. [`.agents/skills/README.md`](skills/README.md) records the pinned commit,
MIT license attribution, assignments, overrides, and update flow. Vendored files stay unmodified so `skills-lock.json`
hashes and `npx skills check` remain valid. `team-lead` and `skill-architect` use `brainstorming` only for vague or
multi-option design work and `writing-plans` only for non-trivial multi-task breakdowns; every agent uses
`verification-before-completion` before completion claims; authors and `repo-steward` use `receiving-code-review` on
rework. Teammates do not inherit `skills:` preloading, so they invoke assigned skills explicitly with the `Skill` tool.
`npx skills list` and `npx skills check` are read-only; agents and PR runs never run mutating `add`, `update`, or
non-dry-run `install`. The scheduled `.github/workflows/refresh-skills.yml` job is the sole automated caller; see the
[update flow](skills/README.md#updating). The four folders `brainstorming`, `receiving-code-review`,
`verification-before-completion`, and `writing-plans` are the only vendored skills.

## Local project skills

Two local project skills are authored here:

- `.agents/skills/golang-skills-maintainer/` holds maintainer procedure: `SKILL.md` routes maintainer tasks to
  `references/skill-authoring.md` (product-skill contract, Go content rules, lint v2, version floors),
  `references/verification.md` (change-class verification matrix, commands, fixtures, smoke/waiver rules), and
  `references/repo-operations.md` (docs, Repo Map, Markdown/CI tooling, agent assets, release checks).
- `.agents/skills/git-workflow/` holds repository Git procedure: `SKILL.md` routes branch/commit, pull request/review
  and automated-PR, release tagging, and safety/recovery procedures to its references.

Both are discovered through the `.claude/skills` symlink but are distinct from the lock-listed vendored folders: they
are authored here, not pinned, not in `skills-lock.json`, never updated by `npx skills`, and not assigned through agent
`skills:` frontmatter — role prompts point directly to the owning reference instead. They set `metadata.internal: true`
so the `skills` CLI hides them from default discovery; `INSTALL_INTERNAL_SKILLS=1` opts in. `tools/check_agent_assets`
(`npm run check:agents`) allows them through the explicit `PROJECT_SKILLS` allowlist, validates their frontmatter and
required references, enforces raw-character ceilings on `AGENTS.md` (9,000), project `SKILL.md` (2,500), and each
project reference (8,000), and Prettier-checks their Markdown via `format:agents`/`check:agents` (vendored skill folders
are excluded by pattern in `.prettierignore`). See [`.agents/skills/README.md`](skills/README.md) for provenance and
update separation.

## Risk tiers and lean runs

The lead coordinates and is not counted as an active teammate. `active` means concurrently running teammates besides the
lead; `spawns` means all teammates spawned for the run (lead excluded), including the design-stage `skill-architect`,
the optional `source-researcher`, split area agents, and any stopped attempts. Small/sequential is the only no-run path;
every fresh run-based tier includes `skill-architect`, `design.md`, and the user design gate — a compact design is
shorter, not omitted. "Design already fixed" applies only through verified named approved-run reuse. Reuse requires an
explicitly named run path per [User design gate](#user-design-gate) and never skips independent verification or review.

| Tier             | Objective trigger                                                                                                                                            | Teammates (spawns; max active besides lead)                                                                                                                                                                                                                                                                                                                                                 | Gates                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Small/sequential | ≤ ~2 files **and** no design decisions **and** no skill/validator/policy/gate impact; serial execution or a single writer alone does **not** qualify         | Lead only; no run/artifacts; pre-edit `AskUserQuestion` confirmation                                                                                                                                                                                                                                                                                                                        | Existing lightweight confirmation only                                              |
| Light            | Docs/config/agent-asset wording or small repo-doc updates; typically ≤ ~10 files and 1 layer; no skill content, validator/policy logic, or gate-logic change | Fresh: `skill-architect` (compact design) → one `repo-steward` writer → verifier → reviewer = **≤4 spawns** (reuse ≤3); max active 2 (typically 1 during build)                                                                                                                                                                                                                             | User design gate, independent verify, independent review, evidence, frozen manifest |
| Standard         | Skill guide/reference authoring in 1–2 dirs, or validator/tooling behavior; typically ≤ ~20 files and ≤2 layers                                              | **≤5 spawns total** including `skill-architect`, optional `source-researcher`, writer(s) (`golang-author`/`package-author` per skill dir and/or `repo-steward` per tooling/docs layer), verifier, reviewer (up to 2 writer/researcher spawns with architect; reuse omits architect → ≤4); combinations exceeding 5 → Heavy; max active 3                                                    | Same, full                                                                          |
| Heavy            | New package skill, > ~20 files, ≥3 layers/cross-layer release, security-sensitive, or approved split verifier/reviewer (>~25 files or disjoint risk areas)   | Full preset incl. `repo-steward`; **≤8 spawns fresh** (architect + optional researcher + up to 4 writers, i.e., up to 5 writer/researcher spawns + verifier + reviewer) or **≤7 reuse** (no architect; up to 5 writer/researcher spawns + verifier + reviewer); design/handoff-declared split verifier/reviewer adds +1 per extra area agent, capped **≤10 fresh / ≤9 reuse**; max active 4 | Same, full; one canonical verdict via synthesis owner                               |

Rules:

- Default to **2–3 active** teammates besides the lead (heavy exception ≤4); spawn caps include the optional researcher
  and split agents. If the needed role set exceeds a cap, reduce writers, drop the researcher, or re-scope/upgrade with
  user approval.
- Verifier and reviewer are independent and sequential by default. Split them only under approved Heavy conditions with
  area artifacts and one canonical synthesis verdict ([Ownership rules](#ownership-rules)); declare the split in the
  design/handoff.
- Merge small same-layer tasks without sharing files. `repo-steward` owns tooling/docs/scaffold writes and never edits
  `skills/**`.
- Give `source-researcher` one bounded attempt per claim set; mark blocked claims `unverified` with a reason and respawn
  only with new scope or evidence. The lead stops stalled roles once.
- Keep `skill-architect` available through the gate (respawn it to apply state changes); shut it down after approval
  unless a re-gate is likely. Other roles stop as soon as their artifact is complete or read; `TaskStop` is the fallback
  and `release.md` records shutdown.

## Read scopes and context packs

Every handoff is the context pack: read the handoff and `run.md` first, then only the sections the task requires using
heading/offset reads. Handoff `## Inputs to read first` caps at ≤8 `path` + section/anchor or `full` items, and handoffs
link `design.md` sections for rationale instead of restating them. Never read full docs outside this matrix unless the
handoff says `full`.

**Fallback:** `AGENTS.md` wins on any conflict. If a referenced path or section is missing, read the owning contract
file in full, or stop and report to the lead/verifier and record the missing reference in the artifact/handoff; never
guess. The `SKILL.md` floor applies only to missing skill references.

Full owning-layer reads for verifier/reviewer (record files read in `verify-NN.md` / `review-NN.md`):

- Pipeline / agent-assets change: full `.agents/README.md` (state table, handoff protocol, ownership, coordination,
  lifecycle, verification, lean rules), `AGENTS.md` Hard rules/Repo Map/Verification/Definition of Done,
  `docs/agent-teams.md` pipeline sections (activation, discussing, roster, presets, run sequence, verification gate,
  guardrails, troubleshooting), `.agents/skills/golang-skills-maintainer/references/repo-operations.md`, and changed
  commands/agents/templates.
- Skill content change: full `AGENTS.md` Hard rules/Repo Map/Verification/Definition of Done, full
  `docs/skill-architecture.md`, `.agents/skills/golang-skills-maintainer/references/skill-authoring.md` and
  `verification.md`, changed `SKILL.md`/guides/references, related templates.
- Validator/tooling change: full `AGENTS.md` Hard rules/Repo Map/Verification/Definition of Done, `.agents/README.md`
  verification/ownership/handoff/lean rules, `.agents/skills/golang-skills-maintainer/references/verification.md` and
  `repo-operations.md`, changed `tools/check_agent_assets/**`, `package.json`, tests.

| Role                               | Always first                                                                                                                                                                                                                                                          | Read only when task/change requires it                                                                                                                                                 | Not by default                                                         |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `team-lead`                        | Handoff/run state; `AGENTS.md` Hard rules, Repo Map, Verification, Definition of Done; `.agents/skills/git-workflow/SKILL.md`; `.agents/README.md` gate/handoff/ownership/coordination/lean rules; `docs/agent-teams.md` presets/run sequence/verification/guardrails | `docs/skill-architecture.md`, skill files, and `golang-skills-maintainer/references/*.md` for skill scope; full docs for cross-layer                                                   | Unrelated guides/skills, vendor, prior runs                            |
| `skill-architect`                  | Handoff, `run.md`, task files/evidence, `.agents/README.md` gate/ownership/handoff, design template                                                                                                                                                                   | `AGENTS.md` Hard rules and `golang-skills-maintainer/references/skill-authoring.md` when skill; `docs/skill-architecture.md` for boundaries; `docs/agent-teams.md` for pipeline design | Unrelated guides/skills, vendor                                        |
| `golang-author` / `package-author` | Handoff, `run.md`; `AGENTS.md` Hard rules, Repo Map; `golang-skills-maintainer/references/skill-authoring.md`, `verification.md`; assigned `SKILL.md`, hubs/leaves/references, `evidence/*.md`                                                                        | `docs/skill-architecture.md` for boundaries; `docs/agent-teams.md` role/guardrail sections                                                                                             | Unrelated guides/skills/docs, vendor, other handoffs                   |
| `source-researcher`                | Handoff, `run.md`, `AGENTS.md` Hard rules (version floors), `golang-skills-maintainer/references/skill-authoring.md`, `verification.md`, evidence template, named claims/sources                                                                                      | Relevant guide `## Sources` or docs when the claim lives there                                                                                                                         | Full skill tree/docs unless claim is about them                        |
| `repo-steward`                     | Handoff, `run.md`; `AGENTS.md` Hard rules, Repo Map, Verification, Definition of Done; `golang-skills-maintainer/references/repo-operations.md`, `verification.md`; `CONTRIBUTING.md` Verify/What not commit; assigned files                                          | `skill-authoring.md` when mirroring skill docs; `docs/index.md` for docs and prompt examples; `.agents/README.md`/`docs/agent-teams.md`/`docs/skill-architecture.md` when assigned     | Skill content unless referenced, vendor, other handoffs                |
| `verifier`                         | Handoff, `run.md`, design acceptance/verification; full owning-layer files per change class above; change-class matrix in `golang-skills-maintainer/references/verification.md`; frozen manifest/diff + changed paths                                                 | Tools source only to diagnose a failure; working files for diff context                                                                                                                | Unrelated guides/skills/vendor, old artifacts, duplicate runs          |
| `reviewer`                         | Handoff, design scope/acceptance, `verify-NN.md`, scoped manifest/diff + changed files; full owning-layer files per change class above                                                                                                                                | Working files for diff context; validator source when validator changed; relevant evidence                                                                                             | All handoffs, unchanged docs/agents/templates, vendor, unrelated files |

## Lean artifacts

All required template sections and fields stay required; these are default soft targets. Evidence-rich exceptions are
allowed with a stated reason: exact commands, observed results, and failure evidence always win.

| Artifact     | Default target                                                 | Content rules                                                                                                                                                                                                                                                                                                                                          |
| ------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Handoff      | ≤80 lines (≤120 only for a new-behavior spec one writer needs) | Goal 1–3 lines; inputs ≤8 paths + sections; exact allowed/out-of-scope; 3–6 criteria; task-specific constraints + links; command subset/reference; Result cites verification and lists files + one line per command result (full output only failures); no restating design/`AGENTS.md`; include frozen manifest/diff paths for verify/review handoffs |
| Design       | ≤300 lines (≤400 heavy; stated exception)                      | Decisions/ownership/acceptance/questions/risks; reference findings/evidence by ID; single-writer detail in handoff; no long command blocks/test lists                                                                                                                                                                                                  |
| Verification | ≤~100 lines; ≤~15 grouped command rows first round             | One row per logical check: exit code + key observed result; full output only failures/load-bearing; counts + new/failed test names (not all `-v`); group N/A; delta rows on re-verify cite prior rows; owning-layer read list and smoke pending/waiver recorded; content-hash snapshot at PASS; no duplicate direct runs unless failure                |
| Review       | ≤~80 lines                                                     | Findings first with `file:line`/evidence/fix; checked-and-clear one line per area; cite verify (no re-proof); record actual inputs/read list/lines read, removed-line audit, area synthesis if split, limitations, verdict                                                                                                                             |
| Evidence     | ≤~100 lines                                                    | Claims table; mark blocked claims `unverified`; manifest/diff/content hashes/removed-content artifacts listed; no duplicate prose                                                                                                                                                                                                                      |
| Release      | ≤~60 lines                                                     | Link design/verify/review/area reports; changed files; commands/results summary; commit/PR status; smoke pass or explicit user acceptance reference; shutdown; final artifact bytes/spawns; no re-pasted logs                                                                                                                                          |
| Run          | Keep structural size                                           | Required fields/board/stage history; artifact index/ownership includes area reports/evidence; no prose duplication                                                                                                                                                                                                                                     |
| Frozen diff  | Scoped/split                                                   | Full manifest incl. untracked; content diff only review scope; no vendor/out-of-scope; no duplicate new-file reads; deletion/rename evidence per [Frozen evidence and delta re-verification](#frozen-evidence-and-delta-re-verification)                                                                                                               |

## Prompt and command ceilings

`tools/check_agent_assets` enforces raw file character ceilings through rules `agent-prompt-size`, `command-size`,
`agents-md-size`, `project-skill-size`, and `project-reference-size` (plus `agents-md-missing` when `AGENTS.md` is
absent). The counted unit is `len(path.read_text(encoding="utf-8"))` — the whole file including frontmatter and body
with LF line endings — via the shared `raw_char_count` helper, with no normalization.

- `AGENT_PROMPT_CEILINGS` sets an explicit ceiling for each current role: `team-lead` 16,500, `skill-architect` 6,500,
  `golang-author` 5,000, `package-author` 5,500, `source-researcher` 4,500, `repo-steward` 5,500, `verifier` 8,500,
  `reviewer` 7,500; `AGENT_PROMPT_DEFAULT_CEILING` is 8,500 (the largest current non-lead role ceiling) for new roles.
- `COMMAND_CEILINGS` sets `team.md` 4,000 and `team-discuss.md` 3,500; `COMMAND_DEFAULT_CEILING` is 4,000 for extra
  commands.
- Repository ceilings: `AGENTS.md` 9,000 (`agents-md-size`), local project `SKILL.md` 2,500 (`project-skill-size`), and
  each Markdown file under any project skill's `references/` directory 8,000 (`project-reference-size`).
- Calibration: `ceiling = ceil(trimmed_chars * 1.15 / 500) * 500` (15% margin, rounded up to the nearest 500). Changing
  a prompt or command, or adding a role or command, requires updating these constants and their tests deliberately.
- Rules report path, actual chars, and ceiling with the existing message formats. Boundary tests cover N (pass) and N+1
  (fail) for role-specific/default agent ceilings, required/extra command ceilings, `AGENTS.md`, project `SKILL.md`, and
  project reference ceilings; current repository assets pass.
- Tracked static gate-preservation tests live in `tools/check_agent_assets/tests/test_check_agent_assets.py` (run by
  `npm run check:agents`): they read the final repository assets and assert unchanged gate state/approval values,
  approval-before-build and design-only markers, reuse invalidation, clarification format, lead-only
  `AskUserQuestion`/route-to-main, architect keep/respawn and sole `design.md` writer, ownership, and unchanged
  `TEMPLATE_SECTIONS`.
- Do not weaken or bypass a ceiling to fit a prompt; calibrate and update constants/tests instead. Run-artifact targets
  stay soft; there are no hard run-artifact budgets.

## Stages and gates

| Stage     | Owner                                                                           | Entry                                                                     | Artifact(s)                                                                                                            | Exit gate                                                                                                                                                                                |
| --------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `intake`  | `team-lead`                                                                     | `/team` or `/team-discuss` request                                        | `run.md` initialized with `Design approval: pending`; goal, scope, acceptance criteria, constraints, branch, owner map | Goal and boundaries recorded                                                                                                                                                             |
| `design`  | `skill-architect` (+ `source-researcher` in parallel when claims need evidence) | Intake complete                                                           | `design.md` (`Status`, `User approval`); `evidence/*.md`; tasks and ownership map                                      | User design gate passes with explicit user approval recorded in both `run.md` and `design.md`, or the user stops the run; `/team-discuss` ends here on approval with `Status: completed` |
| `build`   | `golang-author` / `package-author` (+ `repo-steward` for docs/tooling scope)    | Explicit user approval in both `run.md` and `design.md`; handoff per task | Repo edits in assigned scope; handoff `## Result`; self-checks recorded                                                | All build handoffs done; edits frozen                                                                                                                                                    |
| `verify`  | `verifier`                                                                      | Build frozen                                                              | `verification/verify-NN.md`                                                                                            | Gate passes, or failure handoff returns to owner for rework                                                                                                                              |
| `review`  | `reviewer`                                                                      | Verification passes                                                       | `reviews/review-NN.md`                                                                                                 | No blocking or important findings, or findings return to owner for rework                                                                                                                |
| `release` | `team-lead` + `repo-steward`                                                    | Review clean                                                              | Docs/Repo Map sync, final verification, `release.md`                                                                   | No unintended or stray files (intended uncommitted changes allowed when no commit was requested); commands and observed results reported; teammates shut down; commit/PR only when asked |

Rework loops through `build` → `verify` → `review`, incrementing `-NN` round numbers every time. Verifier and reviewer
are independent and sequential by default; split only under approved Heavy conditions
([Risk tiers and lean runs](#risk-tiers-and-lean-runs)) with area reports (`verify-NN-<area>.md`, `review-NN-<area>.md`)
and one canonical verdict from the primary synthesis owner. Release checks the `AGENTS.md` Repo Map and Definition of
Done and records smoke pass or explicit user waiver before commit/PR/merge; headless smoke pending blocks release
([Headless smoke gate](#headless-smoke-gate)).

### User design gate

The user design gate runs inside `design` (no separate stage value). It is the mandatory confirmation point before any
build work: no build task, build-author spawn, tracked-file edit, commit, push, or pull request happens until the user
explicitly approves a `Status: proposed` design. The initial `/team` request, task text, clarification answers, file
presence, and old runs that lack the approval fields are never approval.

`team-lead` writes `run.md`, records the gate in its `## User design gate` section, and is the only user communicator;
only `team-lead` invokes `AskUserQuestion`, and teammates route questions to `main`. `skill-architect` is the sole
`design.md` writer and applies user decisions relayed by the lead. **Clarification format:** consolidate each question
round with context in the user's terms, 2–4 concrete options and trade-offs, one recommendation, and blocking impact;
ask via `AskUserQuestion`, record questions, answers, and timestamps in `run.md`, and relay answers to
`skill-architect`, repeating until no blocking questions remain; record non-blocking defaults as explicit assumptions in
`design.md`.

| Gate step                      | Writer(s)                                | `run.md` `Design approval` | `design.md` `Status` | `design.md` `User approval` |
| ------------------------------ | ---------------------------------------- | -------------------------- | -------------------- | --------------------------- |
| Run initialized                | lead (`run.md`); architect (`design.md`) | `pending`                  | `draft`              | `pending`                   |
| Draft / clarification rounds   | architect; lead relays answers           | `pending`                  | `draft`              | `pending`                   |
| Ready for user decision        | architect sets design; lead presents     | `pending`                  | `proposed`           | `pending`                   |
| User approves                  | architect updates; lead records          | `approved`                 | `approved`           | `approved`                  |
| User requests changes          | lead records; architect updates          | `changes_requested`        | `draft`              | `changes_requested`         |
| Re-proposed after revision     | architect updates; lead records          | `pending`                  | `proposed`           | `pending`                   |
| User stops                     | lead records; architect updates          | `stopped`                  | `rejected`           | `stopped`                   |
| `/team` reuses approved design | lead verifies both files                 | `approved` (unchanged)     | `approved`           | `approved`                  |
| Mid-build scope change re-gate | lead + architect                         | `pending`                  | `proposed`           | `pending`                   |

Gate rules:

- `Design approval` is `pending` while the design is drafted, clarified, proposed, or re-proposed; `changes_requested`
  only while revising after a change request; `approved` unlocks build; `stopped` ends the run.
- `design.md` `Status` values are `draft`, `proposed`, `approved`, and `rejected`; `User approval` values are `pending`,
  `approved`, `changes_requested`, and `stopped`. Approval is valid only when both files agree; on mismatch, treat the
  design as unapproved, reset `run.md` to `pending` and `design.md` to `draft`/`pending`, and run the gate again.
- **Design-only and reuse invalidation.** `/team-discuss` stops at approved design: the lead marks the design-only run
  `Status: completed`, shuts down spawned teammates, and reports the run and design paths. A later
  `/team <task> <run-or-design-path>` reuses the named run in place only after verifying `run.md`
  `Design approval: approved`, `design.md` `Status: approved` / `User approval: approved`, no pending change requests,
  unresolved questions, or later user answers, and matching task scope and acceptance criteria; it then reopens the run
  at `Current stage: build`, `Status: in_progress`. Reuse invalidation: reuse requires an explicitly named path (no
  auto-discovery) and rejects stopped runs, missing or mismatched approval fields, and new scope; unapproved, stopped,
  missing-field, mismatched, or scope-changed runs never build; they re-enter the gate or create a fresh run (ask the
  user before reopening a stopped run).
- Changes requested reset the design to `draft`/`changes_requested`, then revised `proposed`/`pending`, and the lead
  asks again. Stop sets `Design approval: stopped`, `Status: rejected`, `User approval: stopped`, and ends without
  build. Ambiguous or combined answers (for example approval plus an unresolved change) are not approval.
- **Mid-build re-gate.** A material scope or acceptance-criteria change after approval freezes edits and re-gates before
  build resumes: the lead asks the user, `skill-architect` resets `design.md` to `Status: proposed` /
  `User approval: pending`, and the lead resets `run.md` `Design approval: pending`; fresh explicit approval is required
  before build resumes. Minor implementation choices inside the approved design do not.
- **Small/sequential.** No-run work qualifies only for ≤ ~2 files, no design decisions, and no
  skill/validator/policy/gate impact (serial or single-writer alone does not qualify); the lead either directs the user
  to a normal session or shows the exact intended tracked change and confirms it via `AskUserQuestion` before editing.
- **Architect keep/respawn.** `skill-architect` is the sole `design.md` writer; keep/respawn it through the gate to
  apply state changes (the lead never edits `design.md`) and shut it down after approval unless a re-gate is likely.
- The `## User design gate` section in `.agents/templates/run.md` is a documented template convention;
  `tools/check_agent_assets` validates command structure, not gate prose. Keep the state rules above as the source of
  truth when editing commands, prompts, templates, or docs.

## Handoff protocol

Every stage transition uses a handoff file copied from `.agents/templates/handoff.md`. Teammates do not inherit the
lead's conversation, so each handoff is self-contained:

- Header: run ID, task ID, stage, status (`ready`, `in_progress`, `blocked`, `done`), from/to, owner, timestamps,
  dependencies, artifact links; verify/review handoffs name the frozen manifest and scoped diff paths.
- Brief: goal (1–3 lines), inputs to read first (≤8 `path` + section/anchor or `full` items; no full-doc reads outside
  [Read scopes and context packs](#read-scopes-and-context-packs) unless marked `full`), allowed writes, out-of-scope
  paths, deliverable, 3–6 acceptance criteria, task-specific constraints/version floors (link owner files instead of
  copying), command subset/reference, and stop/escalate conditions. Link `design.md` sections rather than restating
  them, and stay within the [Lean artifacts](#lean-artifacts) soft target (≤80 lines; ≤120 for a new-behavior spec).
- `## Result`: filled by the receiving writer (`golang-author`, `package-author`, `repo-steward`) with files changed,
  commands and observed results (cite verification; one line per command result, full output only for failures),
  blockers, and next handoff path.

Report-only specialists (`skill-architect`, `source-researcher`, `verifier`, `reviewer`) write only their own artifact
under the run directory and return a summary; the lead links that artifact from `run.md` and the handoff. The lead owns
`run.md` and its task board, handoff briefs, and `release.md`. Design-only `/team-discuss` runs create handoffs only for
design and optional evidence tasks; `skill-architect` records `Status` and `User approval` in `design.md` and the lead
records the gate in `run.md`.

## Ownership rules

- One writer per file set. Before build, the lead records a disjoint ownership map in `run.md` and `design.md` covering
  every changed path or area, including area reports (`verification/verify-NN-<area>.md`, `reviews/review-NN-<area>.md`
  only for an approved Heavy split) and `evidence/**`.
- For the user design gate, `team-lead` is the only writer of `run.md` and the only user communicator; `skill-architect`
  is the only writer of `design.md` and applies decisions relayed by the lead. Keep/respawn the architect through the
  gate; the lead never edits `design.md`.
- `team-lead` does not edit skill guidance; skill content belongs to `golang-author` (`skills/golang/**`) and
  `package-author` (`skills/golang-<package>/**`). Tooling/docs/scaffold work belongs to `repo-steward`, who never edits
  `skills/**`. The lead makes no unassigned writes and only minimal integration fixes when required.
- `skill-architect`, `source-researcher`, `verifier`, and `reviewer` never edit tracked files. Their `Write` tool is
  only for their assigned run artifact.
- Default one verifier and one reviewer write canonical `verification/verify-NN.md` and `reviews/review-NN.md`. Only an
  approved Heavy split may add area agents writing `verification/verify-NN-<area>.md` and `reviews/review-NN-<area>.md`;
  the designated primary verifier/reviewer owns canonical synthesis, confirms every changed path is covered by exactly
  one area, links area reports, and writes the single stage verdict.
- Edits freeze after build. Verification and review run on frozen files
  ([Frozen evidence and delta re-verification](#frozen-evidence-and-delta-re-verification)); any rework returns to build
  and repeats verify → review.
- Never include secrets, tokens, personal data, or private URLs; use `<redacted>` in examples.
- Writers and `repo-steward` never commit, push, merge, rewrite history, or run destructive/history-mutating Git
  (`reset --hard`, `rebase`, `clean -f`, force-push); they run only assigned formatting/self-checks. `verifier` runs
  read-only checks and never edits tracked files. The lead follows the `git-workflow` project skill:
  `git add`/`git commit` only when the user explicitly asks, and push, merge, or open a PR only when explicitly asked;
  never rewrite published history or run destructive Git.
- Release checks: the lead syncs docs via `repo-steward` when needed, confirms the `AGENTS.md` Repo Map covers added,
  moved, or retired top-level assets and the `AGENTS.md` Definition of Done is satisfied, and records the smoke pass or
  explicit user waiver in `release.md`; headless pending smoke blocks release.

## Coordination

- Teammates read their handoff and `run.md` before starting. When Task tools are available, they mark the assigned task
  `in_progress` with `TaskUpdate` and `completed` when done.
- Teammates message `main` (the lead) with `SendMessage` when blocked or scope is ambiguous; otherwise they return a
  concise summary when finished. When a vendored skill says to ask the human partner, teammates send the question to
  `main`; the lead is the sole user communicator and the only role that invokes `AskUserQuestion`.
- The lead consolidates open questions with context, 2–4 options and trade-offs, a recommendation, and blocking impact;
  records the questions, answers, and timestamp in `run.md` `## User design gate`; and relays decisions to
  `skill-architect`. The lead never edits `design.md`.
- Only the lead spawns teammates; nested teams are not supported. Keep active teammates at 2–3 by default (heavy ≤4) and
  within the tier spawn caps ([Risk tiers and lean runs](#risk-tiers-and-lean-runs)). The lead waits for teammates
  instead of doing their work, monitors progress, resolves blockers, stops stalled roles once, and shuts teammates down
  as soon as their artifact is complete/read and at release (`TaskStop` fallback); `release.md` records shutdown.
- Send one message per recipient; there is no broadcast.

## Lifecycle

1. Lead handles intake and selects a risk tier ([Risk tiers and lean runs](#risk-tiers-and-lean-runs)):
   `/team-discuss <idea>` starts a design-only run; `/team <task>` first checks for an explicitly named approved run to
   reuse in place (rejecting stopped, missing, mismatched, or new-scope runs; no auto-discovery), then initializes a
   fresh run with `Design approval: pending` and creates only design and optional evidence tasks. Only qualifying
   Small/sequential work skips the run and uses pre-edit confirmation.
2. Lead writes lean handoffs (≤8 inputs; [Lean artifacts](#lean-artifacts)) and spawns only the design teammates needed
   (`skill-architect`, plus `source-researcher` for one bounded evidence attempt) within the tier caps; keep/respawn
   `skill-architect` through the gate. See [docs/agent-teams.md](../docs/agent-teams.md#team-presets).
3. Teammates claim and update their tasks, do their assigned work, write their artifacts or handoff results, and message
   the lead on blockers; the lead mirrors live `TaskList` state in `run.md`.
4. Lead runs the user design gate: consolidate questions in the clarification format, ask with `AskUserQuestion`, record
   answers in `run.md`, relay to `skill-architect`, and ask the user to approve, request changes, or stop. Repeat until
   approved or stopped. `/team-discuss` ends here at approved design with `Status: completed`; no build authors or
   tracked edits occur.
5. Only after explicit approval recorded in both `run.md` and `design.md`, the lead expands the ownership map, creates
   build/verify/review tasks, and spawns only the build teammates needed (`golang-author`, `package-author`, and/or
   `repo-steward` for tooling/docs) within default 2–3 active (heavy ≤4) and tier spawn caps. Verifier and reviewer stay
   independent and sequential unless an approved Heavy split adds area agents with one canonical synthesis verdict. See
   [docs/agent-teams.md](../docs/agent-teams.md#team-presets).
6. Lead freezes edits, validates the frozen manifest/diff against the ownership map and working tree, runs verify →
   review, and loops rework as needed. A material scope or acceptance-criteria change after approval re-opens the design
   gate. Headless smoke is recorded as `manual/unverified (pending)`; interactive smoke passes or explicit user waiver
   is required before commit/PR/merge ([Headless smoke gate](#headless-smoke-gate)).
7. Lead releases: syncs docs/Repo Map via `repo-steward` when needed, checks the `AGENTS.md` Definition of Done, writes
   `release.md` (final artifact sizes, total spawns, shutdown, smoke pass or waiver), shuts down teammates, and reports
   exact commands and observed results. Commit only when the user explicitly asks; push, merge, or open a PR only when
   explicitly asked.

## Frozen evidence and delta re-verification

- **Manifest and base.** State the comparison base (`main`/`origin/main` or branch base commit) in the evidence header
  and handoff. Build `evidence/changes-files.txt` from the union of `git status --porcelain=v1`,
  `git diff --name-status <base>`, `git diff --name-status --cached <base>` when staged, and
  `git ls-files --others --exclude-standard`; include a header with base, exclusions, and each section. Exclusions are
  limited to documented out-of-scope paths (for example `.agents/skills/*/**` vendor content, or `skills/**` when
  unchanged/out of scope).
- **Scoped diff and untracked content.** Capture `evidence/changes.diff` for paths under review from
  `git diff <base> -- . ':(exclude)...'`, plus frozen untracked content via `git diff --no-index /dev/null <path>` (exit
  1 expected) or a temp-index intent-to-add without touching the real index/staging; never commit or stage surprises.
  Split into `evidence/diff-<area>.patch` when >~2,000 lines or disjoint reviewer areas; each reviewer reads only its
  area plus the shared manifest.
- **Deletion/rename coverage.** Record renames/copies with `git diff -M --name-status` and include deletion
  hunks/content in the frozen diff for any deletion or rename whose behavior is not demonstrably covered by paired
  replacement code and verification tests. If omission is allowed, require per-deleted-path verifier coverage evidence
  and an inspectable removed-content artifact (`evidence/removed/<path>` from `git show <base>:<path>`); never omit
  deleted logic without coverage evidence. Reviewer tools have no Bash/git, so all needed evidence stays in artifacts.
- **One evidence owner.** `verify-NN.md` records commands and observed results (plus optional area reports); the
  reviewer cites it, `release.md` cites it, and handoff Results cite it. The verifier compares the frozen manifest, the
  ownership map, and the `git status`/untracked list; do not re-enumerate in prose. Frozen artifacts under `evidence/`
  are lead-owned; the verifier validates them.
- **Strict re-verification.** At `PASS`, the verifier records the content snapshot in `verify-NN.md`: base/manifest hash
  plus a SHA-256 or `git hash-object` content hash for every intended tracked and untracked file, with the exact
  command. The lead mirrors it to `evidence/content-hashes.txt`. Delta re-verification is allowed only for non-normative
  prose/metadata edits that are not owned by gate or skill contracts. **Behavioral (not delta-eligible; full
  change-class checks required):** any change under `.agents/commands/**`, `.agents/agents/**`, `.agents/templates/**`,
  gate/rule text in `.agents/README.md`, `docs/agent-teams.md`, or `AGENTS.md`, `tools/check_agent_assets/**` or
  `tools/markdown_policy/**`, skill guides/references/examples/code blocks/contracts/headings/budgets, `.claude/**`, or
  settings/lock. For eligible edits, re-run affected Markdown/link/policy checks plus scope/manifest, record delta rows,
  and compare content hashes; never use mtime. Any behavioral delta or failure triggers full affected class checks;
  never claim carried-forward checks were re-run.

## Verification matrix

The verifier owns `verify-NN.md` command evidence; the reviewer cites it, and `release.md` cites it. Record exact
commands with exit codes and observed results; skipped checks need reasons; never claim a check passed unless observed.
Change-class verification matrix, baseline commands, manual Go skill checks, Go fixture runs, and smoke/waiver rules
live in
[`.agents/skills/golang-skills-maintainer/references/verification.md`](skills/golang-skills-maintainer/references/verification.md).
Pipeline runs add the frozen manifest, scope diffs, `PASS` content hashes, and delta rules in
[Frozen evidence and delta re-verification](#frozen-evidence-and-delta-re-verification). Change classes and owning-layer
reads follow [Read scopes and context packs](#read-scopes-and-context-packs).

**Removed-line audit.** The reviewer compares old/new commands and prompts in the frozen diff, confirms every removed
normative safety rule moved to an owner file or is intentionally redundant, and records the audit in `review-NN.md`.

**Metric owners.** The verifier records baselines and `wc -l -c` for run/design/handoffs/evidence/verify/tools/diff/
command rows/spawns in `verify-NN.md`; the reviewer records actual inputs, read list, lines read, and review size in
`review-NN.md`; the lead captures frozen evidence, mirrors content hashes, and records final review/release bytes, total
spawns, and shutdown in `release.md`. Label metrics hard or report-only; persisted runs have no token telemetry, so use
these proxies.

### Headless smoke gate

Smoke-test `/team`, `/team-discuss`, the user design gate, named-agent delegation, and teammate spawning in an
interactive Claude Code session. Task tools and teammate spawning do not run headless, so headless sessions record smoke
as `manual/unverified (pending)` and never as a pass. For pipeline, gate, prompt, command, template, or
`docs/agent-teams.md` changes, interactive smoke must pass before commit, push, merge, or PR, or the user must
explicitly accept unverified smoke recorded in `run.md`/`release.md`; otherwise the release is blocked.

Smoke cases:

1. `/team-discuss`: empty, small, or fully specified input; vague/multi-option uses `brainstorming`; clarification round
   format; draft → proposed; approve marks `completed` with no build; changes-requested loop; stop; ambiguous/combined
   answers are not approval; build request redirect; teammate shutdown.
2. `/team`: blocks build tasks/authors/tracked edits before approval in both files; approval recording; mismatch reset;
   changes/stop loops; small/sequential pre-edit confirmation; named approved-run reuse; reuse invalidation (stopped,
   missing fields, mismatch, new scope, no auto-discovery); mid-build scope-change re-gate; clarification format;
   lead-only `AskUserQuestion`; teammate routing to `main`; architect keep/respawn through gate; shutdown.
3. Light-tier run: compact `design.md` plus user gate; scoped reads; lean handoff/artifacts; matrix checks; reviewer
   scope; ceiling/static tests.
4. Release: lead checks Repo Map and Definition of Done; headless smoke pending blocks release without explicit user
   waiver; lead runs `git add`/`git commit` only when the user asks and pushes, merges, or opens a PR only when
   explicitly asked.

### Scaffold and change verification commands

Run the change-class commands in [`verification.md`](skills/golang-skills-maintainer/references/verification.md); the
summary below covers what `npm run check:agents` validates for `.agents/`, `.claude/`, and `docs/agent-teams.md`
changes.

`npm run check:agents` runs Prettier on authored `.agents` Markdown including the local project skills under
`.agents/skills/` (vendored skill folders are excluded by pattern in `.prettierignore`), `docs/agent-teams.md`, and
`tools/**/*.ts`, `tools/check_agent_assets` (required commands, agent frontmatter/tools/handles/coordination,
prompt/command ceilings, `AGENTS.md` and project-skill/reference size guardrails, local project-skill
allowlist/frontmatter/references, templates, lock/provenance, pinned SHA, settings, symlinks, scratch ignores), its unit
tests under `tools/check_agent_assets/tests/` (including ceiling and project-size boundary tests plus static
gate-preservation tests), `tools/refresh-skills/tests/`, `tools/skill-upgrades/tests/`, TypeScript `typecheck`, and
`tools/skill-upgrades/cli.ts validate --lock golang-lock.json`. `npm run format:agents` formats the same authored agent
Markdown and `tools/**/*.ts` scope. `npm run check:md` runs Prettier across `skills/`, `docs/`, `examples/`,
`golang-lock.json`, `schema/`, `skill-upgrades` Markdown, and `.github` globs; markdownlint and the Python policy
checker on `skills/`, `docs/`, and `examples/`; and the policy unit tests. Smoke-test in an interactive session
separately per [Headless smoke gate](#headless-smoke-gate). Confirm `.claude/agents`, `.claude/commands`, and
`.claude/skills` symlinks resolve and `.agents-runs/` is ignored (`check:agents` validates these).

## Scope

`.agents/` is laid out as a tool-neutral home for agent assets, but only Claude Code is wired in this change
(`.claude/agents`, `.claude/commands`, and `.claude/skills` symlinks). Other tools such as OpenCode are future work;
their frontmatter and directory compatibility must be handled before symlinking.
