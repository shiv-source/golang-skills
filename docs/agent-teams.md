# Agent teams

Claude Code agent teams for maintaining `golang-skills`. This playbook covers activation, the agent roster, the
design-only `/team-discuss` flow, risk-tier presets, the `.agents/` handoff pipeline, verification, and guardrails.
Repository rules in [AGENTS.md](../AGENTS.md) remain authoritative; pipeline layout, artifact ownership, exact
design-gate state rules, risk tiers, read scopes, ceilings, and frozen evidence/delta rules live in
[.agents/README.md](../.agents/README.md).

## When to use a team

- Use a team when work is genuinely parallel and independent: separate guides or package skills, research that can run
  beside design, and independent verification or review.
- Use a team for a cross-layer change where different agents own disjoint file sets.
- Use `/team-discuss <idea>` when a new feature or change needs design discussion with the architect before
  implementation; it stops at an approved design without tracked edits or build authors.
- Do not use a team for serial work, same-file edits, or small fixes. Use one session or a single subagent; only the
  Small/sequential tier skips `.agents-runs/` entirely. Qualifying Small/sequential work is ≤ ~2 files **and** no design
  decisions **and** no skill/validator/policy/gate impact; serial or single-writer work alone does not qualify. If
  `/team` receives qualifying small work, the lead skips the run and either directs you to a normal session or shows the
  intended tracked change and confirms it via `AskUserQuestion` before editing.
