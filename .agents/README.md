# Agent pipeline

File-based coordination for Claude Code agent-team runs in this repository. This directory is the canonical source for
project agent roles, kickoff commands, and pipeline templates; `.claude/agents` and `.claude/commands` are symlinks to
it so Claude Code discovers them. Repository rules in [AGENTS.md](../AGENTS.md) remain authoritative; the operator
playbook is [docs/agent-teams.md](../docs/agent-teams.md).

Use this pipeline for **team runs** that split work across multiple agents and for design-only `/team-discuss <idea>`
discussions that stop at an approved design. Small or sequential tasks skip the pipeline and use a normal session or one
subagent; if the lead handles a small `/team` task directly, it confirms the intended tracked edits with the user before
editing.

## Layout

```text
.agents/
  README.md                  # this contract
  agents/*.md                # Claude Code agent/teammate definitions
  commands/team.md           # /team <task> gated implementation kickoff command
  commands/team-discuss.md   # /team-discuss <idea> design-only discussion command
  templates/*.md             # tracked templates for pipeline artifacts
  skills/README.md           # vendored skill provenance, overrides, update flow
  skills/LICENSE             # upstream MIT license for vendored skills
  skills/<name>/**           # vendored upstream skill folders: SKILL.md plus helper/script files, unmodified
  runs/                      # ignored per-run state (local scratch)
```

Claude Code wiring:

- `.claude/agents` is a relative symlink resolving to `.agents/agents`.
- `.claude/commands` is a relative symlink resolving to `.agents/commands`.
- `.claude/skills` is a relative symlink resolving to `.agents/skills`.
- `.claude/settings.json` is a regular file that enables teams and task tools.
- `skills-lock.json` at the repository root pins each vendored skill's source, commit, path, and content hash for
  `npx skills`.

Per-run state lives at `.agents/runs/<YYYY-MM-DD-NNN-slug>/`:

```text
run.md                       # lead-maintained goal, Design approval, user design gate, ownership map, task board, stage history
design.md                    # skill-architect output with Status and User approval
handoffs/
  T1-lead-to-golang-author.md
  T2-golang-author-to-verifier.md
  ...
evidence/<topic>.md          # source-researcher outputs
verification/verify-01.md    # verifier outputs; increment per rework round
reviews/review-01.md         # reviewer outputs; increment per rework round
release.md                   # final integration/release summary
```

`.agents/runs/` is local scratch like `.plans/`, `.superpowers/`, and `.playwright-mcp/`; it is gitignored and must
never be committed.

## Agent definition conventions

`tools/check_agent_assets` (`npm run check:agents`) enforces these rules:

- Agent frontmatter has `name` matching the filename (lowercase hyphenated), a trigger-oriented `description` starting
  with the `Use when` prefix, `tools`, and `model: inherit`.
- `skills` is an optional YAML list of installed skills; every listed skill must exist under `.agents/skills/`, and
  agents that list skills must include `Skill` in `tools`. Supported forms: omitted, a single-line flow list
  (`skills: [a, b]`, quoted items, optional trailing comment after `]`, and empty `skills: []`), or a block list of
  `- item` lines indented or at the key's level (quoted items, optional trailing comments outside quotes, and blank or
  comment-only lines before or between items). Rejected with an `agent-skills` finding: non-list scalars
  (`skills: brainstorming`, `skills: null`), empty or null block values, multi-line or unclosed flow lists, comments or
  nested values inside flow lists, mappings, trailing commas, empty items, and unterminated or trailing-junk quoted
  items.
- Only `team-lead` may invoke `Agent(...)`, and every handle names a defined agent. `team-lead` is required.
- Every specialist (every role except `team-lead`) lists `SendMessage` and the shared Task tools (`TaskCreate`,
  `TaskGet`, `TaskList`, `TaskUpdate`); `team-lead` is exempt from this coordination requirement.
- Report-only roles (`skill-architect`, `source-researcher`, `verifier`, `reviewer`) do not list `Edit` or
  `NotebookEdit`.
