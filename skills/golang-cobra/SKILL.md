---
name: golang-cobra
description: Use when building, modifying, or reviewing a Cobra CLI in Go 1.27.x, including command trees, subcommands, flags, pflag behavior, Viper configuration, shell completion, generated CLI docs, CLI UX and output, exit codes, or Cobra command tests.
---

# Cobra CLI on Go 1.27

## Version policy

**Go 1.27.x only. The module's `go` line is law.** Read `go.mod` first.

- A module below 1.27 gets an upgrade recommendation, not a compatibility layer. Never downgrade the `go` line or add
  build-tag shims.
- **Cobra v1.10.x; pflag v1.1.0.** Verified against Cobra v1.10.2 (published 2025-12-04 UTC; verified 2026-12-26) and
  pflag v1.1.0 (published 2026-11-06; verified 2026-12-27). Cobra v1.10.2 requires pflag v1.0.9; Viper v1.21.0 requires
  pflag v1.0.10. With both, MVS selects v1.0.10; neither brings pflag v1.1.0, so add an explicit pflag v1.1.0
  requirement to use v1.1.0-only APIs.
- Version-gated facts: since v1.9 a single-command root handles `completion` only when invoked/completed (listed with
  subcommands); v1.10 adds `CompletionOptions.SetDefaultShellCompDirective` and propagates command context to help
  callbacks (`SetHelpFunc` still takes `func(*cobra.Command, []string)`); pflag v1.0.8 renamed `ParseErrorsWhitelist` to
  `ParseErrorsAllowlist`, and v1.0.9 restored the old name as a deprecated alias; pflag v1.1.0 adds
  `ParseErrorsAllowlist.UnknownFlagsHandling` (`ErrorOnUnknownFlag`, `IgnoreUnknownFlag`, `PassUnknownFlagToArgs`) and
  deprecates `ParseErrorsAllowlist.UnknownFlags`.
- Review-only: report a below-1.27 module as an upgrade prerequisite, then review changed CLI code against 1.27.
  Existing repository naming, layout, flag style, and exit-code conventions win for untouched code.

## Project check

Before writing:

1. Read `go.mod`; confirm Go `1.27.x` and the pinned Cobra/Viper versions.
2. Read the existing command tree, writers, errors, flags, config loading, and tests; match them before adding a
   pattern.
3. Follow the repository's framework choice. If it uses `flag`, urfave/cli, or kong, do not add Cobra. For a trivial
   single-command tool, standard `flag` may be clearer; interactive TUIs compose with Bubble Tea.
4. `cobra-cli` is optional scaffolding; do not let generated globals/`init()` dictate a new architecture.
5. Find the repository's real build, test, lint, and doc-generation commands before claiming a check passed.

## Route the task

| Request                                                                                                                                         | Read                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Command architecture, factories, package layout, command tree, groups, aliases, hooks, context, version, errors/exit codes, deprecation         | `commands.md`             |
| Local/persistent flags, typed binding, `Changed`, required/conflicting flags, hidden/deprecated flags, custom flag types                        | `flags.md`                |
| Viper config loading, env mapping/precedence, typed `Unmarshal`, config writing, secret-bearing options, secret handling                        | `viper-config.md`         |
| Help text from the tree, command/flag/positional completion, shell scripts, active help                                                         | `help-and-completion.md`  |
| Generated Markdown/Man/ReST/YAML docs for humans or LLMs, capability schema                                                                     | `generated-docs.md`       |
| In-memory command tests, factories/fakes, output capture, env isolation, cancellation, exit-code or completion/docs tests                       | `testing.md`              |
| CLI grammar, help/error UX, stdout/stderr/output modes, TTY/color/progress, prompts/confirmations, atomicity, deprecation UX, secrets/telemetry | `cli-ux.md`               |
| Go-level floor: errors, context, concurrency, security, testing, config, layout, verification                                                   | `golang` skill references |

Requires `golang` skill. Load a primary reference; when the task crosses Go-level boundaries, load only the relevant
section of the `golang` skill's `errors.md`, `context.md`, `concurrency.md`, `security.md`, `testing.md`,
`configuration.md`, `modern-go.md` (modernization router), or `modules-and-tooling.md`. Read named sections only.

## Hard rules

- **Constructors, not globals.** Build trees with `NewRootCmd()`/`NewXxxCmd()`; no package-level commands, flags, or
  `*viper.Viper`. Domain packages never import Cobra or Viper.
- **One exit path.** `main` starts the signal context, calls `run(ctx, args, stdout, stderr, deps)`, calls `stop()`,
  then `os.Exit(code)`; `run` owns writers, `ExecuteContext`, error output, and exit code. Never call `os.Exit`
  elsewhere; return wrapped errors.
