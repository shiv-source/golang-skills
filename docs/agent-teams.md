# Agent teams

Claude Code agent teams for maintaining `golang-skills`. This playbook covers activation, the agent roster, the
design-only `/team-discuss` flow, team presets, the `.agents/` handoff pipeline, verification, and guardrails.
Repository rules in [AGENTS.md](../AGENTS.md) remain authoritative; pipeline layout, artifact ownership, and exact
design-gate state rules live in [.agents/README.md](../.agents/README.md).

## When to use a team

- Use a team when work is genuinely parallel and independent: separate guides or package skills, research that can run
  beside design, and independent verification or review.
- Use a team for a cross-layer change where different agents own disjoint file sets.
- Use `/team-discuss <idea>` when a new feature or change needs design discussion with the architect before
  implementation; it stops at an approved design without tracked edits or build authors.
- Do not use a team for sequential work, same-file edits, or small fixes. Use one session or a single subagent; those
  tasks skip `.agents/runs/` entirely. If `/team` receives a small or sequential task, the lead skips the run and either
  directs you to a normal session or shows the intended tracked change and confirms it via `AskUserQuestion` before
  editing.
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
  mode). Start with 3–5 active teammates.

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
  build. Name an approved `/team-discuss` run (for example `/team <task> .agents/runs/<run>/`) to reuse it in place.
- Start a lead session directly with `claude --agent team-lead`.
- Or write a prompt such as:

```text
Use the team-lead workflow in docs/agent-teams.md to <task>. Initialize a
.agents/runs/<YYYY-MM-DD-NNN-slug>/ run and spawn only the teammates you need.
```

The `/agents` wizard has been removed in current Claude Code. Agent definitions still load from `.claude/agents/`
(symlinked to `.agents/agents/`); list them with `ls .claude/agents/` or by asking Claude to list available subagents.
`/list-agents` shows running peer sessions and teammates, not the static role catalog. For a single role, ask Claude to
use that named agent or start a session with `claude --agent <name>`.

## Discussing a new feature before building

`/team-discuss <idea>` is the design-only entry point. It adopts `.agents/agents/team-lead.md` as facilitator, uses
`brainstorming` with `skill-architect` (and `source-researcher` in parallel only when claims need evidence), and ends at
an approved design with no tracked edits and no build authors.

1. An empty idea asks the user for it and creates nothing. A small or fully specified idea skips the pipeline; the
   command says why and creates no run unless the user explicitly asks to discuss it anyway.
2. Otherwise the lead initializes `.agents/runs/<YYYY-MM-DD-NNN-slug>/` with `Design approval: pending`,
   `Current stage: design`, `Status: in_progress`, and the `## User design gate` record. Only design and optional
   evidence tasks are created.
3. `skill-architect` writes `design.md` with `Status: draft` and `User approval: pending`, including open questions with
   options, recommendations, and blocking impact. When no blocking questions remain, it may set `Status: proposed` and
   `User approval: pending` immediately.
4. The lead consolidates open questions into one user round when practical, asks via `AskUserQuestion`, records the
   questions, answers, and timestamp in `run.md` `## User design gate`, and relays the answers to `skill-architect`. The
   architect updates `design.md` and re-proposes it.
5. The lead presents the proposal (problem/goal, recommended approach and rejected alternatives, file ownership,
   risks/unresolved assumptions, verification plan) and asks whether to approve, request changes, or stop.
   - **Approve:** `design.md` becomes `Status: approved` / `User approval: approved`; the lead records
     `Design approval: approved`, marks the design-only run `Status: completed`, records stage history, shuts down
     spawned teammates, and stops.
   - **Request changes:** the lead records `Design approval: changes_requested`; the architect sets `Status: draft` /
     `User approval: changes_requested`, revises, runs any needed clarification round, and re-proposes; the lead resets
     `Design approval: pending` and asks again.
   - **Stop:** the lead records `Design approval: stopped` and marks the run `Status: stopped`; the architect sets
     `Status: rejected` / `User approval: stopped`; the run ends without build.
6. `/team-discuss` never creates build tasks, spawns build authors, edits tracked files, commits, pushes, or opens a
   pull request. If the user asks to implement after approval, direct them to `/team <task> <run-path>`.

