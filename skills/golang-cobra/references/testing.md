# Cobra testing

## Read this when

Writing or reviewing tests for a Cobra command tree, flags/args validation, config precedence, output, cancellation,
exit codes, generated docs, or completion without spawning the compiled binary.

**Version:** Go 1.27.x only. Cobra v1.10.2 (published 2025-12-03 UTC; verified 2026-12-26). Follow existing repository
test style; generic Go testing rules live in the `golang` skill's testing guide.

## Hard rules

- Test commands in memory with a fresh command tree from factories; never rely on package-level commands, `os.Args`, or
  `viper.Reset()` as the normal path.
- Execute through the root with `SetArgs`, `SetOut`, `SetErr`, and `ExecuteContext(t.Context())` (or `ExecuteContextC`
  when you need the failing command plus context). Do not compile/spawn the binary for unit tests.
- Commands must write only through `cmd.OutOrStdout()`/`cmd.ErrOrStderr()` so tests can capture output; assert behavior,
  not exact help formatting.
- Use `t.Setenv` for environment variables and fresh temp dirs for files; never mutate global environment/flags.
- Test errors, cancellation, and exit-code mapping at the testable `run(ctx, args, stdout, stderr, deps) int` boundary;
  never call `os.Exit` from code under test.

## In-memory command tests

Build a fresh tree per test (or per table case), inject args and output writers, then execute:

```go
func execute(t *testing.T, deps Deps, args ...string) (stdout, stderr string, err error) {
	t.Helper()
	root, err := NewRootCmd(deps)
	if err != nil {
		t.Fatal(err)
	}
	var out, errOut bytes.Buffer
	root.SetOut(&out)
	root.SetErr(&errOut)
	root.SetArgs(args)
	err = root.ExecuteContext(t.Context())
	return out.String(), errOut.String(), err
}

func TestPushRejectsExtraArgs(t *testing.T) {
	_, _, err := execute(t, Deps{}, "push", "a", "b")
	if err == nil {
		t.Fatal("want positional-args error")
	}
}
```

- `SetArgs` is mandatory before executing: without it Cobra falls back to `os.Args[1:]`. Build the full CLI invocation
  (subcommand included) through the root so flag parsing, `PersistentPreRunE`, and `Args` validation take the real path.
- Use table tests with named cases; set up isolated temp files with `t.TempDir()` and env with `t.Setenv`. `t.Parallel`
  is safe when each case builds its own tree and does not share env, files, or Cobra package globals (such as
  `EnableTraverseRunHooks`, `EnablePrefixMatching`); `t.Setenv` blocks parallel use, so structure env cases separately.
- `ExecuteC` returns the command that failed; `ExecuteContextC(ctx)` also sets the command context. Use them when the
  test needs to know which subcommand ran or pass a cancellable context. `ExecuteContext(t.Context())` is the default.
- Use `root.SetOut`/`SetErr` buffers; also set `SetIn` for stdin prompts. Assert substrings/decoded JSON/structured
  fields, not verbatim help/usage text.

## Dependencies and fakes

- Inject dependencies through constructors (`NewRootCmd(deps)` or a factory/IOStreams struct); use small consumer-side
  interfaces and fakes for clients, storage, clocks, and prompts. Keep Cobra/Viper wiring in `cmd/` and domain packages
  free of them.
- Test command logic through exported functions with plain Go types, then test the thin command adapter separately.
  Avoid `os/exec` integration tests unless testing real process behavior (signals, exit codes, binary build).
- If legacy code forces a package-level Viper singleton, call `viper.Reset()` between tests; for new code prefer a
  per-test `viper.New()`.
- Test config precedence by constructing the tree with a temp config file and env using `t.Setenv`, then asserting
  resolved typed config. Do not read the user's real home config.
- For secrets, inject a fake reader/credential store; assert tokens are never present in captured stdout/stderr/errors
  and never logged.

## Assertions and coverage

- Assert `cmd.Context()` cancellation: cancel the context passed to `ExecuteContext`, verify the command returns
  promptly and returns the context error. Test a canceled context through `run` and assert the mapped code (`130` by
  convention); document SIGTERM policy. Never sleep for synchronization; use channels/`testing/synctest` where
  appropriate.
- Test flag/arg failures (unknown flag, missing required flag, mutually exclusive flags, extra positionals) and assert
  they are classified as usage errors (`2` by convention) at the `run`/exit-mapping layer.
- Test `run()`/exit-code mapping directly without `os.Exit` or mutating `os.Args`/`os.Stderr`: prefer
  `run(ctx, args, stdout, stderr, deps) int` and assert the returned code and captured stderr. If you test the binary,
  use a subprocess helper explicitly.
- Cover completion functions with table cases plus a smoke test that generates bash/zsh/fish/PowerShell scripts into
  buffers. Cover `cobra/doc` generator output for stable filenames/front matter and fail on drift.
- Keep output assertions robust: decode JSON and compare fields rather than whitespace; assert substrings for human
  text. No network/database access in unit tests.

## Common mistakes

| Do not write                                                      | Write                                                                |
| ----------------------------------------------------------------- | -------------------------------------------------------------------- |
| `os.Args = []string{...}` in a test                               | `root.SetArgs([]string{...})`                                        |
| Execute a package-level subcommand directly                       | Fresh `NewRootCmd(deps)` + execute through root with subcommand args |
| `exec.Command` for every unit test                                | In-memory command/tests with injected fakes                          |
| `gl := root.Flags().Lookup(...); ...` assumed shared across tests | Fresh tree per test; no shared flag state                            |
| `time.Sleep` to wait for command goroutine                        | Context cancellation + channel/`testing/synctest`                    |
| Assert exact full `--help` output                                 | Assert behavior/output fields; smoke-test help contains key text     |

## Checklist

- [ ] Fresh factory tree per test/table case; no global command/flag/Viper state.
- [ ] `SetArgs`, `SetOut`/`SetErr`/`SetIn`, `ExecuteContext(t.Context())` used; `ExecuteC`/`ExecuteContextC` where
      failing command/context is needed.
- [ ] Config/env/file cases isolated with `t.Setenv`/`t.TempDir`; no real user config or network.
- [ ] Usage errors, required/conflicting flags, cancellation, exit-code mapping covered.
- [ ] Completion and doc generators smoke-tested with buffers; no `os.Exit` in tests/code under test.

## Related references

- Read `commands.md` for factories and the `run` boundary.
- Read `viper-config.md` for flag/config precedence and test isolation.

## Sources

- [Cobra package documentation](https://pkg.go.dev/github.com/spf13/cobra)
- [Working with Commands](https://cobra.dev/docs/how-to-guides/working-with-commands/)
- [spf13/go-skills cobra-viper](https://github.com/spf13/go-skills/blob/main/cobra-viper/SKILL.md)
- [GitHub CLI root command](https://github.com/cli/cli/blob/trunk/pkg/cmd/root/root.go)
- [DEV: Testing Cobra CLI Apps in Go — A DI Approach (2026-03-23)](https://dev.to/jonesrussell/testing-cobra-cli-apps-in-go-a-di-approach-162e)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
