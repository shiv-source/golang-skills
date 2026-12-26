# Cobra help and shell completion

## Read this when

Adding or reviewing command help text, usage, help topics, groups, command/flag/positional completion, shell scripts,
active help, or a completion command for a Cobra CLI.

**Version:** Go 1.27.x only. Cobra v1.10.2 (published 2025-12-03 UTC; verified 2026-12-26). Completion behavior differs
across versions: since v1.9 a single-command root handles `completion` when invoked/completed but lists it only with
subcommands; v1.10 adds per-command default directives (`CompletionOptions.SetDefaultShellCompDirective`) and propagates
command context to help callbacks (`SetHelpFunc` still takes `func(*cobra.Command, []string)`).

## Hard rules

- Help comes from the command tree (`Use`, `Short`, `Long`, `Example`, flags, groups). Do not hand-maintain a second
  flag list.
- Every command that does something should have `Short` and real `Example` invocations (prefer three: common,
  preview/modifier, scripted); completion cannot invent intent.
- Completion callbacks are read-only and fast. No writes, prompts, logging, or heavy network calls in completion paths.
- Bare invocation with no `Run` prints help and exits zero; requested help exits zero; unknown flags/args are usage
  errors mapped to exit `2` by the `run` wrapper.
- Use exact `cobra.Completion` types and `cobra.ShellCompDirective*` constants; `cobra.NoFileCompletions` is a helper
  function, not a directive constant.

## Help generated from the tree

- `Use` is the invocation grammar (`Use: "push SOURCE"`); `Short` is the one-line description shown in command lists;
  `Long` explains what/why for the command's own help; `Example` contains copyable invocations.
- Put three concrete examples in `Example`: the common path, a preview/modifier path, and a scripted/piped path.
  Example:

```go
cmd.Example = `  # copy one file
  app push report.md --dest ./out
  # preview the copy plan
  app push report.md --dest ./out --preview
  # scriptable output
  app push report.md --dest ./out --output json`
```

- `--help`/`-h` are generated at every level. Use `AddGroup` + `GroupID` and
  `SetHelpCommandGroupID`/`SetCompletionCommandGroupID` for scannable categories; additional help-topic commands
  (non-runnable, not hidden/deprecated, no real subcommands; `IsAdditionalHelpTopicCommand`) carry prose reference such
  as auth or config.
- Set `root.CompletionOptions.DisableDefaultCmd = true` to remove the default `completion` command; use
  `HiddenDefaultCmd = true` to keep it usable but hidden. Do not create your own completion command unless you need a
  different interface.
- Customize `SetHelpFunc`/`SetUsageFunc` only when the repository's style requires it; keep help exit status zero and
  route usage errors to stderr with exit `2`. Do not make help depend on network/config side effects. During execution,
  Cobra propagates the command context into the help path, so custom help funcs can read `cmd.Context()`; the
  `SetHelpFunc` signature remains `func(*cobra.Command, []string)`.
- End help with next steps: docs URL and how to report a bug (a single line).

## Completion

Cobra generates bash/zsh/fish/PowerShell completion. Since v1.9 a single-command root handles `completion` when
invoked/completed, but lists it in help only with subcommands. Users install scripts; never edit shell profiles.

- Command/positional completion: use `ValidArgs` for static choices or `ValidArgsFunction` for dynamic choices—set only
  one per command. `ValidArgs` is `[]cobra.Completion`; `ValidArgsFunction` has type `cobra.CompletionFunc` and returns
  `([]cobra.Completion, cobra.ShellCompDirective)`. `cobra.Completion` is a string alias:

```go
// Static choices: ValidArgs is []cobra.Completion.
cmd.ValidArgs = []cobra.Completion{"json", cobra.CompletionWithDesc("yaml", "YAML output")}
```

```go
// Dynamic choices: ValidArgsFunction has type cobra.CompletionFunc.
cmd.ValidArgsFunction = func(cmd *cobra.Command, args []string, toComplete string) ([]cobra.Completion, cobra.ShellCompDirective) {
	if len(args) > 0 {
		return nil, cobra.ShellCompDirectiveNoFileComp
	}
	names, err := client.Names(cmd.Context())
	if err != nil {
		return nil, cobra.ShellCompDirectiveError
	}
	return names, cobra.ShellCompDirectiveNoFileComp
}
```