To implement an approved design, run `/team <task>` with the run path. `/team` verifies `run.md`
`Design approval: approved`, `design.md` `Status: approved` / `User approval: approved`, no pending changes or
unresolved questions, and matching task scope and acceptance criteria, then reopens the same run at `build` instead of
creating a second run. It requires an explicit named path (no auto-discovery); new scope, mismatch, missing fields, or
an unapproved or stopped run re-enters the gate or creates a fresh run (ask before reopening a stopped run). Approval is
never inferred from the initial `/team` request, task text, clarification answers, file presence, or old runs missing
`User approval`. See [.agents/README.md](../.agents/README.md#user-design-gate) for the exact state table and writer
ownership.

The lead is the sole user communicator and the only role that invokes `AskUserQuestion`. Teammates never ask the user
directly; they send questions to `main`, and the lead consolidates them with context, 2–4 options and trade-offs, one
recommendation, and blocking impact. The lead writes `run.md`; `skill-architect` writes `design.md` via the lead's
relay. If the files disagree or an answer is ambiguous (for example approval plus an unresolved change), treat the
design as unapproved and reset to `pending`/`draft` before asking again.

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

Manual conventions (not checked by the script): report-only roles use `Write` only for their assigned `.agents/runs/`
artifact and stay read-only on tracked files; role prompts enforce editing scope and read-only behavior; `verifier` uses
`Bash` only for checks; `team-lead` uses `ListAgents`/`TaskStop` for monitoring and shutdown; runtime tool use is
manual; and `skills:` assignments match the tables in this document and `.agents/skills/README.md`. Agents may list
assigned vendored skills in YAML-list `skills:` frontmatter; subagents and main-session agents preload them, while
teammates invoke them explicitly with the `Skill` tool (preloading does not carry to teammates). `team-lead` is the sole
user communicator and the only role that lists `AskUserQuestion`; teammates route user questions to `main` via
`SendMessage`.

| Agent                                                         | Mission                                                                           | Tools                                                                                                                                                                          | Writes or artifact                                               |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| [`team-lead`](../.agents/agents/team-lead.md)                 | Coordinates the run, gates stages, spawns and steers teammates                    | `Read, Write, Edit, Bash`, `Agent(...)`, task and message tools (`TaskCreate, TaskGet, TaskList, TaskUpdate, TaskStop, SendMessage`), `ListAgents`, `Skill`, `AskUserQuestion` | `run.md`, handoffs, `release.md`; minimal integration fixes only |
| [`skill-architect`](../.agents/agents/skill-architect.md)     | Design authority for boundaries, routing, budgets, ownership, acceptance criteria | `Read, Grep, Glob, Write, Skill`                                                                                                                                               | `design.md`; read-only on tracked files                          |
| [`golang-author`](../.agents/agents/golang-author.md)         | Writes core Go 1.27 guides under `skills/golang/**`                               | `Read, Write, Edit, Bash, Skill`                                                                                                                                               | Assigned `skills/golang/**`; handoff `## Result`                 |
| [`package-author`](../.agents/agents/package-author.md)       | Writes Echo v5.5, Cobra v1.10, or future `skills/golang-<package>/**` refs        | `Read, Write, Edit, Bash, Skill`                                                                                                                                               | Assigned package-skill paths; handoff `## Result`                |
| [`source-researcher`](../.agents/agents/source-researcher.md) | Verifies version and API claims against official sources                          | `Read, Grep, Glob, WebFetch, WebSearch, Write, Skill`                                                                                                                          | `evidence/<topic>.md`; read-only on tracked files                |
| [`repo-steward`](../.agents/agents/repo-steward.md)           | Maintains repo docs, `.agents/` scaffold, tools, CI, Repo Map                     | `Read, Write, Edit, Bash, Skill`                                                                                                                                               | Repo tooling/docs/scaffold only; never `skills/**`               |
| [`verifier`](../.agents/agents/verifier.md)                   | Runs contract and Go verification gates and records evidence                      | `Read, Bash, Write, Skill`                                                                                                                                                     | `verification/verify-NN.md`; no tracked edits                    |
| [`reviewer`](../.agents/agents/reviewer.md)                   | Independent static review for contract, correctness, security, evidence           | `Read, Grep, Glob, Write, Skill`                                                                                                                                               | `reviews/review-NN.md`; no tracked edits                         |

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
update flow; keep vendored files unmodified.

| Skill                            | Assigned agents                                                                                                                | Use                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `brainstorming`                  | `team-lead`, `skill-architect`                                                                                                 | Clarify vague intake and explore design options before the design gate               |
| `writing-plans`                  | `team-lead`, `skill-architect`                                                                                                 | Structure design tasks and dependencies into `design.md` and the `run.md` task board |
| `verification-before-completion` | `team-lead`, `skill-architect`, `golang-author`, `package-author`, `source-researcher`, `repo-steward`, `verifier`, `reviewer` | Ground completion and evidence claims in observed commands and results               |
| `receiving-code-review`          | `golang-author`, `package-author`, `repo-steward`                                                                              | Process verifier/reviewer rework findings with rigor                                 |

Repository overrides apply whenever a vendored skill differs from this repo: `AGENTS.md`, `.agents/README.md`, and the
handoff win; write artifacts under `.agents/runs/<run>/` (never `docs/superpowers/`); treat `superpowers:<name>` as the
installed project skill `<name>` when present and ignore uninstalled execution skills; send human-partner questions from
teammates to `main` via `SendMessage`; do not create worktrees, commit, push, or open PRs from a skill.

## Team presets

The lead always coordinates. Spawn only the teammates a task needs, keeping 3–5 active at once and giving every writer a
disjoint file set. Roles in each row are listed in stage order, not all active at the same time.

| Task type           | Active teammates                                                             | Notes                                                           |
| ------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Feature discussion  | architect, researcher (if claims need evidence)                              | Design-only `/team-discuss`; lead facilitates; no build authors |
| Content authoring   | architect, researcher (if version/API claims), author(s), verifier, reviewer | Split authors by skill directory, not by file                   |
| Audit and hardening | architect, reviewer(s), verifier, researcher                                 | Reviewers may split by skill or by dimension                    |
| New package skill   | architect, researcher, package-author, verifier, reviewer, repo-steward      | Create a new `skills/golang-<package>/` directory               |
| Tooling and docs    | architect, repo-steward, verifier, reviewer                                  | No skill-content edits                                          |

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
RUN=".agents/runs/2026-12-25-001-example-slug"
mkdir -p "$RUN"/{handoffs,evidence,verification,reviews}
cp .agents/templates/run.md "$RUN/run.md"
```

Use `.agents/templates/handoff.md` for each delegation. The handoff is self-contained because teammates do not see the
lead's chat history: goal, required reading, allowed writes, out-of-scope paths, deliverable, acceptance criteria,
constraints/version floors, commands, and stop conditions. Writers fill `## Result` in their handoff. Report-only
specialists write their artifact under the run directory and return a summary; the lead links artifacts from `run.md`.

### Run sequence

1. **Read first.** Read `AGENTS.md`, `docs/skill-architecture.md`, this playbook, and `.agents/README.md`.
2. **Choose entry and check reuse.** Use `/team-discuss <idea>` for design-only or `/team <task>` for gated
   implementation. Before initializing a `/team` run, check whether `$ARGUMENTS` explicitly names a prior
   `/team-discuss` run or design; verify `run.md` `Design approval: approved`, `design.md` `Status: approved` /
   `User approval: approved`, no unresolved changes, and matching scope, then reopen that run in place at `build`. No
   auto-discovery: without a named path, initialize a fresh run with `Design approval: pending` and create only design
   and optional evidence tasks. Small or sequential tasks skip the run; the lead either directs the user to a normal
   session or shows the exact tracked change and confirms it via `AskUserQuestion` before editing.
3. **Design and user gate.** Spawn `skill-architect` with a handoff for `design.md`; spawn `source-researcher` in
   parallel only when claims need evidence. Consolidate the architect's open questions into a user round (context, 2–4
   options and trade-offs, recommendation, blocking impact), ask via `AskUserQuestion`, record the answers in `run.md`
   `## User design gate`, and relay them to `skill-architect` until `design.md` is `Status: proposed` /
   `User approval: pending`. Present the concise proposal and ask the user to approve, request changes, or stop. Record
   `Design approval` and relay the decision. No build tasks, build authors, tracked edits, commits, or pushes occur
   before both `run.md` `Design approval: approved` and `design.md` `Status: approved` / `User approval: approved`
   appear. `/team-discuss` stops here at approved design; changes loop design and re-confirm; stop ends the run; a
   mismatch resets to `pending`/`draft`.