- Agents that list `Grep` or `Glob` do not list `Bash`.
- Commands have frontmatter `description` and a non-empty body. `team.md` and `team-discuss.md` are both required; each
  adopts `.agents/agents/team-lead.md` and sets `disable-model-invocation: true` so only a user can start a team run or
  design-only discussion. Extra non-required commands keep only the generic frontmatter, description, and body checks.
- The 7 templates cover the required stage sections.
- `.claude/settings.json` contains exactly the required `env` keys with value `"1"` (no extra top-level or `env` keys);
  changing settings requires updating the validator, tests, and `docs/agent-teams.md` together.
- Required scratch entries (`.agents/runs/`, `.plans/`, `.superpowers/`, `.playwright-mcp/`) stay in `.gitignore`
  without unignore negations.
- Vendored `.agents/skills/<name>/**` folders (exactly the four required folders, with `SKILL.md` and upstream helpers)
  plus `.agents/skills/LICENSE` and `.agents/skills/README.md` are present, and `skills-lock.json` validates: lock
  schema (version and fields), shared commit, computed hashes over each skill folder, and pinned-commit agreement with
  `.agents/skills/README.md` and `docs/agent-teams.md`.

Manual conventions (not checked by the script):

- Report-only roles use `Write` only for their assigned run artifact and stay read-only on tracked files.
- Role prompts enforce each agent's editing scope.
- `verifier` uses `Bash` only for checks.
- `team-lead` uses `ListAgents` and `TaskStop` for monitoring and shutdown.
- `team-lead` is the only role that lists `AskUserQuestion` and is the sole user communicator; teammates never ask the
  user directly and route questions to `main`.
- `team-lead` writes `run.md` and handoffs; `skill-architect` writes `design.md` and applies user decisions relayed by
  the lead.
- `skills:` assignments match the tables in `docs/agent-teams.md` and `.agents/skills/README.md`.

## Vendored skills