- Flag completion: `cmd.RegisterFlagCompletionFunc(name, fn)` accepts a `cobra.CompletionFunc` and returns an error
  (missing/duplicate flag); surface that error from the constructor. Use
  `cobra.FixedCompletions([]cobra.Completion{"json", "yaml", "table"}, cobra.ShellCompDirectiveNoFileComp)` for simple
  sets and `cobra.CompletionWithDesc(choice, description)` for TAB-delimited descriptions. Set
  `cmd.ValidArgsFunction = cobra.NoFileCompletions` to disable file completion for arguments; the helper returns
  `nil, cobra.ShellCompDirectiveNoFileComp` and is not a directive constant.
- File/directory completions: `MarkFlagFilename("config", "yaml", "yml", "json")`, `MarkFlagDirname("out")`;
  `MarkPersistentFlagFilename`/`MarkPersistentFlagDirname` mark persistent flags. `MarkFlagCustom` adds a Bash-only
  annotation (`BashCompCustom`) ignored by other shells; the Cobra docs recommend `RegisterFlagCompletionFunc` for
  cross-shell completion.
- Directives: `ShellCompDirectiveError` (error; ignore completions), `ShellCompDirectiveNoSpace` (no trailing space),
  `ShellCompDirectiveNoFileComp` (no filesystem fallback), `ShellCompDirectiveFilterFileExt` (completions are file
  extension filters), `ShellCompDirectiveFilterDirs` (directory-only completion), `ShellCompDirectiveKeepOrder`
  (preserve order), and `ShellCompDirectiveDefault` (shell default). Use v1.10
  `CompletionOptions.SetDefaultShellCompDirective` when arguments are never files.
- ActiveHelp: `AppendActiveHelp`/`GetActiveHelpConfig` add hints that never complete values. Use
  `ShellCompDirectiveKeepOrder`, `ShellCompDirectiveFilterFileExt`, and `ShellCompDirectiveFilterDirs` only where shell
  semantics require them.
- Keep completion fast: short bounded context, cache if possible, no `os.Exit`/`log.Fatal`; never block on long network
  work.
- Completion only shows visible commands/flags; hidden/deprecated entries stay hidden by design. Test completion
  functions directly with table cases and call `cmd.GenBashCompletionV2`, `GenZshCompletion`, `GenFishCompletion`, or
  `GenPowerShellCompletionWithDesc` into a buffer to catch panics/regressions.

## Common mistakes

| Do not write                                                      | Write                                                                    |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Hand-written help flag listing stale flags                        | Help generated from the command tree                                     |
| Completion callbacks writing files, prompting, or looping network | Read-only bounded completion funcs with explicit directives              |
| `ShellCompDirectiveNoFileCompletions` or bare `FilterFileExt`     | `cobra.NoFileCompletions` helper; full `ShellCompDirectiveFilterFileExt` |
| Setting both `ValidArgs` and `ValidArgsFunction` on one command   | Choose one: static `[]cobra.Completion` or dynamic `CompletionFunc`      |
| Exact help-output assertions                                      | Assert behavior/output fields; smoke-test help contains key text         |
| Auto-appending `source <(...)` to shell rc files                  | Print the completion script/install instruction; user chooses            |

## Checklist

- [ ] Every command has `Use`, `Short`, `Long` where needed, and real `Example` invocations (common, preview/modifier,
      scripted).
- [ ] Help groups/help topics configured when command count warrants them; bare app/help exits 0, usage errors map to
      exit 2 via the `run` wrapper; custom help funcs respect context and exit status.
- [ ] `completion` command/options deliberate; completion funcs are fast, read-only, and use exact directives/helpers.
- [ ] `ValidArgs`/`ValidArgsFunction` exclusive; `ValidArgs` typed `[]cobra.Completion`; file/dir completion marked with
      `MarkFlagFilename`/`MarkFlagDirname`.
- [ ] Completion scripts generated into buffers for tests; no shell profile rewrites, no network in completion.

## Related references

- Read `commands.md` for command-tree metadata and hooks.
- Read `testing.md` for completion smoke tests.

## Sources

- [Cobra package documentation](https://pkg.go.dev/github.com/spf13/cobra)
- [Working with Commands](https://cobra.dev/docs/how-to-guides/working-with-commands/)
- [Shell Completion](https://cobra.dev/docs/how-to-guides/shell-completion/)
- [Cobra releases](https://github.com/spf13/cobra/releases)
- [spf13/go-skills cobra-viper advanced reference](https://github.com/spf13/go-skills/blob/main/cobra-viper/references/cobra-advanced.md)
- [The CLI Spec: Go (cobra)](https://clispec.dev/guide/go/)
- [CLI Style](https://cli.style/)