4. **Build.** Only after explicit approval, expand the ownership map, create build tasks, and write one handoff per task
   to authors or `repo-steward`. Include the task ID, point to the handoff, and tell teammates to claim/complete their
   shared task and message `main` on blockers. Wait for teammates instead of doing their work; monitor with
   `TaskList`/`SendMessage`, resolve blockers, and keep one writer per path. If a material scope or acceptance-criteria
   change emerges, freeze edits and re-gate before resuming.
5. **Freeze and verify.** Stop edits, inspect `git status --short`, spawn `verifier`, and read
   `verification/verify-NN.md`. Send failures back to the owning author and repeat.
6. **Review.** After verification passes, spawn `reviewer` independently and read `reviews/review-NN.md`. Send blocking
   or important findings through the build → verify → review loop.
7. **Release.** Sync docs and the `AGENTS.md` Repo Map via `repo-steward`, confirm final verification, write
   `release.md`, shut down teammates, and report exact commands and observed results. Commit only when the user asks;
   never push, merge, or open a pull request without an explicit request.

## Verification gate

Run the repository checks in `AGENTS.md` / `CONTRIBUTING.md` and report exact commands with observed results:

- `npm run check:md` — Prettier, markdownlint, Python policy checks, and the 14 policy unit tests.
- `git diff --check main` plus trailing-whitespace checks on untracked files from
  `git ls-files --others --exclude-standard` (`main...HEAD` covers only committed history).
