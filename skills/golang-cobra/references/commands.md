# Cobra commands and architecture

## Read this when

Designing, building, refactoring, or reviewing a Cobra command tree: package layout, command factories, subcommands,
groups, aliases, hooks, context propagation, version output, errors, exit codes, or deprecation lifecycle.

**Version:** Go 1.27.x only. Cobra v1.10.2 (published 2025-12-04 UTC; verified 2026-12-26). Repository conventions win;
rules are defaults for new code.

## Hard rules

- Build commands with constructors (`NewRootCmd`, `NewXxxCmd`). No package-level `*cobra.Command`, flags, or
  `*viper.Viper`.
- Domain packages must not import Cobra or Viper; pass typed configuration and `context.Context` across the boundary.
- `main` wires the signal context, runs `run()`, calls `stop()`, then `os.Exit(code)`; `run() int` owns defers,
  `ExecuteContext`, error output, and exit code. Never call `os.Exit` in a command or library.
- Use `RunE`; return errors. One `ExecuteContext(ctx)` path; tests call a fresh `NewRootCmd`.
- Subcommands, not mode flags. Keep tree depth shallow; follow repo exit-code conventions.

## Command-first architecture

A CLI routes commands; domain packages stay unaware of Cobra. `main.go` is a minimal shim:

```go
// main.go
func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	code := run(ctx, os.Args[1:], os.Stdout, os.Stderr, cmd.Deps{})
	stop()
	os.Exit(code)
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
	if err := ctx.Err(); err != nil { // signal arrived while RunE ignored ctx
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

- Constructors keep `Use`, flags, and `RunE` together and let tests build fresh trees; constructor errors surface
  misspelled flag annotations.
- A single-binary CLI keeps `main.go` at module root and commands in bare `cmd/`; domain logic stays in sibling
  packages. Large apps may use feature packages exposing `NewCommand() *cobra.Command`.
- Shared setup belongs on root `PersistentPreRunE`; avoid package-level flags and `init()` registration (leaks test
  state, blocks DI).

## Command tree

- CLI grammar (subcommands over mode flags, positional targets, `--`, few verbs) is owned by `cli-ux.md`; align Cobra
  command definitions with it.
- Use `AddGroup`/`GroupID` at ~8–10+ commands or natural categories for scannable help.
- `Aliases []string` is for familiar shorthand or compatible renames only; hidden commands are internal/debug helpers;
  deprecated commands announce a replacement and stay out of help/completion. Check name collisions with
  `root.Find([]string{name})`. Use `SuggestFor`, `SuggestionsMinimumDistance`, `DisableSuggestions`, and
  `EnablePrefixMatching` to match suggestion UX; `TraverseChildren` lets parent flags parse before child execution.

## Hooks and context

- `PersistentPreRunE` runs after flag/arg parsing and before `RunE`; use it for shared setup. A child's own
  `PersistentPreRunE` shadows the parent's persistent hook by default (call the parent or set
  `cobra.EnableTraverseRunHooks = true`); `PreRunE` always runs after the persistent hook. `Args` validation runs before
  hooks; required-flag and flag-group validation runs after `PersistentPreRunE`/`PreRunE`, so do not assume required
  flags exist inside hooks.
- `--help`, flag parse errors, and `Args` errors skip `RunE`, command hooks, and required-flag/group validation; do not
  rely on hooks for help-time validation.
- Propagate cancellation/deadlines/tracing: call `ExecuteContext(ctx)` with `signal.NotifyContext` in `run`; pass
  `cmd.Context()` downstream; never store context in a struct. Use `ExecuteContextC(ctx)` when tests need both the
  failing command and the command context.
- Tracing: start spans from `cmd.Context()` in `RunE`, pass context downstream, record errors/status, and return the
  original error.

## Version

- Prefer Cobra's built-in `root.Version` so `--version` is generated; customize with `SetVersionTemplate`. Link it to
  build metadata, not a literal:

```go
var version, commit, date = "dev", "none", "unknown"

