---
title: "Cobra skill v2: verified, flat, lazy-loaded CLI guidance"
kind: design
status: implemented
createdAt: 2026-12-24
updatedAt: 2026-12-25
tags:
  - design
  - golang
  - skills
  - cobra
description: "Rewrite the golang-cobra skill as a flat set of lazy-loaded references covering architecture, flags, Viper configuration, completion and docs, testing, and CLI UX."
depends_on:
  - design/split-library-skills.md
---

# Cobra skill v2: verified, flat, lazy-loaded CLI guidance

- **Owner:** repo maintainer
- **Reviewers:** design discussion, repository gate, and agent evaluation
- **Approved:** 2026-12-24
- **Last verified:** 2026-12-25 (compile fixture and agent evaluation results recorded below; the former gate script was removed on 2026-12-25)

## Summary

- Rewrite `skills/golang-cobra/SKILL.md` as the always-loaded trigger and
  judgment layer, with direct routes to five flat references.
- Keep every reference directly under `skills/golang-cobra/references/`:
  `commands.md`, `flags-and-config.md`, `completion-and-docs.md`,
  `testing.md`, and `cli-ux.md`.
- Require the companion `golang` skill installed alongside and reference its
  Go-level references by skill name; remove the local `go-baseline.md` copy.
- Remove the old single-file `references/cobra/index.md`; do not add a nested
  directory or an `index.md` router.
- Ground the rewrite in verified 2026 sources: official Cobra docs and API,
  the Cobra creator's `spf13/go-skills` guidance, `cli.style`, the CLI Spec,
  production usage in GitHub CLI (`cli/cli`), and current 2026 articles.

## Context and problem

The split created a dedicated `golang-cobra` skill, but its reference was one
8,262-character file near the 9,000-character cap. It covered the core
mechanics (`RunE`, basic flags, output, tests, help, completion) but omitted
factory architecture, modern Viper pitfalls, full flag deprecation lifecycle,
completion and documentation details, and the 2026 CLI UX/style guidance.
Adding verified material to the single file would exceed the budget or lose
depth.

## Approaches considered

1. **Patch the single reference in place.** Rejected: no room for the verified
   breadth without cutting existing useful rules, and the skill would still
   force one oversized read.
2. **Nested `references/cobra/` tree with `index.md` router.** Rejected by
   design discussion: `SKILL.md` already routes, so an extra router file adds
   indirection without a lazy-loading benefit.
3. **Flat references directly under `references/`.** Chosen: `SKILL.md` names
   every reference directly; an agent loads one topic; no router overhead;
   existing reference contract already validated flat references.
4. **Separate overlapping skills (`cobra-flags`, `cobra-viper`, `cobra-ux`).**
   Rejected: trigger ambiguity, duplicate baseline rules, and violation of
   standalone skill boundaries.

## Trigger design

The `golang-cobra` description is third person, starts with "Use when",
stays under 1,024 characters, and names only trigger conditions:
Cobra CLI command trees, subcommands, flags/pflag, Viper configuration, shell
completion, generated CLI docs, CLI UX/output, exit codes, and Cobra command
tests in Go 1.27.x. It does not summarize the workflow. The core `golang`
description avoids Cobra as a primary trigger; the fresh-agent trigger eval
recorded with raw output in `.superpowers/research/cobra/after-evals.md`
verified `build a Go CLI` → `golang`, `build a Cobra CLI` → `golang-cobra`,
Cmd-with-RunE-only prompts → `golang-cobra`, Echo → `golang-echo`, and
ordinary Go concurrency/stdlib-flag prompts → `golang`, with no double firing.

## Flat reference layout

| Reference | Owns |
| --- | --- |
| `commands.md` | Command-first architecture, constructors/factories, package layout, command tree, groups, aliases, hooks/context/tracing, version, errors/exit codes, deprecation lifecycle |
| `flags-and-config.md` | Local/persistent flags, typed binding, `Changed`, required/conflict annotations, hidden/deprecated flags, custom `pflag.Value`, Viper instance/config precedence/env mapping/Unmarshal gotcha/config writes, secrets |
| `completion-and-docs.md` | Help generation/groups/examples/topics, completion APIs/directives and v1.9/v1.10 behavior, `cobra/doc` Markdown/Man/ReST for humans and LLMs, optional capability schema |
| `testing.md` | Factory-based in-memory tests, root execution with `SetArgs`/`SetOut`/`SetErr`/`ExecuteContext`, env/cancellation/exit-code tests, fakes, anti-patterns |
| `cli-ux.md` | 2026 `cli.style` and CLI Spec practices: grammar, config/outcome, legibility, streams/output, interaction/TTY, failures/exit codes/atomicity, deprecation, trust/secrets |

