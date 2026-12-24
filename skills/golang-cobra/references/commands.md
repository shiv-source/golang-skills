# Cobra commands and architecture

## Read this when

Designing, building, refactoring, or reviewing a Cobra command tree: package
layout, command factories, subcommands, groups, aliases, hooks, context
propagation, version output, errors, exit codes, or deprecation lifecycle.

**Version:** Go 1.27.x only. Cobra v1.10.2, verified 2026-12-24. Repository
conventions win; rules are defaults for new code.

## Hard rules

- Build commands with constructors (`NewRootCmd`, `NewXxxCmd`). No package-level
  `*cobra.Command`, flags, or `*viper.Viper`.
- Domain packages must not import Cobra or Viper; pass typed configuration and
  `context.Context` across the boundary.
- `main` only calls `os.Exit(run())`; `run() int` owns signal context, defers,
  `ExecuteContext`, error output, and exit code. Never call `os.Exit` in a
  command or library.
- Use `RunE`; return errors. One `ExecuteContext(ctx)` path; tests call a fresh
  `NewRootCmd`.
- Subcommands, not mode flags. Keep tree depth shallow; group when a CLI has
  many commands. Follow existing repo conventions for exit codes.

## Command-first architecture

A CLI routes commands; domain packages stay unaware of Cobra. `main.go` is a
minimal shim:

```go
// main.go
func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	os.Exit(run(ctx, os.Args[1:], os.Stdout, os.Stderr, cmd.Deps{}))
}

// Testable boundary: inject context, args, writers, and dependencies.
func run(ctx context.Context, args []string, stdout, stderr io.Writer, deps cmd.Deps) int {
	root, err := cmd.NewRootCmd(deps)
	if err != nil {
		fmt.Fprintln(stderr, "app:", err)
		return 2
	}
	root.SetArgs(args)
	root.SetOut(stdout)
	root.SetErr(stderr)
	if err := root.ExecuteContext(ctx); err != nil {
		fmt.Fprintln(stderr, "app:", err)
		return exitCode(err)
	}
	return 0
}
```

```go
// cmd/root.go — constructor per command keeps flags, args, and RunE testable
func NewRootCmd(deps Deps) (*cobra.Command, error) {
	root := &cobra.Command{Use: "app", Short: "Manage projects",
		SilenceUsage: true, SilenceErrors: true}
	root.PersistentFlags().String("config", "", "config file path")
	serve, err := NewServeCmd(deps)
	if err != nil {
		return nil, err
	}
	root.AddCommand(serve)
	return root, nil
}

func NewServeCmd(deps Deps) (*cobra.Command, error) {
	var addr string
	cmd := &cobra.Command{Use: "serve", Short: "Run the HTTP server",
		RunE: func(cmd *cobra.Command, args []string) error {
			return deps.API.Serve(cmd.Context(), cmd.OutOrStdout(), addr)
		}}
	cmd.Flags().StringVar(&addr, "addr", ":8080", "listen address")
	return cmd, nil
}
```

- Constructors keep `Use`, flags, and `RunE` together and let tests build fresh
  trees; constructor errors surface misspelled flag annotations.
- A single-binary CLI keeps `main.go` at module root and commands in bare
  `cmd/`; domain logic stays in sibling packages. Large apps may use feature
  packages exposing `NewCommand() *cobra.Command`.
- Shared setup (config, auth, logger) belongs on root `PersistentPreRunE`; avoid
  package-level flags and `init()` registration (leaks test state, blocks DI).

## Command tree

- One command per action; reuse verbs across nouns (`project list`,
  `project create`); few verbs, many nouns.
- Target is positional; options are named flags. Never make positional meaning
  depend on an earlier positional; honor `--` so data starting with `-` is not
  parsed as a flag.
- Use subcommands instead of mode flags (`app deploy rollback 3`, not
  `app deploy --rollback --to-version 3`); split mutually exclusive actions
  into separate commands.
- Use `AddGroup(&cobra.Group{ID, Title})` and `GroupID` at ~8–10+ commands or
  natural categories so help stays scannable without changing routing.
- `Aliases []string` is for familiar shorthand or backwards-compatible renames
  only; hidden commands are for internal/debug helpers; deprecated commands
  announce a replacement and stay out of help/completion. Check name collisions
  before adding dynamic commands with `root.Find([]string{name})`, as `gh` does.

## Hooks and context

- `PersistentPreRunE` runs after flags/args parse and before subcommand `RunE`;
  use it for shared setup. A child's `PersistentPreRunE`/`PreRunE` replaces the
  parent hook by default: call the parent explicitly or set
  `cobra.EnableTraverseRunHooks = true` deliberately (Cobra 1.8+).