- Every fresh run-based tier (Light, Standard, Heavy) includes `skill-architect`, `design.md`, and the user design gate;
  see [Team presets](#team-presets).
- Teams run only in **interactive** Claude Code sessions. Headless `-p` and Agent SDK sessions do not spawn teammates.

## Activation

Claude Code v2.1.358 behavior (verified 2026-12-25):

- There is one implicit team per session, and the main session is the team lead. There is no `TeamCreate` tool and no
  project team manifest.
- Teammates are spawned by calling the `Agent` tool with a `subagent_type` and a unique `name`; the name becomes their
  `SendMessage` address.
- Live coordination uses the shared task tools (`TaskCreate`, `TaskGet`, `TaskList`, `TaskUpdate`) and `SendMessage`.
- Teammates do not run in worktrees and do not inherit the lead's conversation history or `skills`. A teammate's
  permission mode cannot be set at spawn: it inherits the lead's mode, including `bypassPermissions`. While viewing a
  running in-process teammate, you can cycle its mode with Shift+Tab.
- Only the lead spawns teammates; nested teams are not supported. Wait for teammates instead of doing their work,
  monitor progress, and shut them down when finished.
- Teams cost substantially more tokens (Anthropic estimates about 7x a standard session when teammates run in plan
  mode). Use risk tiers and spawn caps ([Team presets](#team-presets)): default 2–3 active teammates besides the lead
  (heavy exception ≤4), merge small same-layer tasks, and keep each writer's file set disjoint.

Project settings in `.claude/settings.json` enable teams and task tools for this repository:

```json
{
  "env": {
    "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1",
    "CLAUDE_CODE_ENABLE_TODO_TOOLS": "1"
  }
}
```

`npm run check:agents` enforces `env` as the only top-level key and exactly these two `env` keys with value `"1"`;
changing settings requires updating the validator, its tests, and this section together.

`.claude/agents`, `.claude/commands`, and `.claude/skills` are symlinks to `../.agents/agents`, `../.agents/commands`,
and `../.agents/skills`, so the canonical files under `.agents/` are what Claude Code loads. Restart a session after
changing settings or wiring; the skill watcher can also be refreshed with `/reload-skills`. `teammateMode` is
intentionally unset: the default is `in-process`; set `teammateMode` in settings or pass `--teammate-mode` to use
`auto`/`tmux`/`iterm2` split panes.

Kickoff options:

- Run `/team-discuss <idea>` for a design-only conversation with the architect; it initializes a design-only run, stops
  at an approved design, and never edits tracked files or spawns build authors.
- Run `/team <task>` for gated implementation; it always requires user clarification and explicit design approval before
  build. Name an approved `/team-discuss` run (for example `/team <task> .agents-runs/<run>/`) to reuse it in place.
- Start a lead session directly with `claude --agent team-lead`.
- Or write a prompt such as:

```text
Use the team-lead workflow in docs/agent-teams.md to <task>. Initialize a
.agents-runs/<YYYY-MM-DD-NNN-slug>/ run and spawn only the teammates you need.
```

The `/agents` wizard has been removed in current Claude Code. Agent definitions still load from `.claude/agents/`
(symlinked to `.agents/agents/`); list them with `ls .claude/agents/` or by asking Claude to list available subagents.
`/list-agents` shows running peer sessions and teammates, not the static role catalog. For a single role, ask Claude to
use that named agent or start a session with `claude --agent <name>`.

## Discussing a new feature before building

`/team-discuss <idea>` is the design-only entry point. It adopts `.agents/agents/team-lead.md` as facilitator, spawns
`skill-architect` (and `source-researcher` in parallel only when claims need evidence), and ends at an approved design
with no tracked edits and no build authors. Invoke `brainstorming` only for vague or multi-option ideas; a fully
specified idea skips it.

1. An empty idea asks the user for it and creates nothing. A small or fully specified idea skips the pipeline; the
   command says why and creates no run unless the user explicitly asks to discuss it anyway.
2. Otherwise the lead initializes `.agents-runs/<YYYY-MM-DD-NNN-slug>/` from `.agents/templates/run.md` with
   `Design approval: pending`, `Current stage: design`, `Status: in_progress`, and the `## User design gate` record,
   creating only design and optional evidence tasks.
3. `skill-architect` is the sole writer of `design.md`; the lead keeps or respawns it through the gate. It starts with
   `Status: draft` / `User approval: pending` and open questions (context, 2–4 options and trade-offs, one
   recommendation, blocking impact), then sets `Status: proposed` once blocking questions resolve.
4. The lead consolidates questions into one user round when practical and asks via `AskUserQuestion` (the lead is the
   only role that invokes it; teammates route questions to `main`). It records questions, answers, and timestamps in
   `run.md` `## User design gate` and relays answers to `skill-architect`.
5. The lead presents the proposal (problem/goal, recommended approach and rejected alternatives, ownership,
   risks/unresolved assumptions, verification plan) and asks whether to approve, request changes, or stop. Use the exact
   state values, writer ownership, mismatch reset, change/stop rules, and ambiguity handling in
   [.agents/README.md](../.agents/README.md#user-design-gate); `/team-discuss` never builds.
6. On approval, the lead records `Design approval: approved`, marks the design-only run `Status: completed`, records
   stage history, shuts down spawned teammates, reports the run and design paths, and stops. If the user asks to
   implement after approval, direct them to `/team <task> <run-path>`.

To implement an approved design, `/team <task>` with a named run path verifies both files, unresolved questions, and
matching scope before reopening the run at `build`; reuse rejection (stopped, missing, mismatched, or new scope; no
auto-discovery) and writer ownership live in [.agents/README.md](../.agents/README.md#user-design-gate).

The lead writes `run.md`; `skill-architect` writes `design.md` via the lead's relay. Writer ownership, state values,
mismatch reset, and ambiguity handling live in [.agents/README.md](../.agents/README.md#user-design-gate).

## Roster

All definitions live in `.agents/agents/` and use `model: inherit`. Author agents use `Bash` for `rg`/`find`,
formatting, and self-checks. Roles that use `Grep`/`Glob` omit `Bash` so those tools resolve on macOS; `verifier` keeps
`Bash` for its commands. `team-lead` additionally lists `ListAgents` and `TaskStop` for monitoring and shutdown.

`npm run check:agents` enforces the agent frontmatter, `skills:` entries, `Agent(...)` handles, and tool rules: every
specialist (every role except `team-lead`) lists `SendMessage` and the shared task tools (`TaskCreate`, `TaskGet`,
`TaskList`, `TaskUpdate`); `team-lead` is exempt from that coordination check. Report-only roles (`skill-architect`,
`source-researcher`, `verifier`, `reviewer`) do not list `Edit` or `NotebookEdit`, and no agent lists `Bash` together
with `Grep` or `Glob`. In-process teammates receive the coordination tools automatically, and explicit listing keeps
split-pane teammates consistent. Descriptions are trigger-oriented (they start with the `Use when` prefix) for automatic
delegation.

Manual conventions (not checked by the script): report-only roles use `Write` only for their assigned `.agents-runs/`
artifact and stay read-only on tracked files; role prompts enforce editing scope and read-only behavior; `verifier` uses
`Bash` only for checks; `team-lead` uses `ListAgents`/`TaskStop` for monitoring and shutdown; runtime tool use is
manual; and `skills:` assignments match the tables in this document and `.agents/skills/README.md`. Agents may list
assigned vendored skills in YAML-list `skills:` frontmatter; subagents and main-session agents preload them, while
teammates invoke them explicitly with the `Skill` tool (preloading does not carry to teammates). The local project
skills (`golang-skills-maintainer`, `git-workflow`) are not assigned through `skills:` frontmatter; role prompts point
directly to the owning reference. `team-lead` is the sole user communicator and the only role that lists
`AskUserQuestion`; teammates route user questions to `main` via `SendMessage`.

| Agent                                                         | Mission                                                                                    | Tools                                                                                                                                                                          | Writes or artifact                                               |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| [`team-lead`](../.agents/agents/team-lead.md)                 | Coordinates the run, gates stages, spawns and steers teammates                             | `Read, Write, Edit, Bash`, `Agent(...)`, task and message tools (`TaskCreate, TaskGet, TaskList, TaskUpdate, TaskStop, SendMessage`), `ListAgents`, `Skill`, `AskUserQuestion` | `run.md`, handoffs, `release.md`; minimal integration fixes only |
| [`skill-architect`](../.agents/agents/skill-architect.md)     | Design authority for boundaries, routing, budgets, ownership, acceptance criteria          | `Read, Grep, Glob, Write, Skill`                                                                                                                                               | `design.md`; read-only on tracked files                          |
| [`golang-author`](../.agents/agents/golang-author.md)         | Writes core Go 1.27 guides under `skills/golang/**`                                        | `Read, Write, Edit, Bash, Skill`                                                                                                                                               | Assigned `skills/golang/**`; handoff `## Result`                 |
| [`package-author`](../.agents/agents/package-author.md)       | Writes Echo v5.5, Cobra v1.10, go-jose v4.1.9+, or other `skills/golang-<package>/**` refs | `Read, Write, Edit, Bash, Skill`                                                                                                                                               | Assigned package-skill paths; handoff `## Result`                |
| [`source-researcher`](../.agents/agents/source-researcher.md) | Verifies version and API claims against official sources                                   | `Read, Grep, Glob, WebFetch, WebSearch, Write, Skill`                                                                                                                          | `evidence/<topic>.md`; read-only on tracked files                |
| [`repo-steward`](../.agents/agents/repo-steward.md)           | Maintains repo docs, `.agents/` scaffold, tools, CI, Repo Map                              | `Read, Write, Edit, Bash, Skill`                                                                                                                                               | Repo tooling/docs/scaffold only; never `skills/**`               |
| [`verifier`](../.agents/agents/verifier.md)                   | Runs contract and Go verification gates and records evidence                               | `Read, Bash, Write, Skill`                                                                                                                                                     | `verification/verify-NN.md`; no tracked edits                    |
| [`reviewer`](../.agents/agents/reviewer.md)                   | Independent static review for contract, correctness, security, evidence                    | `Read, Grep, Glob, Write, Skill`                                                                                                                                               | `reviews/review-NN.md`; no tracked edits                         |

Specialist rows list role-specific tools and abbreviate the shared coordination tools (`SendMessage`, `TaskCreate`,
`TaskGet`, `TaskList`, `TaskUpdate`) described above; the `team-lead` row lists those tools plus its additional
coordination tools (`TaskStop`, `ListAgents`), and `Agent(...)` lists spawnable handles.

`package-author` can be spawned twice under distinct names (for example `echo-author` and `cobra-author`) for disjoint
directories.

## Vendored skills

Four upstream skills from [obra/superpowers](https://github.com/obra/superpowers) are installed under `.agents/skills/`
at pinned commit `522986dabe61efd8bee711a6ffe30df679cf6195` (MIT, Copyright (c) 2025 Jesse Vincent; see
[.agents/skills/LICENSE](../.agents/skills/LICENSE)). Each `.agents/skills/<name>/` folder holds the upstream `SKILL.md`
plus the helper or script files shipped with that skill (for example, `brainstorming` includes helper docs and a
`scripts/` folder), all vendored unmodified and covered by the skill folder's `computedHash`. `skills-lock.json` is the
source of truth for their source, commit, path, and content hash; `npm run check:agents` validates the lock schema,
shared commit, hashes, and pinned-SHA agreement with `.agents/skills/README.md` and this document. The `.claude/skills`
symlink exposes them to Claude Code. See [.agents/skills/README.md](../.agents/skills/README.md) for provenance and
update flow; keep vendored files unmodified. The scheduled `.github/workflows/refresh-skills.yml` job refreshes the
pinned commit weekly through that update flow, publishing via pinned `peter-evans/create-pull-request` with
`github.token` (`github-actions[bot]`); full CI must be triggered manually on bot PRs.

| Skill                            | Assigned agents                                                                                                                | Use                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `brainstorming`                  | `team-lead`, `skill-architect`                                                                                                 | Clarify vague or multi-option intake and explore options before the design gate      |
| `writing-plans`                  | `team-lead`, `skill-architect`                                                                                                 | Structure design tasks and dependencies into `design.md` and the `run.md` task board |
| `verification-before-completion` | `team-lead`, `skill-architect`, `golang-author`, `package-author`, `source-researcher`, `repo-steward`, `verifier`, `reviewer` | Ground completion and evidence claims in observed commands and results               |
| `receiving-code-review`          | `golang-author`, `package-author`, `repo-steward`                                                                              | Process verifier/reviewer rework findings with rigor                                 |

Repository overrides apply whenever a vendored skill differs from this repo: `AGENTS.md`, `.agents/README.md`, and the
handoff win; write artifacts under `.agents-runs/<run>/` (never `docs/superpowers/`); treat `superpowers:<name>` as the
installed project skill `<name>` when present and ignore uninstalled execution skills; send human-partner questions from
teammates to `main` via `SendMessage`; do not create worktrees, commit, push, or open PRs from a skill.

## Local project skills

Two local project skills are authored in this repository, separate from the four vendored skills above.
`.agents/skills/golang-skills-maintainer/` holds `SKILL.md` plus `references/skill-authoring.md`,
`references/verification.md`, and `references/repo-operations.md`; `.agents/skills/git-workflow/` holds `SKILL.md` plus
branch/commit, pull-request/review, release, and safety/recovery references. Both are discovered through the
`.claude/skills` symlink but are not pinned, not in `skills-lock.json`, never updated by `npx skills`, and not assigned
through agent `skills:` frontmatter; role prompts point directly to the owning reference.
[.agents/skills/README.md](../.agents/skills/README.md) owns provenance and update separation, and `.agents/README.md`
owns pipeline conventions. `npm run check:agents` allows them through the explicit `PROJECT_SKILLS` allowlist, validates
their frontmatter and required references, enforces raw-character ceilings on `AGENTS.md` (9,000), project `SKILL.md`
(2,500), and each project reference (8,000), and Prettier-checks their Markdown via `format:agents`/`check:agents` while
vendored skill folders stay excluded by pattern in `.prettierignore`.

## Lean runs, read scopes, and budgets

Default to **2–3 active** teammates besides the lead (heavy exception ≤4) and stay within tier spawn caps. `active`
means concurrent teammates besides the lead; `spawns` counts every teammate spawned (lead excluded), including the
design architect, optional researcher, split area agents, and stopped attempts. Exact tier triggers and caps live in
[.agents/README.md](../.agents/README.md#risk-tiers-and-lean-runs).

- **Scoped reads.** Every handoff is the context pack: read the handoff and `run.md` first, then only the needed
  sections via heading/offset reads (≤8 `path` + section items). `AGENTS.md` wins on conflict; a missing referenced path
  or section means reading the owning file in full or stopping/reporting and recording it, never guessing. Verifier and
  reviewer read full owning-layer files per change class and record what they read. See
  [.agents/README.md](../.agents/README.md#read-scopes-and-context-packs).
- **Lean artifacts.** Handoffs ≤80 lines (≤120 for a new-behavior spec), design ≤300 (≤400 heavy), verification ≤~100
  with ≤~15 grouped first-round command rows, review ≤~80, evidence ≤~100, and release ≤~60; exact commands, observed
  results, and failure evidence win. See [.agents/README.md](../.agents/README.md#lean-artifacts).
- **Area splits.** Default one verifier and one reviewer write canonical `verification/verify-NN.md` and
  `reviews/review-NN.md`. Only an approved Heavy split may add `verification/verify-NN-<area>.md` /
  `reviews/review-NN-<area>.md` files; the primary verifier/reviewer synthesizes the canonical verdict, confirms each
  changed path is covered once, and links area reports.
- **Ceilings.** `tools/check_agent_assets` enforces raw file character ceilings via `agent-prompt-size`, `command-size`,
  `agents-md-size`, `project-skill-size`, and `project-reference-size` (15% margin rounded up to the nearest 500 for
  prompts/commands; fixed 9,000 `AGENTS.md`, 2,500 project `SKILL.md`, 8,000 project references) with N/N+1 boundary and
  static gate tests. Change constants and tests deliberately when a prompt or command changes. See
  [.agents/README.md](../.agents/README.md#prompt-and-command-ceilings).
- **Frozen evidence and delta.** The lead freezes `evidence/changes-files.txt` (base, exclusions,
  status/diff/untracked), scoped `changes.diff` (including untracked content and deletion/rename coverage), and
  `evidence/removed/<path>` when deletion coverage is omitted. At `PASS` the verifier records content hashes and the
  lead mirrors them to `evidence/content-hashes.txt`; delta re-verification is limited to non-normative prose/metadata
  (no mtime) and behavioral changes rerun full checks. See
  [.agents/README.md](../.agents/README.md#frozen-evidence-and-delta-re-verification).

## Team presets

The lead always coordinates. Choose the tier from the objective trigger; every fresh run-based tier (Light, Standard,
Heavy) includes `skill-architect`, `design.md`, and the user design gate — a compact design is shorter, not omitted.
"Design already fixed" applies only through verified named approved-run reuse. Spawn only the teammates a task needs,
within the caps, and give every writer a disjoint file set. Exact rules live in
[.agents/README.md](../.agents/README.md#risk-tiers-and-lean-runs).

| Tier             | Objective trigger                                                                                                                                            | Teammates (spawns; max active besides lead)                                                                                                                                                                                         | Gates                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Small/sequential | ≤ ~2 files **and** no design decisions **and** no skill/validator/policy/gate impact; serial execution or a single writer alone does **not** qualify         | Lead only; no run/artifacts; pre-edit `AskUserQuestion` confirmation                                                                                                                                                                | Existing lightweight confirmation only                                              |
| Light            | Docs/config/agent-asset wording or small repo-doc updates; typically ≤ ~10 files and 1 layer; no skill content, validator/policy logic, or gate-logic change | Fresh: `skill-architect` (compact design) → one `repo-steward` writer → verifier → reviewer = **≤4 spawns** (reuse ≤3); max active 2 (typically 1 during build)                                                                     | User design gate, independent verify, independent review, evidence, frozen manifest |
| Standard         | Skill guide/reference authoring in 1–2 dirs, or validator/tooling behavior; typically ≤ ~20 files and ≤2 layers                                              | **≤5 spawns total** including `skill-architect`, optional `source-researcher`, writer(s) (`golang-author`/`package-author` per skill dir and/or `repo-steward` per tooling/docs layer), verifier, reviewer (reuse ≤4); max active 3 | Same, full                                                                          |
| Heavy            | New package skill, > ~20 files, ≥3 layers/cross-layer release, security-sensitive, or approved split verifier/reviewer (>~25 files or disjoint risk areas)   | Full preset incl. `repo-steward`; **≤8 fresh** / **≤7 reuse**; declared split adds +1 per extra area agent, capped **≤10 fresh / ≤9 reuse**; max active 4                                                                           | Same, full; one canonical verdict via synthesis owner                               |

Notes:

- `repo-steward` owns tooling/docs/scaffold writes in Light/Standard/Heavy and never edits `skills/**`.
- Build task shapes: content authoring (architect, optional researcher, author(s), verifier, reviewer), audit and
  hardening (architect, reviewer(s), verifier, researcher), new package skill (Heavy), and tooling/docs (Light or
  Standard with `repo-steward`).
- Design-only `/team-discuss` runs (for example, a feature discussion) spawn only `skill-architect` and, when claims
  need evidence, `source-researcher` — never build authors, verifier, or reviewer — and create only design and optional
  evidence tasks; see [.agents/README.md](../.agents/README.md#user-design-gate).
- If the needed role set exceeds a cap, reduce writers, drop the researcher, or re-scope/upgrade with user approval.

## Pipeline and handoffs

The pipeline contract is [.agents/README.md](../.agents/README.md). Stages run `intake` → `design` → `build` → `verify`
→ `review` → `release`; rework loops back through `build` → `verify` → `review` with incrementing `-NN` round numbers.
The user design gate runs inside `design` and gates entry to `build`; `/team-discuss` runs `intake` → `design` and ends
at an approved design. Exact gate states, approval fields, and writer ownership live in
[.agents/README.md](../.agents/README.md#user-design-gate).

```mermaid
flowchart LR
  intake --> design
  design -->|changes requested| design
  design -->|stopped| stop([stop])
  design -->|"approved (team)"| build
  design -->|"approved (team-discuss)"| done([approved design])
  build --> verify --> review --> release
  verify -->|fail| build
  review -->|changes requested| build
```

Initialize a run directory:

```bash
RUN=".agents-runs/2026-12-25-001-example-slug"
mkdir -p "$RUN"/{handoffs,evidence,verification,reviews}
cp .agents/templates/run.md "$RUN/run.md"
```

Use `.agents/templates/handoff.md` for each delegation. The handoff is self-contained because teammates do not see the
lead's chat history: goal (1–3 lines), inputs to read first (≤8 `path` + section/anchor or `full` items), allowed
writes, out-of-scope paths, deliverable, 3–6 acceptance criteria, constraints/version floors, commands, and stop
conditions. Keep it within the lean soft target and link `design.md` sections instead of restating them; verify/review
handoffs name the frozen manifest and scoped diff paths. Writers fill `## Result` in their handoff. Report-only
specialists write their artifact under the run directory and return a summary; the lead links artifacts from `run.md`.

### Run sequence

1. **Read first.** Read your handoff and `run.md` first, then only the sections your task needs using the role/change
   read matrix in [.agents/README.md](../.agents/README.md#read-scopes-and-context-packs); do not load all canonical
   docs by default. `AGENTS.md` wins on conflict; a missing referenced path or section means reading the owning file in
   full or stopping/reporting and recording it, never guessing.
2. **Choose tier, entry, and reuse.** Select a risk tier ([Team presets](#team-presets)). Use `/team-discuss <idea>` for
   design-only or `/team <task>` for gated implementation. Before initializing a `/team` run, check whether `$ARGUMENTS`
   explicitly names a prior `/team-discuss` run or design; verify `run.md` `Design approval: approved`, `design.md`
   `Status: approved` / `User approval: approved`, no unresolved changes or later answers, and matching scope, then
   reopen that run in place at `build`. No auto-discovery: without a named path, initialize a fresh run with
   `Design approval: pending` and create only design and optional evidence tasks. Only qualifying Small/sequential tasks
   skip the run; the lead either directs the user to a normal session or shows the exact tracked change and confirms it
   via `AskUserQuestion` before editing.
3. **Design and user gate.** Spawn `skill-architect` with a lean handoff for `design.md`; spawn `source-researcher` in
   parallel only when claims need evidence (one bounded attempt per claim set; mark blocked claims `unverified`). Invoke
   `brainstorming` only for vague or multi-option requests. Consolidate open questions in the clarification format
   (context, 2–4 options and trade-offs, recommendation, blocking impact), ask via `AskUserQuestion`, record answers in
   `run.md` `## User design gate`, and relay them to `skill-architect` (the sole `design.md` writer; keep/respawn it
   through the gate). Present the concise proposal and ask the user to approve, request changes, or stop; exact states,
   mismatch reset, change/stop loops, and reuse rules live in
   [.agents/README.md](../.agents/README.md#user-design-gate). No build tasks, build authors, tracked edits, commits, or
   pushes occur before both files record approval. `/team-discuss` stops here at approved design.
4. **Build.** Only after explicit approval in both files, expand the ownership map, create build/verify/review tasks,
   and write one lean handoff per task (≤8 inputs, frozen paths where relevant) to `golang-author`, `package-author`, or
   `repo-steward` (tooling/docs). Keep 2–3 active teammates besides the lead by default (heavy ≤4), merge small
   same-layer tasks without sharing files, and stay within tier spawn caps. Wait for teammates instead of doing their
   work; monitor with `TaskList`/`SendMessage`, resolve blockers, stop stalled roles once, and keep one writer per path.
   If a material scope or acceptance-criteria change emerges, freeze edits and re-gate before resuming.
5. **Freeze and verify.** Stop edits; the lead freezes the manifest and scoped diff under `evidence/` (base, exclusions,
   untracked content, deletion/rename coverage) and checks it against the ownership map and working tree. Spawn
   `verifier` with changed paths and frozen artifact paths; it records full owning-layer reads, runs the change-class
   matrix, and writes `verification/verify-NN.md`. A split verifier is allowed only for an approved Heavy split with
   area reports synthesized by the primary verifier. Headless smoke is `manual/unverified (pending)`. Send failures back
   to the owning author and repeat.
6. **Review.** After verification passes, spawn `reviewer` independently with the scoped diff/manifest and
   `verify-NN.md`; it records actual inputs, files/lines read, removed-line audit, and writes `reviews/review-NN.md`
   without re-proving command evidence. A split reviewer is allowed only for an approved Heavy split with primary
   synthesis. Send blocking or important findings through the build → verify → review loop.
7. **Release.** Sync docs and the `AGENTS.md` Repo Map via `repo-steward` when needed, confirm the `AGENTS.md`
   Definition of Done and final verification, write `release.md` (final artifact bytes, total spawns, shutdown, smoke
   pass or explicit user waiver), shut down teammates, and report exact commands and observed results. Headless smoke
   pending blocks release without explicit user waiver. Run `git add`/`git commit` only when the user asks; push, merge,
   or open a PR only when explicitly asked.

## Verification gate

Run the change-class verification matrix, baseline commands, manual Go skill checks, Go fixture runs, and smoke/waiver
rules in
[`.agents/skills/golang-skills-maintainer/references/verification.md`](../.agents/skills/golang-skills-maintainer/references/verification.md),
and report exact commands with observed results. Pipeline evidence, frozen artifacts, and delta rules live in
[.agents/README.md](../.agents/README.md#verification-matrix) and
[.agents/README.md](../.agents/README.md#frozen-evidence-and-delta-re-verification); read scopes live in
[.agents/README.md](../.agents/README.md#read-scopes-and-context-packs).

Ignored local Go fixtures live at `.plans/fixtures/golang-v3/` (core), `.plans/fixtures/echo-v2/` (Echo),
`.plans/fixtures/cobra-v2/` (Cobra), and `.plans/fixtures/jose-v1/` (go-jose v4.1.9+); if a fixture or toolchain is
missing, report the check as not run rather than passed.

Manual agent-pipeline smoke tests run in an interactive Claude Code session per
[.agents/README.md](../.agents/README.md#headless-smoke-gate): `/team-discuss`, `/team`, the user design gate, reuse
invalidation, and Small/sequential confirmation. The release checks the `AGENTS.md` Repo Map and Definition of Done and
records interactive smoke pass or explicit user waiver before commit/PR/merge; headless smoke is
`manual/unverified (pending)` and blocks release without a waiver.

`npm run check:agents` runs Prettier on authored `.agents` Markdown including the local project skills (vendored skill
folders are excluded by pattern in `.prettierignore`), `docs/agent-teams.md`, and `tools/**/*.ts`, validates both
required commands (`team.md` and `team-discuss.md`), the scaffold, agent frontmatter/tools/handles/coordination,
prompt/command ceilings, `AGENTS.md`/project-skill/reference size guardrails, local project-skill
allowlist/frontmatter/references, templates, vendored lock/provenance, and boundary/static gate-preservation tests; it
also runs `tools/refresh-skills/tests/`, `tools/skill-upgrades/tests/`, TypeScript `typecheck`, and
`tools/skill-upgrades/cli.ts validate --lock golang-lock.json`. `npm run format:agents` formats the same authored agent
Markdown and `tools/**/*.ts` scope. Smoke-test the interactive `/team`, `/team-discuss`, and design-gate flows
separately.

## Best practices and guardrails

- **Only parallel work.** Use a team when tasks are independent; otherwise stay in one session or use one subagent.
- **Discuss before building.** Use `/team-discuss <idea>` for a new feature or design that needs architect input; it
  stops at an approved design. Use `/team <task> <run-path>` to implement that exact approved scope in the same run.
- **Explicit approval before build.** `/team` must not create build tasks, spawn build authors, or edit tracked files
  until the user explicitly approves a `Status: proposed` design recorded in both `run.md` and `design.md`. The initial
  request, task text, clarification answers, and file presence are not approval; `/team-discuss` never builds. A
  material scope or acceptance-criteria change after approval freezes edits and re-gates before build resumes.
- **One user channel.** Only `team-lead` talks to the user and invokes `AskUserQuestion`. Teammates route questions to
  `main`; the lead consolidates each round with context, 2–4 options and trade-offs, one recommendation, and blocking
  impact, records answers in `run.md`, and relays decisions to `skill-architect`, who is the sole writer of `design.md`;
  keep/respawn the architect through the gate.
- **No stale reuse.** `/team` continues an approved `/team-discuss` run in place only when the user names its path and
  both `run.md` and `design.md` agree on approval with unchanged scope; stopped, missing, mismatched, or new-scope runs
  never build and are never auto-discovered. Old runs without `User approval` are unapproved; mismatches reset to
  `pending`/`draft`.
- **Risk-tier teams.** Default to 2–3 active teammates besides the lead (heavy ≤4) and respect tier spawn caps; spawns
  include the design architect, optional researcher, split area agents, and stopped attempts. Merge small same-layer
  tasks, keep writers' file sets disjoint, and shut down finished teammates (`TaskStop` fallback; `release.md` records
  shutdown).
- **Scoped reads.** Teammates do not inherit lead context; every handoff is the context pack with ≤8 input items. Follow
  the read matrix in `.agents/README.md`; do not read full canonical docs by default. `AGENTS.md` wins on conflict; a
  missing referenced path or section means reading the owning file in full or stopping/reporting and recording it, never
  guessing.
- **Lean artifacts.** Default targets: handoff ≤80 lines (≤120 new-behavior spec), design ≤300 (≤400 heavy),
  verification ≤~100 (≤~15 grouped first-round rows), review ≤~80, evidence ≤~100, release ≤~60. Exact commands,
  observed results, and failure evidence win over targets. Prompts and commands are capped by `agent-prompt-size` and
  `command-size`; `AGENTS.md`, project `SKILL.md`, and project references use `agents-md-size`, `project-skill-size`,
  and `project-reference-size`; calibrate via constants and tests rather than bypassing.
- **Area splits.** Solo independent verifier and reviewer are the default. Split only under an approved Heavy tier with
  `verify-NN-<area>.md` / `review-NN-<area>.md` reports and one canonical synthesis verdict covering every changed path
  exactly once.
- **Disjoint ownership.** One writer per file set and an ownership map covering every changed path and area report.
  Teammate worktree isolation does not exist; split by paths and freeze edits before verify.
- **Frozen evidence and strict delta.** The lead freezes manifest (base, exclusions, status/diff/cached/untracked),
  scoped diff (including untracked content and deletion/rename coverage or `evidence/removed/<path>`), and verifier
  content hashes at `PASS`; delta re-verification is only for non-normative prose/metadata and never uses mtime, while
  behavioral changes rerun full class checks.
- **Durable state.** Mirror the shared `TaskList` in `run.md` and use handoff files so the run survives compaction,
  resume, and teammate restarts.
- **Coordinate through tasks and messages.** Teammates mark their shared task `in_progress`/`completed` with Task tools
  and message `main` on blockers; only the lead spawns teammates (no nested teams), and the lead waits for teammates
  instead of taking over their tasks.
- **Evidence first.** Sources/versions need URLs, tags, SHAs, or observed command output. Verifiers report what they
  observed; skipped checks need reasons; never claim unrun checks, and record headless smoke as
  `manual/unverified (pending)`, never as a pass.
- **Headless smoke gate.** For pipeline, gate, prompt, command, template, or `docs/agent-teams.md` changes, interactive
  smoke must pass or the user must explicitly accept unverified smoke recorded in `run.md`/`release.md` before
  commit/push/merge/PR; otherwise release is blocked.
- **Scoped Git.** Writers and `repo-steward` never commit, push, merge, rewrite history, or run destructive Git;
  `verifier` runs read-only checks. The lead runs `git add`/`git commit` only when the user explicitly asks and pushes,
  merges, or opens a PR only when explicitly asked.
- **Use assigned skills deliberately.** Load assigned vendored skills with `Skill` only when their trigger applies:
  `brainstorming` only for vague/multi-option design work, `writing-plans` only for non-trivial multi-task breakdowns,
  `verification-before-completion` before completion claims, and `receiving-code-review` on rework. Follow
  `.agents/skills/README.md` overrides over upstream paths or process; never run mutating `npx skills` commands. The
  local project skills (`golang-skills-maintainer`, `git-workflow`) are not assigned in agent `skills:` frontmatter;
  read their routed references directly for maintainer procedure and repository Git workflow.
- **Least privilege.** Read-only roles stay read-only on tracked files; only report artifacts use `Write`. Do not run
  teammates in `bypassPermissions`; permission prompts appear in the lead session.
- **No secrets.** Use `<redacted>` for secrets or personal data; never place private URLs in tracked files or pipeline
  artifacts.
- **Repo hygiene.** Never commit `.agents-runs/`, `.plans/`, `.superpowers/`, or `.playwright-mcp/`. Follow the
  `git-workflow` project skill for branches, conventional commits with bodies, pull requests, merging, and recovery.
- **Single source of truth.** Full gate transition tables, state values, ownership, read matrix, risk tiers, ceilings,
  and frozen evidence/delta live only in `.agents/README.md`; product skill authoring, verification matrix/commands, and
  repository operations live in `.agents/skills/golang-skills-maintainer/references/`; core/package boundaries live in
  `docs/skill-architecture.md`. Reports link `verify-NN.md` instead of re-proving it, and prompts/commands/templates
  link to owner files (`AGENTS.md`, `docs/skill-architecture.md`, `.agents/README.md`, the project skill references)
  instead of copying contracts.

## Troubleshooting

| Problem                                                       | Check or fix                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prompt, command, or project file exceeds size ceiling         | Run `npm run check:agents`; `agent-prompt-size`, `command-size`, `agents-md-size`, `project-skill-size`, and `project-reference-size` report actual chars and ceiling. Recalibrate prompts/commands with the documented 15% formula or fix project files against the fixed ceilings, update constants/tests deliberately, and do not bypass them                                                                                                                                                                                   |
| Smoke checks pending or blocked                               | Headless sessions record `manual/unverified (pending)`, never a pass; for pipeline/gate changes, pass interactive smoke or record explicit user acceptance in `run.md`/`release.md` before commit/PR/merge, otherwise release stays blocked                                                                                                                                                                                                                                                                                        |
| Frozen manifest, diff, or deletion coverage incomplete        | Record base/exclusions and build `evidence/changes-files.txt` from status, diff, cached diff, and untracked list; freeze untracked content via `git diff --no-index /dev/null <path>`; include deletion/rename hunks or coverage evidence plus `evidence/removed/<path>`; record PASS content hashes and never use mtime                                                                                                                                                                                                           |
| Artifacts or handoffs exceed lean targets                     | Use the read matrix and ≤8 handoff inputs; trim handoffs/artifacts toward soft targets (handoff ≤80, design ≤300, verification ≤~100, review ≤~80, evidence ≤~100, release ≤~60) while keeping exact commands, observed results, and failure evidence                                                                                                                                                                                                                                                                              |
| Split verifier or reviewer outside approved Heavy             | Keep solo independent sequential verifier/reviewer by default; split only for an approved Heavy run with `verify-NN-<area>.md`/`review-NN-<area>.md` and one canonical synthesis verdict covering every changed path once                                                                                                                                                                                                                                                                                                          |
| Writers commit, push, or run destructive Git                  | Writers and `repo-steward` never commit, push, merge, rewrite history, or run destructive Git; `verifier` is read-only. Only `team-lead` stages/commits when the user explicitly asks, and pushes, merges, or opens a PR only when explicitly asked                                                                                                                                                                                                                                                                                |
| Teammates are not spawning                                    | Confirm an interactive session, not `-p`/SDK; ensure the `Agent` call has a `subagent_type` and `name` and does not pass `isolation`                                                                                                                                                                                                                                                                                                                                                                                               |
| Task tools are missing                                        | Confirm `.claude/settings.json` sets `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`; restart the session                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `/team`, `/team-discuss`, or project agents are missing       | Run `npm run check:agents` to confirm `.claude/agents`, `.claude/commands`, and `.claude/skills` symlinks resolve and both required commands (`team.md`, `team-discuss.md`) adopt `.agents/agents/team-lead.md` with `disable-model-invocation: true`; list roles with `ls .claude/agents/` or ask Claude to list subagents (the `/agents` wizard was removed); restart the session after wiring changes                                                                                                                           |
| Build or tracked edits start before user approval             | Stop build authors and edits; check `run.md` `Design approval` and `design.md` `Status`/`User approval`. Only `approved` in both files unlocks build; reset mismatch or missing fields to `pending`/`draft` and run the gate. After approval, a material scope or acceptance-criteria change freezes edits and re-gates (proposed/pending) before build resumes                                                                                                                                                                    |
| Approval fields missing or disagree                           | Treat as unapproved: reset `run.md` to `pending` and `design.md` to `draft`/`pending`, re-ask the user, and never infer approval from the `/team` request, task text, clarification answers, file presence, or old runs without `User approval`. Reject stopped, missing, mismatched, or new-scope reuse (no auto-discovery), asking before reopening a stopped run                                                                                                                                                                |
| `/team-discuss` tries to build or edit files                  | `/team-discuss` is design-only: no build tasks, build authors, tracked edits, commits, pushes, or PRs. Shut down spawned teammates and direct the user to `/team <task> <run-path>` to implement the approved design                                                                                                                                                                                                                                                                                                               |
| Reused `/team-discuss` run does not build                     | Reuse requires an explicit named run path, `run.md` `Design approval: approved`, `design.md` `Status: approved` / `User approval: approved`, no unresolved changes or later answers, and matching scope. Reuse invalidation rejects stopped runs, missing fields, mismatched approval fields, and new scope; re-enter the gate or create a fresh run and never auto-discover runs                                                                                                                                                  |
| Teammate asks the user directly or gate questions are unclear | Only `team-lead` lists `AskUserQuestion` and talks to the user. Teammates route questions to `main`; the lead consolidates context, 2–4 options and trade-offs, a recommendation, and blocking impact, records them in `run.md` `## User design gate`, and relays answers to `skill-architect` (the sole `design.md` writer; keep/respawn it through the gate)                                                                                                                                                                     |
| Task status lags behind                                       | The lead checks `TaskList` and updates `run.md`; teammates update tasks when they finish                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Agent asset validation fails                                  | Run `npm run check:agents`; it validates symlinks, exact settings keys/values, both required command definitions, agent frontmatter/tools/handles/coordination, prompt/command ceilings, `AGENTS.md` and project-skill/reference size guardrails, local project-skill allowlist/frontmatter/references, boundary and static gate-preservation tests, templates, vendored skill/lock provenance and hashes, Prettier coverage for authored `.agents` Markdown, and required `.gitignore` scratch ignores without unignore negations |
| Local project skill validation fails                          | Run `npm run check:agents`; `skill-frontmatter`, `skill-reference`, `project-skill-size`, `project-reference-size`, and `agents-md-size` report the issue. `golang-skills-maintainer` and `git-workflow` are authored here, not vendored or in `skills-lock.json`; restore required references and keep `AGENTS.md` ≤9,000, `SKILL.md` ≤2,500, and each reference ≤8,000                                                                                                                                                           |
| Vendored skill missing or unassigned                          | Run `npm run check:agents`; restore from the lock with `npx skills install --frozen-lockfile -a claude-code` (see [.agents/skills/README.md](../.agents/skills/README.md) for the update flow), confirm `.claude/skills` still resolves to `../.agents/skills` after restore, and check agent `skills:` lists                                                                                                                                                                                                                      |
| Teammate stopped after resume                                 | In-process teammates can stop on resume; respawn it with its handoff context                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Split panes unavailable                                       | Use the default `in-process` mode, or install tmux/iTerm2 (`it2`) for `auto`/`tmux`/`iterm2`                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Custom gateway model caveat                                   | All roles use `model: inherit`, so teammates inherit the lead's model and ignore `CLAUDE_CODE_SUBAGENT_MODEL`; name a model in the spawn prompt or set `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (v2.1.257+) to override                                                                                                                                                                                                                                                                                                                |

## Scope

`.agents/` is laid out as a tool-neutral home for agent assets, but only Claude Code is wired now (`.claude/agents`,
`.claude/commands`, and `.claude/skills` symlinks). Other tools such as OpenCode are future work; their frontmatter and
directory compatibility must be handled before adding symlinks.

## Sources

- [Claude Code — Agent teams](https://code.claude.com/docs/en/agent-teams.md)
- [Claude Code — Subagents](https://code.claude.com/docs/en/sub-agents.md)
- [Claude Code — Skills](https://code.claude.com/docs/en/skills.md)
- [Claude Code — Tools reference](https://code.claude.com/docs/en/tools-reference.md)
- [Claude Code — Settings reference](https://code.claude.com/docs/en/settings-reference.md)
- [Claude Code — Costs](https://code.claude.com/docs/en/costs.md)
- [obra/superpowers](https://github.com/obra/superpowers)
