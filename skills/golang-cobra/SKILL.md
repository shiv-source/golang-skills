---
name: golang-cobra
description: Use when building, modifying, or reviewing a Cobra CLI in Go 1.27.x, including command trees, subcommands, flags, pflag behavior, Viper configuration, shell completion, generated CLI docs, CLI UX and output, exit codes, or Cobra command tests.
---

# Cobra CLI on Go 1.27

## Version policy

**Go 1.27.x only. The module's `go` line is law.** Read `go.mod` first.

- A module below 1.27 gets an upgrade recommendation, not a compatibility
  layer. Never downgrade the `go` line or add build-tag shims.
- **Cobra v1.10.2.** Verified against `pkg.go.dev`, the tag, and cobra.dev on
  2026-12-24. Cobra's `go.mod` pins `github.com/spf13/pflag v1.0.9`; pflag
  v1.1.0 is latest as of 2026-12-24 and must be compatibility-tested if used
  directly. Optional companion **Viper v1.21.0** (verified 2026-12-24).
- Version-gated facts: completion command exists even without subcommands since
  v1.9; `CompletionOptions.SetDefaultShellCompDirective` and `SetHelpFunc` context
  flow are v1.10 behavior; pflag v1.0.8 renamed `ParseErrorsWhitelist` and v1.0.9 restored
  deprecated compatibility. Verify APIs against the tag before writing.
- For a review-only task, report a below-1.27 module as an upgrade prerequisite,
  then review changed CLI code against 1.27. Existing repository naming, layout,
  flag style, and exit-code conventions win for untouched code.

## Project check

Before writing:

1. Read `go.mod`; confirm the Go line is `1.27.x` and inspect the Cobra/Viper
   versions actually pinned.
2. Read the existing command tree, output writers, error handling, flags,
   config loading, and tests. Match them before introducing a new pattern.
3. Check the repository's framework choice. If it uses `flag`, urfave/cli, or
   kong, follow the repository instead of adding Cobra. For a trivial
   single-command tool, standard `flag` may be clearer; for interactive TUIs,
   Cobra composes with Bubble Tea rather than replacing it.
4. `cobra-cli` is optional scaffolding, not a requirement. Do not let generated
   package globals/`init()` dictate a new project's architecture.
5. Find the repository's real build, test, lint, and doc-generation commands
   before claiming a check passed.

## Route the task

| Request | Read |
| --- | --- |
| Command architecture, factories, package layout, command tree, groups, aliases, hooks, context, version, errors/exit codes, deprecation | `commands.md` |
| Local/persistent flags, typed binding, `Changed`, required/conflicting flags, hidden/deprecated flags, custom flag types, Viper config/precedence/secrets | `flags-and-config.md` |
| Help generation, command/flag completion, shell scripts, generated Markdown/Man/ReST docs for humans or LLMs, capability schema | `completion-and-docs.md` |
| In-memory command tests, factories/fakes, output capture, env isolation, cancellation, exit-code or completion/docs tests | `testing.md` |
| CLI grammar, help examples, stdout/stderr/output modes, TTY/color/progress, prompts/confirmations, errors, atomicity, deprecation, secrets/telemetry | `cli-ux.md` |
| Go-level floor: errors, context, concurrency, security, testing, config, layout, verification | `golang` skill references |

Requires `golang` skill. Load a primary reference; when the task crosses
Go-level boundaries, load only the relevant section of the `golang` skill's
`errors.md`, `context.md`, `concurrency.md`, `security.md`, `testing.md`,
`configuration.md`, `modern-go.md`, or `modules-and-tooling.md`. Read named
sections only.

## Hard rules

- **Constructors, not globals.** Build commands with `NewRootCmd()` and
  `NewXxxCmd()` constructors; declare no package-level `*cobra.Command`, flags,
  or `*viper.Viper`. Domain packages must not import Cobra or Viper.
- **One exit path.** `main` calls `os.Exit(run())`; `run() int` owns signal
  context, defers, `ExecuteContext`, error printing, and the exit code. Never
  call `os.Exit` inside a command or library function. `RunE` returns wrapped
  errors; inspect with `errors.Is`/Go 1.27 `errors.AsType`.
- **Deliberate error output.** Set `SilenceUsage: true` and `SilenceErrors: true`
  on root when `run` prints once. Classify usage/flag errors as exit `2`;
  cancellation exits `130`; define a documented error-kind → exit-code contract.
- **Validate with Cobra primitives.** Use `Args` validators and flag
  annotations (`MarkFlagRequired`, `MarkFlagsMutuallyExclusive`,
  `MarkFlagsRequiredTogether`, `MarkFlagsOneRequired`); do not hand-parse
  `os.Args` or re-validate in `RunE`. Use `Flags().Changed` for precedence.