- `--help` and flag/arg errors do not run the command's `RunE`;
  `PersistentPreRunE` is not guaranteed for help output. Do not rely on hooks
  for validation that must run on `--help`.
- Context carries cancellation, deadlines, and tracing: call
  `ExecuteContext(ctx)` with `signal.NotifyContext` in `run`, pass `cmd.Context()`
  into every work function, never store `context.Context` in a struct. Use
  `ExecuteContextC(ctx)` in tests when you need both failing command and context.
- For tracing, start spans from `cmd.Context()` in `RunE` (or a wrapper), pass
  returned context downstream, record errors and set span status, then return
  the original error.

## Version

- Prefer Cobra's built-in `root.Version` so `--version` is generated; customize
  with `SetVersionTemplate`. Link it to build metadata, not a literal:

```go
var version, commit, date = "dev", "none", "unknown"

func NewRootCmd() *cobra.Command {
	return &cobra.Command{
		Use:     "app",
		Version: fmt.Sprintf("%s (commit:%s %s)", version, commit, date),
	}
}
```

- Stamp values with `-ldflags -X 'module/cmd.version=...'`. Add a `version`
  subcommand only for structured output (`version --json`), printed via
  `cmd.OutOrStdout()`. Make version, commit, and platform queryable.

## Errors and exit codes

- `RunE` returns errors; `main` prints once. Wrap with context (`%w`) and inspect
  with `errors.Is` or Go 1.27 `errors.AsType[T]`, never string matching.
- Set `SilenceUsage: true` and `SilenceErrors: true` on root when `run` prints.
  Print usage for malformed commands if desired, but keep runtime errors short.
- Define one documented error-kind → exit-code table for text and machine
  output. Common contract: `0` success, `1` runtime failure, `2` usage/flag,
  `3` authentication/permission, `4` not found, `5` conflict/precondition;
  `128+N` for signals (`130` = SIGINT). Follow existing repo conventions.
- Classify Cobra flag errors as usage errors via `SetFlagErrorFunc`; wrap `Args`
  errors or typed error kinds so unknown flags do not fall through to exit `1`.
  Customize `SetHelpFunc`/`SetUsageFunc` only when repository style requires.
- Cancellation exits promptly with `130` and cleanup; `os.Exit` in `main` after
  `run` returned ensures signal-stop/telemetry/flush defers ran.
- Machine mode (`--json`) writes a stable error envelope to stderr; stdout stays
  empty. See `cli-ux.md`.

## Deprecation lifecycle

- Renaming a flag/command breaks scripts, CI, completions, and agent habits.
  Add aliases/old flags, announce a dated migration, and keep old surface for at
  least one minor release before removal in the next major.
- `MarkDeprecated("old", "use --new")` must name the replacement; a bare
  “deprecated” message is a bug. Same for `Command.Deprecated`. Never remove in
  the same release that introduced the deprecation. Use
  `MarkShorthandDeprecated` when only a shorthand changes.

## Bad to good

| Do not write | Write |
| --- | --- |
| Package-level `var rootCmd` + `init()` registration | `NewRootCmd()` constructors; explicit `AddCommand` |
| `os.Exit(1)` inside a command or `Run` | Return error from `RunE`; `run() int`; `main` exits once |
| `fmt.Println`/`fmt.Printf` in commands | `cmd.OutOrStdout()`/`cmd.ErrOrStderr()` or injected writers |
| Two entry points (`Execute()` wrapper and test path) | One `ExecuteContext` path; tests call `NewRootCmd()` |
| `log.Fatal` or `panic` for user errors | Return wrapped error; handle exit code in `run` |

## Checklist

- [ ] No package-level commands/flags/Viper; constructors build every command.
- [ ] Domain packages do not import Cobra or Viper.
- [ ] `main` calls `os.Exit(run())`; `run` handles signal context, defers,
  `ExecuteContext`, error output, and exit code.
- [ ] `RunE` used; `SilenceUsage`/`SilenceErrors` set deliberately; error
  classification maps to documented exit codes.
- [ ] Context passes into work and spans; child hook replacement handled.
- [ ] Groups/aliases/hidden/deprecated commands are deliberate and tested.
- [ ] Version is injected at build time and queryable; no stale literal.

## Sources

- [Cobra package](https://pkg.go.dev/github.com/spf13/cobra)
- [Working with Commands](https://cobra.dev/docs/how-to-guides/working-with-commands/)
- [Context and Tracing](https://cobra.dev/docs/how-to-guides/context-and-tracing/)
- [spf13/go-skills cobra-viper](https://github.com/spf13/go-skills/blob/main/cobra-viper/SKILL.md)
- [GitHub CLI root](https://github.com/cli/cli/blob/trunk/pkg/cmd/root/root.go)