func NewRootCmd() *cobra.Command {
	return &cobra.Command{Use: "app",
		Version: fmt.Sprintf("%s (commit:%s %s)", version, commit, date)}
}
```

- Stamp values with `go build -ldflags "-X 'module/cmd.version=...'"`. Add a `version` subcommand only for structured
  output (`version --json`), printed via `cmd.OutOrStdout()`. Make version, commit, and platform queryable.

## Errors and exit codes

- `RunE` returns errors; `main` prints once. Wrap with context (`%w`) and inspect with `errors.Is` or `errors.AsType[T]`
  (Go 1.26+, available on the Go 1.27 floor), never string matching.
- Set `SilenceUsage: true` and `SilenceErrors: true` on root when `run` prints. Print usage for malformed commands if
  desired, but keep runtime errors short.
- Follow the exit-code contract in `cli-ux.md` (`0` success, `1` runtime, `2` usage/flag, `3` auth, `4` not found, `5`
  conflict/precondition; signals `130`/`143`). `signal.NotifyContext` collapses signals, so map `context.Canceled` to
  `130` (or use explicit channels for `128+N`); check `ctx.Err()` after `ExecuteContext`.
- Classify Cobra flag errors as usage errors via `SetFlagErrorFunc` and return typed `Args` errors so usage mistakes do
  not fall through to exit `1`. Customize `SetHelpFunc`/`SetUsageFunc` only when repository style requires.
- Cancellation exits promptly with cleanup; call `stop()` before `os.Exit` in `main` and let `run` complete its own
  cleanup. Never rely on `defer` in `main` across `os.Exit`.
- Machine mode (`--json`) writes a stable error envelope to stderr; stdout stays empty. See `cli-ux.md`.

## Deprecation lifecycle

- Renaming a flag/command breaks scripts, CI, completions, and agent habits. Add aliases/old flags, announce a dated
  migration, and keep old surface for at least one minor release before removal in the next major.
- `cmd.Flags().MarkDeprecated("old", "use --new")` must name the replacement; a bare “deprecated” message is a bug. Same
  for `Command.Deprecated`. Never remove in the same release that introduced the deprecation. Use
  `cmd.Flags().MarkShorthandDeprecated(...)` when only a shorthand changes.

## Common mistakes

| Do not write                                        | Write                                                       |
| --------------------------------------------------- | ----------------------------------------------------------- |
| Package-level `var rootCmd` + `init()` registration | `NewRootCmd()` constructors; explicit `AddCommand`          |
| `os.Exit(1)` inside a command or `Run`              | Return error from `RunE`; `run() int`; `main` exits once    |
| `fmt.Println`/`fmt.Printf` in commands              | `cmd.OutOrStdout()`/`cmd.ErrOrStderr()` or injected writers |
| `log.Fatal` or `panic` for user errors              | Return wrapped error; handle exit code in `run`             |

## Checklist

- [ ] No package-level commands/flags/Viper; constructors build every command.
- [ ] Domain packages do not import Cobra or Viper.
- [ ] `main` runs, calls `stop()`, then `os.Exit(code)`; `run` handles signal context, defers, `ExecuteContext`, error
      output, and exit code.
- [ ] `RunE` used; `SilenceUsage`/`SilenceErrors` set deliberately; error classification maps to documented exit codes.
- [ ] Context passes into work and spans; child hook replacement handled.
- [ ] Groups/aliases/hidden/deprecated commands are deliberate and tested.
- [ ] Version is injected at build time and queryable; no stale literal.

## Related references

- Read `flags.md` for flag binding, validation, and error classification.
- Read `testing.md` for constructor-based tests and the `run` boundary.

## Sources

- [Cobra package](https://pkg.go.dev/github.com/spf13/cobra)
- [Working with Commands](https://cobra.dev/docs/how-to-guides/working-with-commands/)
- [Context and Tracing](https://cobra.dev/docs/how-to-guides/context-and-tracing/)
- [spf13/go-skills cobra-viper](https://github.com/spf13/go-skills/blob/main/cobra-viper/SKILL.md)