- **Typed config, injected Viper.** Use `viper.New()`, typed `Unmarshal`, and
  validate after decode; bind flags in `PersistentPreRunE`/constructors, not
  `init()`. `AutomaticEnv` needs `SetDefault`/`BindEnv` for `Unmarshal` keys.
  Missing optional config file is fine; explicit missing/malformed is an error.
- **Streams are typed.** Write through `cmd.OutOrStdout()`/`cmd.ErrOrStderr()` or
  injected writers, never `fmt.Printf`. stdout is data; logs/progress/prompts/
  errors go to stderr. Support machine output (`--json`/`--output`) including
  structured errors, and be TTY-aware for color/progress.
- **Help/version come from the tree.** Populate `Use`, `Short`, `Long`, and
  three real `Example` invocations; use groups when command count warrants;
  inject version/commit/date at build time and make it queryable.
- **Completion/docs are generated.** Default completion exists even without
  subcommands since v1.9; custom completions are fast/read-only; generated docs
  use `cobra/doc` with `DisableAutoGenTag = true` and CI drift checks.
- **Secrets never in argv.** Accept secrets via file, stdin, env, or OS
  keychain; hidden flags are not secure; redact logs/errors; do not edit shell
  profiles automatically for completion.
- **Deprecate with a migration path.** `MarkDeprecated("old", "use --new")` and
  `Command.Deprecated` name the replacement; keep old flags/aliases working at
  least one minor release before removal in the next major.
- **Test in memory.** Build a fresh factory tree per test, drive root with
  `SetArgs`/`SetOut`/`SetErr`/`ExecuteContext(t.Context())`, and inject fakes;
  do not spawn binaries for unit tests or use package globals.
- Follow existing repository conventions over these defaults. Never place
  secrets, personal data, or private URLs in examples or commits; use
  `<redacted>`.

## Top Cobra mistakes to avoid

| Do not write | Write |
| --- | --- |
| Package-level `var rootCmd` + `init()` registration | `NewRootCmd()` constructors; explicit `AddCommand` |
| `Run` with `os.Exit(1)` inside a command | `RunE` returning wrapped error; `run() int`; `main` exits once |
| `fmt.Println`/`fmt.Printf` in commands | `cmd.OutOrStdout()`/`cmd.ErrOrStderr()` or injected writers |
| Global `viper.Get*` + `init()` config | Injected `viper.New()`; typed `Unmarshal`; bind in `PersistentPreRunE` |
| `--token <secret>` flag/arg or hidden flag as security | `--token-file`/`--token-stdin`/env/keychain; no-echo TTY prompt |

## Workflow

1. Read `go.mod` and confirm Go 1.27.x plus Cobra/Viper versions.
2. Read the routed primary reference and only the baseline section needed.
3. Match the repository's existing command structure, flags, writers, config,
   and test style.
4. Write the smallest correct change. Keep commands thin adapters: validate,
   call domain functions with `cmd.Context()` and injected dependencies, return
   errors to `run`/`main`.
5. Run the verification commands below plus any doc-generation or completion
   drift check the repository uses.
6. Self-review with the routed topic checklist and baseline rules; fix real
   findings, not style preferences.
7. Report what changed, what was run, and the observed output.

## Verify

```bash
gofmt -l .
go vet ./...
go build ./...
go test ./...
go test -race ./...   # when touching goroutines, channels, or shared state
```

For tests, execute commands in memory and cover success, usage/flag errors,
required/conflicting flags, cancellation, config precedence, output modes, and
exit-code mapping. Generate docs/completions into buffers or temp dirs and
check for drift. Never claim a command passed without its output; if a command
does not exist in the repository, say the check was manual.

## Red flags

- "I'll call `os.Exit` inside the command to stop early."
- "I'll print the result directly; tests can capture stdout."
- "I'll keep the command as a package variable because it's only one CLI."
- "I'll read `os.Args` or check flags by hand."
- "I'll bind flags to Viper in `init()` and read global Viper later."
- "I'll add `--token` for convenience and mark it hidden."
- "I'll add Cobra alongside the repo's existing `flag` CLI."
- "I'll log the full config struct to debug startup."
- "I'll rewrite `--help`/completion/docs by hand instead of from the tree."
- "I'll force this UX convention even though the repo already uses another."

## Sources

- [Cobra package documentation](https://pkg.go.dev/github.com/spf13/cobra)
- [Cobra releases](https://github.com/spf13/cobra/releases)
- [Cobra documentation](https://cobra.dev/docs/)
- [spf13/go-skills cobra-viper](https://github.com/spf13/go-skills/blob/main/cobra-viper/SKILL.md)
- [CLI Style](https://cli.style/)
- [The CLI Spec: Go (cobra)](https://clispec.dev/guide/go/)
- [GitHub CLI root command](https://github.com/cli/cli/blob/trunk/pkg/cmd/root/root.go)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
