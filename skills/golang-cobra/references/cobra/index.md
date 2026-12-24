# Cobra CLI

## Read this when

Building or changing a Cobra command tree: subcommands, `RunE`, flags,
positional args, help, completion, version, exit codes, or CLI tests.
Configuration precedence and validation are in `../go-baseline.md#configuration`; ordinary
Go style is in `../go-baseline.md#style-and-design`.

**Version:** Go 1.27.x only. Cobra v1.10.2, verified against `pkg.go.dev` and the
Cobra repository on 2026-11-25.

## Hard rules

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
  hand.
- `Flags()` is local; `PersistentFlags()` is inherited by children. Declare
  required and conflicting flags, and use `Flags().Changed`, not an empty
  string, to tell "omitted" from "set".
- Write through `cmd.OutOrStdout()`/`cmd.ErrOrStderr()`, or an injected
  `io.Writer`; never print to process globals from inside a command.
- One command per user action. A single-operation tool does not need a tree.

## Command tree

`main` owns the context, the error output, and the exit code:

```go
// cmd/app/main.go
func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	root, err := newRootCommand()
	if err != nil {
		fmt.Fprintln(os.Stderr, "app:", err)
		os.Exit(2)
	}
	if err := root.ExecuteContext(ctx); err != nil {
		fmt.Fprintln(os.Stderr, "app:", err)
		os.Exit(1)
	}
}
```

The root holds shared state; the leaf validates its arguments and does one
thing:

```go
// cmd/app/root.go
func newRootCommand() (*cobra.Command, error) {
	root := &cobra.Command{
		Use:           "app",
		Short:         "Move files to a destination",
		SilenceUsage:  true,
		SilenceErrors: true,
	}
	root.PersistentFlags().String("config", "", "config file")

	push, err := newPushCommand()
	if err != nil {
		return nil, err
	}
	root.AddCommand(push)
	return root, nil
}

func newPushCommand() (*cobra.Command, error) {
	var dest string
	cmd := &cobra.Command{
		Use:   "push SOURCE",
		Short: "Push one file",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			return push(cmd.Context(), cmd.OutOrStdout(), args[0], dest)
		},
	}
	cmd.Flags().StringVar(&dest, "dest", "", "destination")
	if err := cmd.MarkFlagRequired("dest"); err != nil {
		return nil, fmt.Errorf("mark dest required: %w", err)
	}
	return cmd, nil
}
```

- A constructor per command keeps `Use`, flags, and `RunE` together and makes
  each testable. The `error` from `MarkFlagRequired` means a flag name is
  misspelled; surface it at startup.
- Add a command group only for distinct user verbs. Shared setup belongs in
  `PersistentPreRunE`; shared settings belong on the root.

## Flags

- Bind typed values once with `StringVar`, `DurationVar`, `IntVar`, or
  `BoolVar`; do not re-read a flag with `GetString` in several places.
- Local flags describe this command (`Flags()`). Persistent flags apply to the
  command and every child (`PersistentFlags()`); inherited flags are visible as
  `InheritedFlags()`.
- A required flag is an annotation checked at execute time:
  `cmd.MarkFlagRequired("addr")` or `cmd.MarkPersistentFlagRequired("config")`.
  `MarkFlagsMutuallyExclusive`, `MarkFlagsRequiredTogether`, and
  `MarkFlagsOneRequired` declare conflict rules instead of hand checks.
- `cmd.Flags().Changed("addr")` separates "the user set it" from "the default
  applied". A config loader needs that distinction; the precedence order itself
  lives in `../go-baseline.md#configuration`.

## Args

- Use `cobra.NoArgs`, `ExactArgs(n)`, `MinimumNArgs(n)`, `MaximumNArgs(n)`,
  `RangeArgs(min, max)`, `ArbitraryArgs`, `OnlyValidArgs`, or `MatchAll`; put
  the shape in `Use` (`Use: "copy SRC DST"` with `Args: cobra.ExactArgs(2)`).