- Manual contract checks: `SKILL.md` routes all 36 `golang` entries; the 20 hubs route every sibling exactly once (78
  leaves); `modern-go.md` routes 5 siblings; `popular-libraries.md` routes 6; heading order, budgets, 1–2
  `## Related references`, relative links/anchors, `Bad to good` policy, version floors, and forbidden patterns
  (pre-1.27, Echo v4, SSE/WebSocket in `golang-echo`, golangci-lint v2 config).
- Manual agent-pipeline smoke tests in an interactive Claude Code session (headless sessions cannot spawn teammates):
  `/team-discuss <idea>` stops at an approved design with no tracked edits or build authors and covers the
  changes-requested and stop paths; `/team` fresh blocks build until explicit approval, reuses a named approved run,
  re-enters the gate on scope change or mismatched fields, and confirms small/sequential edits before touching tracked
  files.
- Go examples compile under Go 1.27.x when changed. Fixtures live in ignored local scratch `.plans/fixtures/`; if a
  fixture or toolchain is missing, report the check as not run rather than passed.

```bash
# Core fixture
cd .plans/fixtures/golang-v3
test -z "$(gofmt -l .)"
go vet ./...
go test -count=1 -race ./...
go mod tidy -diff
golangci-lint run ./...

# Echo and Cobra fixtures
(cd ../echo-v2 && go test -mod=readonly ./...)
(cd ../cobra-v2 && go test -mod=readonly ./...)
```

When changing `.agents/`, `.claude/`, or `docs/agent-teams.md`, also run:

```bash
npm run check:agents
jq empty .claude/settings.json
jq empty skills-lock.json
npx skills list
npx skills check
git diff --check main
```

`npm run check:agents` validates both required commands (`team.md` and `team-discuss.md`) plus the scaffold; smoke-test
the interactive `/team`, `/team-discuss`, and design-gate flows separately.

## Best practices and guardrails

- **Only parallel work.** Use a team when tasks are independent; otherwise stay in one session or use one subagent.
- **Discuss before building.** Use `/team-discuss <idea>` for a new feature or design that needs architect input; it
  stops at an approved design. Use `/team <task> <run-path>` to implement that exact approved scope in the same run.
- **Explicit approval before build.** `/team` must not create build tasks, spawn build authors, or edit tracked files
  until the user explicitly approves a `Status: proposed` design recorded in both `run.md` and `design.md`. The initial
  request, task text, clarification answers, and file presence are not approval; `/team-discuss` never builds.
- **One user channel.** Only `team-lead` talks to the user and invokes `AskUserQuestion`. Teammates route questions to
  `main`; the lead consolidates options, a recommendation, and blocking impact, records answers in `run.md`, and relays
  decisions to `skill-architect`, who is the only writer of `design.md`.
- **No stale reuse.** `/team` continues an approved `/team-discuss` run in place only when the user names its path and
  both `run.md` and `design.md` agree on approval with unchanged scope; old runs without `User approval` are unapproved.
- **Small teams.** Keep 3–5 active teammates; more agents means more token cost and coordination overhead. Shut down
  finished teammates.
- **Disjoint ownership.** One writer per file set. Teammate worktree isolation does not exist; split by paths and freeze
  edits before verify.
- **Self-contained briefs.** Teammates do not inherit lead context. Put the task, scope, acceptance criteria, and
  artifact paths in the handoff.
- **Durable state.** Mirror the shared `TaskList` in `run.md` and use handoff files so the run survives compaction,
  resume, and teammate restarts.
- **Coordinate through tasks and messages.** Teammates mark their shared task `in_progress`/`completed` with Task tools
  and message `main` on blockers; only the lead spawns teammates (no nested teams), and the lead waits for teammates
  instead of taking over their tasks.
- **Evidence first.** Sources/versions need URLs, tags, SHAs, or observed command output. Verifiers report what they
  observed; never claim unrun checks.
- **Use assigned skills deliberately.** Load assigned vendored skills with `Skill` when their trigger applies, and
  follow `.agents/skills/README.md` overrides over upstream paths or process. Teammates route human questions to the
  lead.
