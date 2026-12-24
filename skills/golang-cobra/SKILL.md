---
name: golang-cobra
description: Use when building or modifying a Cobra CLI in Go 1.27.x, including root commands, subcommands, flags, persistent flags, argument validation, RunE, help text, shell completion, version output, exit codes, Viper configuration, or Cobra command tests.
---

# Cobra CLI on Go 1.27

## Version policy

**Go 1.27.x only. The module's `go` line is law.** Read `go.mod` first.

- A module below 1.27 gets an upgrade recommendation, not a compatibility
  layer. Never downgrade the `go` line or add build-tag shims.
- This skill targets **Cobra v1.10.2** and optional **Viper v1.21.0**. Verify
  API names and defaults against the module's pinned versions before writing.
- For a review-only task, report a below-1.27 module as an upgrade prerequisite,
  then review the changed CLI code against 1.27. Existing repository naming,
  layout, flag conventions, and style win for untouched code.

## Project check

Before writing:

1. Read `go.mod` and confirm the Go line is `1.27.x` and the Cobra import is
   `github.com/spf13/cobra`. Check whether Viper is present before proposing it.
2. Read the existing root command, output writers, error handling in `main`,
   flag style, config loading, and tests. Match them first.
3. Check whether the repository already uses `flag`, urfave/cli, or kong; follow
   the repository instead of adding Cobra.
4. Find the repository's real build, test, and lint commands before claiming a
   check passed.

## Route the task

| Request | Read |
| --- | --- |
| Build, change, or review a Cobra command tree | `references/cobra/index.md` |
| Commands, subcommands, `RunE`, flags, positional args, help, completion, version, exit codes, or CLI tests | `references/cobra/index.md` |
| Viper configuration, precedence, validation, or secret handling | `references/go-baseline.md#configuration` |
| Ordinary Go errors, context, concurrency, tests, security, style, layout, or packages | `references/go-baseline.md` |
| Version or pre-1.27 idiom question | `references/go-baseline.md` |

Load the Cobra reference first. Add the baseline only when the task crosses into
general Go rules, configuration, security, or testing. Read named sections, not
whole files.

## Hard rules

### Cobra

- `main` is thin: build the root, execute it with a signal-aware context, print
  the error once, and choose the exit code. Never call `os.Exit` below `main`.
- Use `RunE`, not `Run`, and execute with `ExecuteContext(ctx)` so
  `cmd.Context()` carries cancellation. Use `ExecuteC` or `ExecuteContextC` when
  a test needs the failing command.
- Set `SilenceUsage: true` so a runtime failure does not print help. The root's
  field also silences its children, so to show usage for a malformed command,
  print it from `main` for a classified usage error. Set `SilenceErrors: true`
  when `main` prints, so the error appears once.
- Validate positionals with `Args`; do not parse `os.Args` or print usage by
  hand. Put the shape in `Use` (`Use: "copy SRC DST"` with
  `Args: cobra.ExactArgs(2)`).
- `Flags()` is local; `PersistentFlags()` is inherited by children. Declare
  required and conflicting flags with annotations, and use
  `Flags().Changed`, not an empty string, to tell "omitted" from "set".
- Bind typed values once with `StringVar`, `DurationVar`, `IntVar`, or
  `BoolVar`; do not re-read a flag with `GetString` in several places.
- Write through `cmd.OutOrStdout()`/`cmd.ErrOrStderr()`, or an injected
  `io.Writer`; never print to process globals from inside a command.
- A constructor per command keeps `Use`, flags, and `RunE` together and makes
  each testable. Shared settings belong on the root; shared setup belongs in
  `PersistentPreRunE`. `MarkFlagRequired` returns an error only when a flag name
  is misspelled; surface it at startup.
- One command per user action. A single-operation tool does not need a tree.
- `--help`, `-h`, completion, and `--version` are generated; write `Use`,
  `Short`, `Long`, and `Example` content instead of hand-rolling them. Link the
  version to the build, not a literal in the command file.
- Use the build info or a build-time variable for version; keep exit codes
  documented once in `main`.

### Go floor

- Errors are wrapped with `%w` and inspected with `errors.Is`/`errors.AsType`.
  Do not panic for expected failures; return errors to `main`.
- `context.Context` is the first parameter, named `ctx`, and is not stored in a
  struct. Pass `cmd.Context()` into the work function.
- Validate configuration and flags explicitly; document precedence as flags over
  environment over file over defaults. Secrets stay out of the repository and
  are redacted in output. A missing optional config file is accepted; a
  malformed one is an error.
- Prefer the standard library when it fits. If it does not, use a well-reputed,
  maintained package at the latest stable release compatible with Go 1.27.x.
  Do not hand-roll CLI parsing, config loading, or completion when Cobra/Viper
  already do it; do not add a dependency for a trivial helper either.
- Never place secrets, tokens, personal data, or private URLs in a skill,
  example, or commit. Use `<redacted>` in examples.
- Security, tests, concurrency, configuration, and layout details are in
  `references/go-baseline.md`.

## Top Cobra mistakes to avoid

| Do not write | Write |
| --- | --- |
| `Run:` with `os.Exit(1)` inside | `RunE` returning a wrapped error; `main` sets the exit code |
| `fmt.Println(result)` inside a command | Write to `cmd.OutOrStdout()` or an injected `io.Writer` |
| Reading `os.Args` or global `flag.CommandLine` | Typed `Flags().StringVar`/`DurationVar` on the owning command |
| Leaving `SilenceUsage` false | `SilenceUsage: true`; print usage from `main` for a usage error |
| Tests that set `os.Args` or assert exact help output | `SetArgs` plus `SetOut`/`SetErr` and `ExecuteC`/`ExecuteContext` |

## Workflow

1. Read `go.mod` and confirm Go 1.27.x and the Cobra version.
2. Read `references/cobra/index.md` and any routed baseline section.
3. Match the existing command construction, flag binding, output writers, and
   test style.
4. Write the smallest correct change. Keep leaf commands thin: validate args
   and flags, build a request or options struct, call a testable function with
   `cmd.Context()` and injected writers, return the error.
5. Run the verification commands below.
6. Self-review with the checklist in `references/cobra/index.md` and the Go
   baseline rules; fix real findings, not style preferences.
7. Report what changed, what was run, and the observed output.

## Verify

```bash
gofmt -l .
go vet ./...
go build ./...
go test ./...
go test -race ./...   # when the change touches goroutines, channels, or shared state
```

For CLI tests, build a fresh tree per test, inject args with `SetArgs`, inject
writers with `SetOut`/`SetErr`, and execute with `ExecuteContext` or `ExecuteC`.
Assert exit behavior, error text, and output through the injected writers; never
call `os.Exit` in code under test. Never claim a command passed without its
output. If a command does not exist in the repository, say the check was manual.

## Red flags

- "I'll call `os.Exit` inside the command to stop early."
- "I'll print the result directly; tests can capture stdout."
- "I'll read `os.Args` because Cobra parsing is awkward here."
- "I'll check required flags by hand with empty-string comparisons."
- "I'll hand-roll completion or a help command."
- "I'll add Cobra alongside the repo's existing `flag` CLI."
- "I'll log the full config struct to debug startup."
- "I'll store the command context in a package variable."

## Sources

- [Cobra documentation](https://cobra.dev/docs/)
- [Cobra package](https://pkg.go.dev/github.com/spf13/cobra)
- [Cobra repository](https://github.com/spf13/cobra)
- [Cobra v1.10.2 release](https://github.com/spf13/cobra/releases/tag/v1.10.2)
- [Viper package](https://pkg.go.dev/github.com/spf13/viper)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
