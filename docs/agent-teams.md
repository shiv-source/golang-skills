# Agent teams

Claude Code agent teams for maintaining `golang-skills`. This page explains when to use a team, the roles, the run
pipeline, and where the detailed rules live. [AGENTS.md](../AGENTS.md) remains authoritative for repository rules, and
[.agents/README.md](../.agents/README.md) owns the pipeline contract: gate states, artifact ownership, risk tiers, read
scopes, ceilings, and frozen-evidence rules. This page summarizes that contract and links to it rather than restating
it.

## When to use a team

Use a team when work is genuinely parallel and independent:

- separate guides, package skills, or layers with disjoint file sets;
- research that can run beside design;
- independent verification or review.

Do not use a team for serial work, same-file edits, or small fixes; use one session or a single subagent. Only the
Small/sequential tier skips `.agents-runs/`, and it qualifies only when the work touches roughly two files or fewer,
needs no design decisions, and has no skill, validator, policy, or gate impact. Teams run only in interactive Claude
Code sessions; headless `-p` and Agent SDK sessions do not spawn teammates.

## Getting started

- `/team-discuss <idea>` is the design-only entry point. It starts a conversation with the architect and ends at an
  approved design without tracked edits or build authors. `/team-discuss` never builds.
- `/team <task>` — gated implementation. It requires user clarification and explicit design approval before build. Name
  an approved `/team-discuss` run (for example `/team <task> .agents-runs/<run>/`) to reuse it in place.
- `claude --agent team-lead` — start a lead session directly.
- Or ask in a prompt:

  ```text
  Use the team-lead workflow in docs/agent-teams.md to <task>. Initialize a
  .agents-runs/<YYYY-MM-DD-NNN-slug>/ run and spawn only the teammates you need.
  ```

### Activation and settings

- Claude Code (v2.1.358 behavior) has one implicit team per session: the main session is the lead. Teammates are spawned
  with the `Agent` tool using a `subagent_type` and a unique `name`; only the lead spawns teammates, and nested teams
  are not supported.
- A teammate's permission mode cannot be set at spawn: it inherits the lead's mode, including `bypassPermissions`. While
  viewing a running in-process teammate, cycle its mode with Shift+Tab.
- Teammates coordinate through the shared task tools (`TaskCreate`, `TaskGet`, `TaskList`, `TaskUpdate`) and
  `SendMessage`. They do not inherit the lead's history or `skills`, and they do not run in worktrees.
- `.claude/agents`, `.claude/commands`, and `.claude/skills` are symlinks to the canonical assets under `.agents/`.
  Restart the session after changing settings or wiring; `/reload-skills` refreshes the skill watcher.
- `teammateMode` is intentionally unset: the default is `in-process`. Set `teammateMode` in settings or pass
  `--teammate-mode` to use `auto`/`tmux`/`iterm2` split panes (requires tmux or iTerm2).