- **Least privilege.** Read-only roles stay read-only on tracked files; only report artifacts use `Write`. Do not run
  teammates in `bypassPermissions`; permission prompts appear in the lead session.
- **No secrets.** Use `<redacted>` for secrets or personal data; never place private URLs in tracked files or pipeline
  artifacts.
- **Repo hygiene.** Never commit `.agents/runs/`, `.plans/`, `.superpowers/`, or `.playwright-mcp/`. Follow `AGENTS.md`
  Git rules: branch from `main`, conventional commits, no push/merge/PR without an explicit request, never rewrite
  published history.
- **Single source of truth.** Agent prompts, commands, and templates link to `AGENTS.md` and
  `docs/skill-architecture.md`; do not copy the contract into them.

## Troubleshooting

| Problem                                                       | Check or fix                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Teammates are not spawning                                    | Confirm an interactive session, not `-p`/SDK; ensure the `Agent` call has a `subagent_type` and `name` and does not pass `isolation`                                                                                                                                                                                                                                                                     |
| Task tools are missing                                        | Confirm `.claude/settings.json` sets `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`; restart the session                                                                                                                                                                                                                                                                                                              |
| `/team`, `/team-discuss`, or project agents are missing       | Run `npm run check:agents` to confirm `.claude/agents`, `.claude/commands`, and `.claude/skills` symlinks resolve and both required commands (`team.md`, `team-discuss.md`) adopt `.agents/agents/team-lead.md` with `disable-model-invocation: true`; list roles with `ls .claude/agents/` or ask Claude to list subagents (the `/agents` wizard was removed); restart the session after wiring changes |
| Build or tracked edits start before user approval             | Stop build authors and edits; check `run.md` `Design approval` and `design.md` `Status`/`User approval`. Only `approved` in both files unlocks build; reset mismatch or missing fields to `pending`/`draft` and run the gate                                                                                                                                                                             |
| Approval fields missing or disagree                           | Treat as unapproved: reset `run.md` to `pending` and `design.md` to `draft`/`pending`, re-ask the user, and never infer approval from the `/team` request, task text, clarification answers, file presence, or old runs without `User approval`                                                                                                                                                          |
| `/team-discuss` tries to build or edit files                  | `/team-discuss` is design-only: no build tasks, build authors, tracked edits, commits, pushes, or PRs. Shut down spawned teammates and direct the user to `/team <task> <run-path>` to implement the approved design                                                                                                                                                                                     |
| Reused `/team-discuss` run does not build                     | Reuse requires an explicit named run path, `run.md` `Design approval: approved`, `design.md` `Status: approved` / `User approval: approved`, no unresolved changes, and matching scope. Missing fields, stop state, mismatch, or new scope re-enters the gate or creates a fresh run; never auto-discover runs                                                                                           |
| Teammate asks the user directly or gate questions are unclear | Only `team-lead` lists `AskUserQuestion` and talks to the user. Teammates route questions to `main`; the lead consolidates context, 2–4 options and trade-offs, a recommendation, and blocking impact, records them in `run.md` `## User design gate`, and relays answers to `skill-architect`                                                                                                           |
| Task status lags behind                                       | The lead checks `TaskList` and updates `run.md`; teammates update tasks when they finish                                                                                                                                                                                                                                                                                                                 |
| Agent asset validation fails                                  | Run `npm run check:agents`; it validates symlinks, exact settings keys/values, both required command definitions, agent frontmatter/tools/handles/coordination, templates, vendored skill/lock provenance and hashes, and required `.gitignore` scratch ignores without unignore negations                                                                                                               |
| Vendored skill missing or unassigned                          | Run `npm run check:agents`; restore from the lock with `npx skills install --frozen-lockfile -a claude-code` (see [.agents/skills/README.md](../.agents/skills/README.md) for the update flow), confirm `.claude/skills` still resolves to `../.agents/skills` after restore, and check agent `skills:` lists                                                                                            |
| Teammate stopped after resume                                 | In-process teammates can stop on resume; respawn it with its handoff context                                                                                                                                                                                                                                                                                                                             |
| Split panes unavailable                                       | Use the default `in-process` mode, or install tmux/iTerm2 (`it2`) for `auto`/`tmux`/`iterm2`                                                                                                                                                                                                                                                                                                             |
| Custom gateway model caveat                                   | All roles use `model: inherit`, so teammates inherit the lead's model and ignore `CLAUDE_CODE_SUBAGENT_MODEL`; name a model in the spawn prompt or set `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (v2.1.257+) to override                                                                                                                                                                                      |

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