`SKILL.md` stays within 7,000–9,500 characters; each reference stays within
3,500–9,000 characters. All five references are named directly in `SKILL.md`
per the repository contract.

`golang-cobra` requires the companion `golang` skill installed alongside.
There is no local `go-baseline.md`: the Go 1.27 floor (errors, context,
concurrency, security, configuration, testing, layout, verification) is
referenced by skill name from `golang`'s `references/*.md`. The skill's own
links remain self-contained; dependency is declared in `SKILL.md` rather than
encoded as sibling file paths.

## Sources and verified versions

Verified 2026-12-25:

- Go baseline: **Go 1.27.x** (repository policy; `errors.AsType`, module `go`
  line is law).
- **Cobra v1.10.x**, current release line (verified against the latest v1.10
  patch on 2026-12-25); its `go.mod` pins `github.com/spf13/pflag v1.0.9`, while
  adding Viper v1.21.0 resolves pflag v1.0.10 via MVS.
- **pflag v1.1.0**, latest on pkg.go.dev (published 2026-10-29) — direct
  users must verify compatibility against the resolved pflag version; v1.0.8
  introduced the `ParseErrorsWhitelist` → `ParseErrorsAllowlist` break and
  v1.0.9 restored deprecated compatibility.
- **Viper v1.21.0**, latest on pkg.go.dev (published 2025-09-08); optional
  Cobra companion.

Primary sources (all accessed 2026-12-25):