Upstream skills from [obra/superpowers](https://github.com/obra/superpowers) are vendored under `.agents/skills/` and
assigned through agent `skills:` frontmatter. [`.agents/skills/README.md`](skills/README.md) records the pinned commit,
MIT license attribution, assignments, overrides, and update flow. Vendored files stay unmodified so `skills-lock.json`
hashes and `npx skills check` remain valid. `team-lead` and `skill-architect` use `brainstorming` and `writing-plans`;
every agent uses `verification-before-completion`; authors and `repo-steward` use `receiving-code-review`. Teammates do
not inherit `skills:` preloading, so they invoke assigned skills explicitly with the `Skill` tool.

## Stages and gates

| Stage     | Owner                                                                           | Entry                                                                     | Artifact(s)                                                                                                            | Exit gate                                                                                                                                                                                |
| --------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `intake`  | `team-lead`                                                                     | `/team` or `/team-discuss` request                                        | `run.md` initialized with `Design approval: pending`; goal, scope, acceptance criteria, constraints, branch, owner map | Goal and boundaries recorded                                                                                                                                                             |
| `design`  | `skill-architect` (+ `source-researcher` in parallel when claims need evidence) | Intake complete                                                           | `design.md` (`Status`, `User approval`); `evidence/*.md`; tasks and ownership map                                      | User design gate passes with explicit user approval recorded in both `run.md` and `design.md`, or the user stops the run; `/team-discuss` ends here on approval with `Status: completed` |
| `build`   | `golang-author` / `package-author` (+ `repo-steward` for docs/tooling scope)    | Explicit user approval in both `run.md` and `design.md`; handoff per task | Repo edits in assigned scope; handoff `## Result`; self-checks recorded                                                | All build handoffs done; edits frozen                                                                                                                                                    |
| `verify`  | `verifier`                                                                      | Build frozen                                                              | `verification/verify-NN.md`                                                                                            | Gate passes, or failure handoff returns to owner for rework                                                                                                                              |
| `review`  | `reviewer`                                                                      | Verification passes                                                       | `reviews/review-NN.md`                                                                                                 | No blocking or important findings, or findings return to owner for rework                                                                                                                |
| `release` | `team-lead` + `repo-steward`                                                    | Review clean                                                              | Docs/Repo Map sync, final verification, `release.md`                                                                   | No unintended or stray files (intended uncommitted changes allowed when no commit was requested); commands and observed results reported; teammates shut down; commit/PR only when asked |

Rework loops through `build` → `verify` → `review`, incrementing `-NN` round numbers every time.

### User design gate

The user design gate runs inside `design` (no separate stage value). It is the mandatory confirmation point before any
build work: no build task, build-author spawn, tracked-file edit, commit, push, or pull request happens until the user
explicitly approves a `Status: proposed` design. The initial `/team` request, task text, clarification answers, file
presence, and old runs that lack the approval fields are never approval.

`team-lead` writes `run.md`, records the gate in its `## User design gate` section, and is the only user communicator.
`skill-architect` writes `design.md` and applies user decisions relayed by the lead. Teammates never ask the user
directly; they send questions to `main`. The lead consolidates each question round with context in the user's terms, 2–4
concrete options and trade-offs, one recommendation, and blocking impact, asks via `AskUserQuestion`, records the
questions, answers, and timestamp in `run.md`, and relays the answers to `skill-architect`.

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
- `/team-discuss` stops at approved design: the lead marks the design-only run `Status: completed`, shuts down spawned
  teammates, and reports the run and design paths. A later `/team <task> <run-or-design-path>` reuses the named run in
  place only after verifying `run.md` `Design approval: approved`, `design.md` `Status: approved` /
  `User approval: approved`, no pending change requests or unresolved questions, and matching task scope and acceptance
  criteria; it then reopens the run at `Current stage: build`, `Status: in_progress`. No auto-discovery: reuse requires
  an explicit named path. Unapproved, stopped, missing-field, or scope-changed runs never build; they re-enter the gate
  or create a fresh run (ask the user before reopening a stopped run).
- Changes requested reset the design to `draft`/`changes_requested`, then revised `proposed`/`pending`, and the lead
  asks again. Stop sets `Design approval: stopped`, `Status: rejected`, `User approval: stopped`, and ends without
  build. Ambiguous or combined answers (for example approval plus an unresolved change) are not approval.
- A material scope or acceptance-criteria change after approval freezes edits and re-gates before build resumes; minor
  implementation choices inside the approved design do not.
- A small or sequential `/team` task skips the run and `design.md`; the lead either directs the user to a normal session
  or shows the exact intended tracked change and confirms it via `AskUserQuestion` before editing.
- The `## User design gate` section in `.agents/templates/run.md` is a documented template convention;
  `tools/check_agent_assets` validates command structure, not gate prose. Keep the state rules above as the source of
  truth when editing commands, prompts, templates, or docs.

## Handoff protocol

Every stage transition uses a handoff file copied from `.agents/templates/handoff.md`. Teammates do not inherit the
lead's conversation, so each handoff is self-contained:

- Header: run ID, task ID, stage, status (`ready`, `in_progress`, `blocked`, `done`), from/to, owner, timestamps,
  dependencies, artifact links.
- Brief: goal, inputs to read first, allowed writes, out-of-scope paths, deliverable, acceptance criteria,
  constraints/version floors, commands, and stop/escalate conditions.
- `## Result`: filled by the receiving writer (`golang-author`, `package-author`, `repo-steward`) with files changed,
  commands and observed results, blockers, and next handoff path.

Report-only specialists (`skill-architect`, `source-researcher`, `verifier`, `reviewer`) write only their own artifact
under the run directory and return a summary; the lead links that artifact from `run.md` and the handoff. The lead owns
`run.md` and its task board, handoff briefs, and `release.md`. Design-only `/team-discuss` runs create handoffs only for
design and optional evidence tasks; `skill-architect` records `Status` and `User approval` in `design.md` and the lead
records the gate in `run.md`.

## Ownership rules

- One writer per file set. Before build, the lead records a disjoint ownership map in `run.md` and `design.md`.
- For the user design gate, `team-lead` is the only writer of `run.md` and the only user communicator; `skill-architect`
  is the only writer of `design.md` and applies decisions relayed by the lead.
- `team-lead` does not edit skill guidance; skill content belongs to `golang-author` (`skills/golang/**`) and
  `package-author` (`skills/golang-<package>/**`). `repo-steward` never edits `skills/**`.
- `skill-architect`, `source-researcher`, `verifier`, and `reviewer` never edit tracked files. Their `Write` tool is
  only for their assigned run artifact.
- Edits freeze after build. Verification and review run on frozen files; any rework returns to build and repeats verify
  → review.
- Never include secrets, tokens, personal data, or private URLs; use `<redacted>` in examples.
- Teammates never commit, push, merge, or rewrite history. Only the lead commits when the user asks; pushing, merging,
  or opening a PR requires an explicit request.

## Coordination

- Teammates read their handoff and `run.md` before starting. When Task tools are available, they mark the assigned task
  `in_progress` with `TaskUpdate` and `completed` when done.
- Teammates message `main` (the lead) with `SendMessage` when blocked or scope is ambiguous; otherwise they return a
  concise summary when finished. When a vendored skill says to ask the human partner, teammates send the question to
  `main`; the lead is the sole user communicator and the only role that invokes `AskUserQuestion`.
- The lead consolidates open questions with context, 2–4 options and trade-offs, a recommendation, and blocking impact;
  records the questions, answers, and timestamp in `run.md` `## User design gate`; and relays decisions to
  `skill-architect`. The lead never edits `design.md`.
- Only the lead spawns teammates; nested teams are not supported. The lead waits for teammates instead of doing their
  work, monitors progress, resolves blockers, and shuts teammates down at release.
- Send one message per recipient; there is no broadcast.

## Lifecycle

1. Lead handles intake: `/team-discuss <idea>` starts a design-only run; `/team <task>` first checks for an explicitly
   named approved run to reuse in place, then initializes a fresh run with `Design approval: pending` and creates only
   design and optional evidence tasks. Small or sequential `/team` tasks skip the run and use pre-edit confirmation.
2. Lead writes handoffs and spawns only the design teammates needed (`skill-architect`, plus `source-researcher` when
   evidence is required) for the task preset (see [docs/agent-teams.md](../docs/agent-teams.md)).
3. Teammates claim and update their tasks, do their assigned work, write their artifacts or handoff results, and message
   the lead on blockers; the lead mirrors live `TaskList` state in `run.md`.
4. Lead runs the user design gate: consolidate questions, ask with `AskUserQuestion`, record answers in `run.md`, relay
   to `skill-architect`, and ask the user to approve, request changes, or stop. Repeat until approved or stopped.
   `/team-discuss` ends here at approved design with `Status: completed`; no build authors or tracked edits occur.
5. Only after explicit approval recorded in both `run.md` and `design.md`, the lead expands the ownership map, creates
   build tasks, and spawns only the build teammates needed (see [docs/agent-teams.md](../docs/agent-teams.md)).
6. Lead freezes edits, runs verify → review, and loops rework as needed. A material scope change after approval re-opens
   the design gate.
7. Lead releases, shuts down teammates, and reports exact commands and observed results.

## Verification of this scaffold

When `.agents/`, `.claude/`, or `docs/agent-teams.md` change, run:

- `npm run check:md` for Markdown under `skills/` and `docs/`.
- `npm run check:agents` — Prettier on authored `.agents` Markdown (vendored `.agents/skills/*/` folders excluded) and
  `docs/agent-teams.md`, `tools/check_agent_assets` (including both required command definitions, lock/provenance, and
  pinned-SHA validation), and its unit tests under `tools/check_agent_assets/tests/`.
- `npx skills list` and `npx skills check` when vendored skills change.
- `jq empty .claude/settings.json` and `jq empty skills-lock.json`.
- Smoke-test `/team`, `/team-discuss`, the user design gate, and teammate spawning in an interactive Claude Code
  session; headless sessions cannot spawn teammates, so record those checks as not run rather than passed.
- `git diff --check main` plus trailing-whitespace checks on untracked files from
  `git ls-files --others --exclude-standard`.
- Confirm `.claude/agents`, `.claude/commands`, and `.claude/skills` symlinks resolve and `.agents/runs/` is ignored
  (`check:agents` validates these).

## Scope

`.agents/` is laid out as a tool-neutral home for agent assets, but only Claude Code is wired in this change
(`.claude/agents`, `.claude/commands`, and `.claude/skills` symlinks). Other tools such as OpenCode are future work;
their frontmatter and directory compatibility must be handled before symlinking.