- All roles use `model: inherit`, so teammates inherit the lead's model and ignore `CLAUDE_CODE_SUBAGENT_MODEL`. To
  override, name a model in the spawn prompt or set `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (v2.1.257+).
- The `/agents` wizard has been removed in current Claude Code. List roles with `ls .claude/agents/` or by asking Claude
  to list subagents; `/list-agents` shows running peer sessions, not the role catalog. For a single role, start a
  session with `claude --agent <name>`.
- `.claude/settings.json` enables teams and task tools:

  ```json
  {
    "env": {
      "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1",
      "CLAUDE_CODE_ENABLE_TODO_TOOLS": "1"
    }
  }
  ```

  `npm run check:agents` enforces this exact shape; changing it means updating the validator, its tests, and this
  section together.

- Teams cost substantially more tokens than a single session. Keep 2–3 active teammates besides the lead by default (up
  to 4 for Heavy runs) and merge small same-layer tasks.

## Roster

Role definitions live in `.agents/agents/`; every role uses `model: inherit`. Only `team-lead` talks to the user and
invokes `AskUserQuestion`. Teammates route questions to `main`. Tool and `skills:` frontmatter conventions live in
[.agents/README.md](../.agents/README.md) and are enforced by `npm run check:agents`.

| Agent                                                         | Mission                                                          | Writes                                                      |
| ------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------- |
| [`team-lead`](../.agents/agents/team-lead.md)                 | Coordinates the run, gates stages, spawns and steers teammates   | `run.md`, handoffs, `release.md`; minimal integration fixes |
| [`skill-architect`](../.agents/agents/skill-architect.md)     | Designs boundaries, routing, budgets, ownership, and acceptance  | `design.md`; read-only on tracked files                     |
| [`golang-author`](../.agents/agents/golang-author.md)         | Writes core Go 1.27 guides under `skills/golang/**`              | Assigned `skills/golang/**`                                 |
| [`package-author`](../.agents/agents/package-author.md)       | Writes package-skill references under `skills/golang-<package>/` | Assigned package-skill paths                                |
| [`source-researcher`](../.agents/agents/source-researcher.md) | Verifies version and API claims against official sources         | `evidence/<topic>.md`; read-only on tracked files           |
| [`repo-steward`](../.agents/agents/repo-steward.md)           | Maintains repo docs, `.agents/`, tools, CI, and the Repo Map     | Docs, tooling, and scaffold only; never `skills/**`         |
| [`verifier`](../.agents/agents/verifier.md)                   | Runs contract and Go verification and records evidence           | `verification/verify-NN.md`; read-only on tracked files     |
| [`reviewer`](../.agents/agents/reviewer.md)                   | Independently reviews contracts, correctness, security, evidence | `reviews/review-NN.md`; read-only on tracked files          |

`package-author` can be spawned twice under distinct names (for example `echo-author` and `cobra-author`) for disjoint
directories.

## Team presets

Choose the tier from the objective trigger. Every run-based tier (Light, Standard, Heavy) includes `skill-architect`,
`design.md`, and the user design gate; a compact design is shorter, not omitted. "Design already fixed" applies only
through a verified, named, approved run. Exact triggers, spawn caps, and limits live in
[.agents/README.md](../.agents/README.md#risk-tiers-and-lean-runs).

| Tier             | When it applies                                                                                               | Team shape                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Small/sequential | Roughly 2 files or fewer, no design decisions, and no skill/validator/policy/gate impact                      | Lead only; no run artifacts; confirm the intended edits first    |
| Light            | Docs, config, agent-asset wording, or small repo-doc updates; normally 10 files or fewer and one layer        | Architect → one `repo-steward` → verifier → reviewer (≤4 spawns) |
| Standard         | Skill guide/reference authoring in 1–2 directories, or validator/tooling behavior; normally 20 files or fewer | Architect, optional researcher, writer(s), verifier, reviewer    |
| Heavy            | New package skill, more than 20 files, 3+ layers, security-sensitive, or an approved split verifier/reviewer  | Full preset with `repo-steward`; larger spawn cap                |

Only the lead talks to the user and invokes `AskUserQuestion`. Writers and `repo-steward` never commit, push, merge, or
run destructive Git; the lead does so only when the user explicitly asks.

## Pipeline and handoffs

The pipeline is defined in [.agents/README.md](../.agents/README.md). Stages run `intake` → `design` → `build` →
`verify` → `review` → `release`; rework loops back through `build` → `verify` → `review`.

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

Key points:

- **Design gate.** `/team` must not create build tasks, spawn build authors, or edit tracked files until the user
  explicitly approves a `Status: proposed` design recorded in both `run.md` and `design.md`. A material scope or
  acceptance-criteria change after approval freezes edits and re-gates before build resumes. Consolidate open questions
  in the clarification format (context, 2–4 options and trade-offs, recommendation, blocking impact), then present the
  proposal and ask the user to approve, request changes, or stop. `skill-architect` is the sole writer of `design.md`;
  the lead keeps or respawns it through the gate. Exact states live in
  [.agents/README.md](../.agents/README.md#user-design-gate).
- **Reuse.** No auto-discovery: without a named path, initialize a fresh run with `Design approval: pending`. Reuse
  invalidation rejects stopped runs, missing fields, mismatched approval fields, and new scope; re-enter the gate or
  create a fresh run and never auto-discover runs.

The design-approval states are recorded in `run.md`; exact transition rules live in
[.agents/README.md](../.agents/README.md#user-design-gate):

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> changes_requested: user requests changes
  changes_requested --> pending: design revised
  pending --> approved: user approves proposed design
  pending --> stopped: user stops
  approved --> pending: material scope change re-gate
  approved --> [*]
  stopped --> [*]
```

- **Handoffs are the context pack.** Teammates do not see the lead's conversation, so each handoff is self-contained:
  goal, inputs to read first, allowed writes, out-of-scope paths, deliverable, acceptance criteria, constraints,
  commands, and stop conditions. Keep it within the lean targets in
  [.agents/README.md](../.agents/README.md#lean-artifacts).
- **Run directory.** Initialize `.agents-runs/<YYYY-MM-DD-NNN-slug>/` with `handoffs/`, `evidence/`, `verification/`,
  and `reviews/`, starting from `.agents/templates/run.md`. Runs are local scratch and never committed.
- **Release.** Sync docs and the Repo Map, confirm the Definition of Done and final verification, write `release.md`,
  shut down finished teammates (`TaskStop` fallback; `release.md` records shutdown), and report exact commands and
  observed results. Headless smoke stays `manual/unverified (pending)` and blocks release without explicit user
  acceptance recorded in `run.md` or `release.md`.

## Vendored and local skills

Four upstream skills from [obra/superpowers](https://github.com/obra/superpowers) are installed under `.agents/skills/`
at pinned commit `522986dabe61efd8bee711a6ffe30df679cf6195` (MIT, Copyright (c) 2025 Jesse Vincent; see
[.agents/skills/LICENSE](../.agents/skills/LICENSE)). `skills-lock.json` is the source of truth for their source,
commit, path, and content hash; `npm run check:agents` validates the lock and that this document and
[.agents/skills/README.md](../.agents/skills/README.md) record the same pinned commit. The scheduled
`.github/workflows/refresh-skills.yml` job refreshes them weekly through that update flow. Keep vendored files
unmodified.

| Skill                            | Assigned agents                                                                                                                | Use                                                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `brainstorming`                  | `team-lead`, `skill-architect`                                                                                                 | Clarify vague or multi-option ideas before the design gate             |
| `writing-plans`                  | `team-lead`, `skill-architect`                                                                                                 | Turn designs into task boards                                          |
| `verification-before-completion` | `team-lead`, `skill-architect`, `golang-author`, `package-author`, `source-researcher`, `repo-steward`, `verifier`, `reviewer` | Ground completion and evidence claims in observed commands and results |
| `receiving-code-review`          | `golang-author`, `package-author`, `repo-steward`                                                                              | Process verifier/reviewer rework findings rigorously                   |

Repository overrides apply when a vendored skill differs from this repository: `AGENTS.md`, `.agents/README.md`, and the
handoff win; write run artifacts under `.agents-runs/<run>/`, never `docs/superpowers/`; do not create worktrees,
commit, push, or open PRs from a skill.

Two local project skills are authored in this repository: `.agents/skills/golang-skills-maintainer/` (authoring,
verification, and repository operations) and `.agents/skills/git-workflow/` (Git procedure). Neither is vendored, in
`skills-lock.json`, or assigned through `skills:` frontmatter; role prompts point directly to the owning reference. See
[.agents/skills/README.md](../.agents/skills/README.md) for provenance and update separation.

## Guardrails

- **One writer per file set and an ownership map covering every changed path and area report.** Keep ownership disjoint
  and freeze edits before verification; teammates do not run in worktrees.
- **Scoped Git.** Writers and `repo-steward` never commit, push, merge, rewrite history, or run destructive Git;
  `verifier` runs read-only checks. The lead runs `git add`/`git commit` only when the user explicitly asks and pushes,
  merges, or opens a PR only when explicitly asked.
- **Evidence first.** Record URLs, tags, SHAs, or observed command output. Never claim unrun checks; skipped checks need
  a reason.
- **Scoped reads.** Read the handoff and `run.md` first, then only the sections the task needs. `AGENTS.md` wins on
  conflict; never guess a missing path or section.
- **Lean artifacts.** Aim for handoff ≤80 lines, design ≤300 (≤400 heavy), verification ≤~100, review ≤~80, evidence
  ≤~100, and release ≤~60. Exact commands and failure evidence win over targets. Run-artifact targets stay soft; prompt,
  command, and project-file ceilings are enforced by `tools/check_agent_assets`.
- **Single source of truth.** Gate tables, state values, ownership, risk tiers, ceilings, and evidence rules live only
  in `.agents/README.md`; product authoring and verification live in
  [`.agents/skills/golang-skills-maintainer/references/`](../.agents/skills/golang-skills-maintainer/SKILL.md);
  boundaries live in [skill-architecture.md](skill-architecture.md).
- **Frozen evidence and delta.** The lead freezes the manifest and scoped diff; the verifier records content hashes at
  `PASS` and the lead mirrors them. Delta re-verification covers only non-normative prose and metadata; behavioral
  changes rerun full checks. See [.agents/README.md](../.agents/README.md#frozen-evidence-and-delta-re-verification).
- **No secrets or scratch.** Use `<redacted>`; never commit `.agents-runs/`, `.plans/`, `.superpowers/`, or
  `.playwright-mcp/`.

## Troubleshooting

| Problem                                              | Fix                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prompt, command, or project file exceeds its ceiling | Run `npm run check:agents`; adjust the content or deliberately update the constants and tests in `tools/check_agent_assets`                                                                                                                                                                                                                              |
| Smoke checks pending                                 | Headless sessions record `manual/unverified (pending)`, never a pass; pass interactive smoke or record explicit user acceptance                                                                                                                                                                                                                          |
| Split verifier or reviewer outside an approved tier  | Use the solo verifier/reviewer unless an approved Heavy run splits the work and synthesizes one canonical verdict                                                                                                                                                                                                                                        |
| Teammates are not spawning                           | Confirm an interactive session, not `-p`/SDK; ensure the `Agent` call has a `subagent_type` and `name` and does not pass `isolation`                                                                                                                                                                                                                     |
| Teammate stopped after resume                        | In-process teammates can stop on resume; respawn it with its handoff context                                                                                                                                                                                                                                                                             |
| Split panes unavailable                              | Use the default `in-process` mode, or install tmux/iTerm2 (`it2`) for `auto`/`tmux`/`iterm2`                                                                                                                                                                                                                                                             |
| Custom gateway model caveat                          | All roles use `model: inherit`, so teammates inherit the lead's model and ignore `CLAUDE_CODE_SUBAGENT_MODEL`; name a model in the spawn prompt or set `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (v2.1.257+) to override                                                                                                                                      |
| Task tools are missing                               | Confirm `.claude/settings.json` sets `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`; restart the session                                                                                                                                                                                                                                                              |
| `/team`, `/team-discuss`, or project agents missing  | Run `npm run check:agents` to verify symlinks and command definitions, then restart the session                                                                                                                                                                                                                                                          |
| Build starts before user approval                    | Stop build authors and edits; reset missing or mismatched approval fields and rerun the design gate. Writers and `repo-steward` never commit, push, merge, rewrite history, or run destructive Git; `verifier` is read-only. Only `team-lead` stages/commits when the user explicitly asks, and pushes, merges, or opens a PR only when explicitly asked |
| `/team-discuss` tries to build or edit files         | It is design-only; stop teammates and direct the user to `/team <task> <run-path>`                                                                                                                                                                                                                                                                       |
| Agent asset validation fails                         | Run `npm run check:agents`; see `.agents/README.md` and the validation rules for the failing check                                                                                                                                                                                                                                                       |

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