- [Cobra package documentation](https://pkg.go.dev/github.com/spf13/cobra)
- [Cobra releases](https://github.com/spf13/cobra/releases)
- [Cobra documentation](https://cobra.dev/docs/) and how-to guides:
  [Working with Flags](https://cobra.dev/docs/how-to-guides/working-with-flags/),
  [Working with Commands](https://cobra.dev/docs/how-to-guides/working-with-commands/),
  [Context & Tracing](https://cobra.dev/docs/how-to-guides/context-and-tracing/),
  [Shell Completion](https://cobra.dev/docs/how-to-guides/shell-completion/),
  [LLM-Ready CLI Docs](https://cobra.dev/docs/how-to-guides/clis-for-llms/)
- [spf13/go-skills cobra-viper skill](https://github.com/spf13/go-skills/blob/main/cobra-viper/SKILL.md)
  and its `cobra-advanced.md`/`viper-config.md` references
- [cli.style: CLI Style](https://cli.style/) (56 principles, © 2026 Steve
  Francia)
- [The CLI Spec: Go (cobra) guide](https://clispec.dev/guide/go/) (© 2026)
- [GitHub CLI source: `internal/ghcmd/cmd.go`](https://github.com/cli/cli/blob/trunk/internal/ghcmd/cmd.go)
  and [`pkg/cmd/root/root.go`](https://github.com/cli/cli/blob/trunk/pkg/cmd/root/root.go)

2026 articles reviewed as corroboration: DEV (2026-03-23 DI testing, 2026-10-16
Cobra+Viper), OneUptime (2026-02-03, updated 2026-03-31), danilchenko.dev
(2026-07-27 frameworks), RunxBuild (2026-08-30), samber golang-cli skill
v1.3.0. Older/undated tutorials and 2018 issue threads were not used as
primary guidance.

## Best-practice decisions

- **Factory-first architecture:** commands are built with constructors
  (`NewRootCmd`, `NewXxxCmd`), no package-level commands/flags/Viper;
  `main` calls `run() int`, `run` owns signal context, `ExecuteContext`, defers,
  and error printing; only `main` exits. Business packages do not import Cobra
  or Viper. Adapted from `spf13/go-skills` and `cli/cli`.
- **Error/exit contract:** `RunE`, `SilenceUsage`/`SilenceErrors`, typed error
  classification and a single exit-code table; usage errors 2, cancellation
  130, success 0; machine error envelope on stderr under JSON mode. Adapted
  from `cli.style`, CLI Spec, and `cli/cli`.
- **Flags/config:** local by default, persistent for global concerns,
  annotations for required/conflict relationships, `Changed` for precedence,
  hidden/deprecated lifecycle with named replacement; Viper instance + typed
  struct unmarshal + env prefix/replacer, bind flags in `PersistentPreRunE`
  (not `init()`), `SetDefault`/`BindEnv` for `Unmarshal` env keys, optional
  config file, safe config writes; no secrets in argv.
- **Completion/docs:** default completion command exists since Cobra v1.9 even
  without subcommands; custom completion functions/directives and filename
  markers; `cobra/doc` Markdown/Man/ReST generation with
  `DisableAutoGenTag = true`, per-command files, strong `Long`/`Example`, and
  CI regeneration.
- **CLI UX:** condense the 56 `cli.style` principles into actionable Cobra
  rules: command grammar, stream typing, TTY/color/progress, machine output
  including errors, empty/line-oriented/streaming output, prompt/flag
  equivalents and `--yes`, confirmation levels, failure diagnostics and exit
  codes, atomic writes, dated deprecation, secrets/telemetry trust. Frame
  these as defaults unless the repository already has a convention.
- **Testing:** in-memory fresh-tree factory tests over `os/exec`; execute
  through the root with `SetArgs`, `SetOut`/`SetErr`, `ExecuteContext`;
  test errors, cancellation, exit mapping, completion/docs/schema.
- **Production example:** adapt `cli/cli`'s factory wiring, command groups,
  custom help/usage/flag-error funcs, typed error-to-exit mapping, and
  `ExecuteContextC`; do not copy gh-specific telemetry/extensions/debug
  opt-outs.

## Rejected stale guidance

- Official tutorials/examples that show `Run` with `os.Exit` inside commands,
  package-level `rootCmd`, `init()` registration, `fmt.Println` inside
  commands, `cobra.OnInitialize` global config, or `os.Exit` in validation.
  API facts are kept; architecture follows the modern sources above.
- Shell-completion docs that instruct adding a completion command via
  `cobra-cli add completion`; Cobra v1.9+ adds the default completion command.
- Community snippets using `cobra.CheckErr` in init/config, ignoring
  `ReadInConfig` errors, manual bool `--version`, or printing config paths on
  every run.

## Testing and verification

- Baseline (no-skill control + old single reference) and after (rewritten
  skill) fresh-agent evaluations covered 10 prompts; results are recorded
  locally in `.superpowers/research/cobra/baseline-evals.md` and
  `after-evals.md`. They confirmed gaps closed for factories/no-globals,
  `main`→`run`/`ExecuteContext`, Viper precedence/gotchas, completion/docs,
  factory testing, and CLI UX; one `MarkFlags*` return-type loophole was closed
  by an explicit API note and a focused re-test.
- Trigger routing check (raw selection output recorded in `after-evals.md`):
  exact `build a Go CLI` vs `build a Cobra CLI` prompts route to `golang` vs
  `golang-cobra`; Cmd-with-RunE-only prompts route to `golang-cobra`; Echo
  prompts route to `golang-echo`; ordinary Go prompts route to `golang`.
  Descriptions avoid workflow summaries and overlapping primary triggers.
- Historical gate output after removing `go-baseline.md` (former gate script removed 2026-12-25):
  `tree pointers: ok`, `echo contract: ok (6 files)`, `echo v4 scan: ok`,
  `anchors ok: 46 links`, `links ok: 51 files`, all three `alone: links resolve`,
  `verify: pass`. The former gate asserted five flat Cobra references, no Cobra
  `go-baseline.md`, and that `SKILL.md` names the companion `golang` skill.
- Repository docs (`README.md`, `AGENTS.md`) and former gate structure checks reflected
  the flat layout and the `golang` companion dependency; no nested Cobra
  directory or index remains.
- Representative Go snippets compile and pass in a temporary module with Go
  1.27.4, Cobra v1.10.x, and Viper v1.21.0: `go vet ./...` pass, `go test ./...`
  passed 5 tests (testable `run()` success/usage/cancellation exit mapping,
  single-command completion visibility, config precedence, completions, and
  Markdown/YAML doc generation), `go test -race ./...` pass; local evidence in
  `.plans/evidence-cobra-v2.md` (ignored scratch).
- Hardening follow-up corrected hook-shadow/PreRunE ordering, single-command
  completion visibility, `ShellCompDirectiveNoSpace` semantics, help-topic API
  naming, YAML doc generators, flag-group panic behavior, pflag/Viper MVS notes,
  cancellation exit handling, and removed stale baseline wording.

## Consequences

- Cobra tasks load a focused `SKILL.md` plus one topic instead of a single
  near-cap reference; the always-loaded layer stays trigger- and rule-focused.
- Five topic files add maintenance surface but are independently editable and
  each has a clear owner.
- `golang-cobra` depends on the companion `golang` skill for Go-level rules;
  removing the duplicated baseline avoids drift, while `golang-echo` keeps its
  self-contained baseline.
- Future work can deepen individual topics (for example, adding compiled
  fixtures) without changing the skill layout.