- **Deliberate errors.** Set `SilenceUsage`/`SilenceErrors` when `run` prints; classify flag/`Args` errors and map usage
  to `2` and cancellations per `cli-ux.md`.
- **Cobra primitives over manual parsing.** Use `Args` validators, flag annotations (`MarkFlagRequired`, flag groups),
  and `Flags().Changed`; never parse `os.Args` by hand.
- **Injected typed config.** `viper.New()` per root, typed `Unmarshal`, validation after decode, flag binding outside
  `init()`, and env keys registered for `Unmarshal`. Optional missing file is fine; explicit missing/malformed is an
  error.
- **Typed streams.** Use `cmd.OutOrStdout()`/`cmd.ErrOrStderr()` or injected writers; stdout is data,
  diagnostics/prompts/errors go to stderr; support machine output and TTY-aware color/progress.
- **Tree-driven help/completion/docs.** Populate `Use`/`Short`/`Long`/real `Example`s; keep completion callbacks fast
  and read-only; set `root.DisableAutoGenTag = true` and check drift in CI.
- **Secrets never in argv.** Use file, stdin, env, or keychain; hidden flags are not secure; redact logs/errors; never
  auto-edit shell profiles.
- **Deprecate with a migration path.** Name the replacement in `MarkDeprecated`/`Command.Deprecated`; keep old surface
  at least one minor release.
- **Test in memory.** Fresh factory tree per test; `SetArgs`/`SetOut`/`SetErr`/`ExecuteContext(t.Context())`; injected
  fakes; no binary spawning or globals.
- Existing repository conventions win; never put secrets, personal data, or private URLs in examples or commits—use
  `<redacted>`.

## Top Cobra mistakes to avoid

| Do not write                                           | Write                                                                  |
| ------------------------------------------------------ | ---------------------------------------------------------------------- |
| Package-level `var rootCmd` + `init()` registration    | `NewRootCmd()` constructors; explicit `AddCommand`                     |
| `Run` with `os.Exit(1)` inside a command               | `RunE` returning wrapped error; `run() int`; `main` exits once         |
| `fmt.Println`/`fmt.Printf` in commands                 | `cmd.OutOrStdout()`/`cmd.ErrOrStderr()` or injected writers            |
| Global `viper.Get*` + `init()` config                  | Injected `viper.New()`; typed `Unmarshal`; bind in `PersistentPreRunE` |
| `--token <secret>` flag/arg or hidden flag as security | `--token-file`/`--token-stdin`/env/keychain; no-echo TTY prompt        |

## Workflow

1. Read `go.mod`; confirm Go 1.27.x and Cobra/Viper versions.
2. Read the routed reference and only the needed `golang` skill section.
3. Match the repository's command structure, flags, writers, config, and test style.
4. Write the smallest correct change; validate with Cobra primitives, pass `cmd.Context()` and injected dependencies,
   and return errors to `run`/`main`.
5. Run the verification commands below plus doc/completion drift checks; self-review with the routed checklist.
6. Report what changed, what was run, and the observed output.

## Verify

```bash
gofmt -l .
go vet ./...
go build ./...
go test ./...
go test -race ./...   # when touching goroutines, channels, or shared state
```

For tests, execute commands in memory and cover success, usage/flag errors, required/conflicting flags, cancellation,
config precedence, output modes, and exit-code mapping. Generate docs/completions into buffers or temp dirs and check
for drift. Never claim a command passed without its output; if a command does not exist in the repository, say the check
was manual.

## Red flags

- "I'll call `os.Exit` in the command to stop early."
- "I'll print directly or read `os.Args`/check flags by hand."
- "I'll keep commands as package variables because it's only one CLI."
- "I'll bind Viper in `init()` and read global Viper later."
- "I'll add `--token` and mark it hidden."
- "I'll log the full config struct to debug startup."
- "I'll rewrite help/completion/docs by hand instead of from the tree."
- "I'll force UX conventions the repo already rejects."

## Sources

- [Cobra package documentation](https://pkg.go.dev/github.com/spf13/cobra)
- [Cobra v1.10.2 release](https://github.com/spf13/cobra/releases/tag/v1.10.2)
- [Cobra documentation](https://cobra.dev/docs/)
- [Viper package documentation](https://pkg.go.dev/github.com/spf13/viper)
- [pflag v1.1.0 release](https://github.com/spf13/pflag/releases/tag/v1.1.0)
- [pflag releases](https://github.com/spf13/pflag/releases)
- [spf13/go-skills cobra-viper](https://github.com/spf13/go-skills/blob/main/cobra-viper/SKILL.md)
- [CLI Style](https://cli.style/)
- [The CLI Spec: Go (cobra)](https://clispec.dev/guide/go/)
- [GitHub CLI root command](https://github.com/cli/cli/blob/trunk/pkg/cmd/root/root.go)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