- An args error returns before `RunE`. `SilenceUsage` also suppresses Cobra's
  usage line for it, so print usage from `main` for a classified usage error;
  never duplicate the check inside `RunE`.

## Output and exit codes

- `cmd.OutOrStdout()`, `cmd.ErrOrStderr()`, and `cmd.InOrStdin()` honor
  `SetOut`, `SetErr`, and `SetIn`; they are the seam for tests and embedders.
  Pass those writers into the work function and keep `RunE` a thin adapter.
- Cobra does not choose an exit code; `main` does: `0` for success, non-zero
  for a returned error, and `2` for a usage error if you classify one. Document
  the convention once.
- With `SilenceErrors`, `main` is the only place an error is printed; with
  `SilenceUsage`, a failed request does not dump a wall of help text. Return a
  wrapped error with context so the message is a real diagnostic.

## Help, completion, and version

- `--help` and `-h` are added automatically. `Use`, `Short`, `Long`, and
  `Example` are the content; do not hand-roll a help command.
- When the root has subcommands, Cobra adds a default `completion` command for
  bash, zsh, fish, and PowerShell. Disable it with
  `CompletionOptions.DisableDefaultCmd`; hide it with `HiddenDefaultCmd`.
- Set `root.Version` to enable `--version` and style it with
  `SetVersionTemplate`. Link the version to the build, not a literal in the
  command file.

## Tests

Build a fresh tree per test, inject args and writers, then execute:

```go
func TestPushRejectsExtraArgs(t *testing.T) {
	root, err := newRootCommand()
	if err != nil {
		t.Fatal(err)
	}
	root.SetArgs([]string{"push", "a", "b"})
	root.SetOut(io.Discard)
	root.SetErr(io.Discard)

	if err := root.ExecuteContext(context.Background()); err == nil {
		t.Fatal("want a positional-args error")
	}
}
```

- Call `SetArgs` before execute; otherwise Cobra reads `os.Args[1:]`. Capture
  output with `SetOut`/`SetErr` and assert a substring, not exact help text.
- `ExecuteC` returns the command that failed; `ExecuteContextC` adds the
  context. Use them when the test needs to know which command ran.
- Test a canceled context through `ExecuteContext`; assert the command stops and
  returns the cancellation. Never call `os.Exit` in code under test.

## Bad to good

| Do not write | Write |
| --- | --- |
| `Run:` with `os.Exit(1)` inside | `RunE` returning a wrapped error; `main` sets the exit code |
| `fmt.Println(result)` inside a command | Write to `cmd.OutOrStdout()` or an injected `io.Writer` |
| Reading `os.Args` or the global `flag.CommandLine` | Typed `Flags().StringVar`/`DurationVar` on the owning command |
| Leaving `SilenceUsage` false, so a failed request prints help | `SilenceUsage: true`; print usage from `main` for a usage error |
| Tests that set `os.Args` or assert exact help output | `SetArgs` plus `SetOut`/`SetErr` and `ExecuteC`/`ExecuteContext` |

## Checklist

- [ ] `main` builds the root, uses `ExecuteContext`, prints once, and returns an
      exit code.
- [ ] Every working command uses `RunE`; `SilenceUsage` is set, and
      `SilenceErrors` is set when `main` prints.
- [ ] Flags are typed, bound once, and placed deliberately as local or
      persistent; required and conflicting flags are annotations.
- [ ] `Args` validates positionals and `Use` shows the expected shape.
- [ ] Output goes through injected writers; help, completion, and `--version`
      are generated.
- [ ] Tests use `SetArgs` with `ExecuteC`/`ExecuteContext` and assert error and
      output; no `os.Exit` or global flag parsing below `main`.

## Sources

- [Cobra documentation](https://cobra.dev/docs/)
- [Cobra package](https://pkg.go.dev/github.com/spf13/cobra)
- [Cobra repository](https://github.com/spf13/cobra)
- [Cobra v1.10.2 release](https://github.com/spf13/cobra/releases/tag/v1.10.2)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [`os/signal` package](https://pkg.go.dev/os/signal)
