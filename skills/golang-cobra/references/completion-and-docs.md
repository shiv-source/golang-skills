# Cobra completion and generated docs

## Read this when

Adding or reviewing help text, command/flag completion, shell installation
instructions, generated CLI documentation for humans or LLMs, or a capability
introspection command for a Cobra CLI.

**Version:** Go 1.27.x only. Cobra v1.10.2, verified on 2026-12-24. Completion
behavior differs across versions: the default completion command exists even
without subcommands since v1.9; per-command default directives and SetHelpFunc
context arrived in v1.10.

## Hard rules

- Help and documentation come from the command tree (`Use`, `Short`, `Long`,
  `Example`, flags, groups). Do not hand-maintain a second flag list.
- Every command that does something should have `Short` and at least one real
  `Example`; completion and doc generation cannot invent intent.
- Completion callbacks are read-only and fast. No writes, prompts, logging, or
  heavy network calls in completion paths.
- Bare invocation with no `Run` prints help and succeeds; requested help exits
  zero; unknown flags/args are usage errors (exit 2 by default).
- Generate docs deterministically (`DisableAutoGenTag = true`) in CI, not by
  hand-editing generated pages.

## Help generated from the tree

- `Use` is the invocation grammar (`Use: "push SOURCE"`); `Short` is the
  one-line description shown in command lists; `Long` explains what/why for the
  command's own help; `Example` contains copyable invocations.
- Put three concrete examples in `Example`: the common path, a preview/modifier
  path, and a scripted/piped path. Example:

```go
cmd.Example = `  # copy one file
  app push report.md --dest ./out
  # preview the copy plan
  app push report.md --dest ./out --preview
  # scriptable output
  app push report.md --dest ./out --output json`
```

- `--help`/`-h` are generated at every level. Use `AddGroup` + `GroupID` and
  `SetHelpCommandGroupID`/`SetCompletionCommandGroupID` when categories make
  help easier to scan; help topics (`AdditionalHelpTopicCommand`) carry prose
  reference such as auth or config when command help is not enough.
- Set `root.CompletionOptions.DisableDefaultCmd = true` to remove the default
  `completion` command; use `HiddenDefaultCmd = true` to keep it usable but
  hidden. Do not create your own completion command unless you need a
  different interface.
- Customize `SetHelpFunc`/`SetUsageFunc` only when the repository's style
  requires it; keep help exit status zero and route usage errors to stderr
  with exit 2. Do not make help depend on network/config side effects.
- End help with next steps: docs URL and how to report a bug (a single line).

## Completion

Cobra generates bash, zsh, fish, and PowerShell completion automatically. Since
Cobra v1.9 the default `completion` command is added even if the root has no
subcommands. Users generate/install it themselves; do not edit shell profiles.

- Command/positional completion: set `ValidArgs` for static choices and
  `ValidArgsFunction` for dynamic choices:

```go
cmd.ValidArgsFunction = func(cmd *cobra.Command, args []string, toComplete string) ([]string, cobra.ShellCompDirective) {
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

- Flag completion: `cmd.RegisterFlagCompletionFunc("output", func(cmd *cobra.Command, args []string, toComplete string) ([]string, cobra.ShellCompDirective) { ... })`
  returns values and a directive. Use `cobra.FixedCompletions([]string{"json", "yaml", "table"}, cobra.ShellCompDirectiveNoFileComp)`
  and `cobra.CompletionWithDesc(choice, description)` helpers for simple sets.
- File/directory completions: `MarkFlagFilename("config", "yaml", "yml", "json")`,
  `MarkFlagDirname("out")`; `MarkPersistentFlagFilename`/
  `MarkPersistentFlagDirname` mark persistent flags. `MarkFlagCustom` is a
  legacy Bash-only annotation (`BashCompCustom`), ignored by other shells;
  prefer `RegisterFlagCompletionFunc` for cross-shell completion.
- Use directives deliberately: `ShellCompDirectiveNoFileComp` stops filesystem
  fallback for enum/list values; `ShellCompDirectiveError` reports a real
  lookup failure; `ShellCompDirectiveNoSpace` for options that expect a value;
  `NoFileCompletions` prevents file completion for positional args. Cobra v1.10
  adds `cmd.CompletionOptions.SetDefaultShellCompDirective(...)` per command/
  subtree; use it when arguments are never files.
- Do not hide required completion dependencies behind long network timeouts;
  use a short bounded context, cache if possible, and never call
  `os.Exit`/`log.Fatal` in a completion function.
- Completion only shows visible commands/flags; hidden/deprecated entries stay
  hidden by design. Test completion functions directly with table cases and
  call `cmd.GenBashCompletionV2`/`GenZshCompletion`/`GenFishCompletion`/
  `GenPowerShellCompletionWithDesc` into a buffer to catch panics/regressions.

## Generated documentation

Use `github.com/spf13/cobra/doc` in a small docs generator program (often
`internal/tools/docgen` or `go generate`):

```go
root.DisableAutoGenTag = true // stable files: no timestamp footer
if err := doc.GenMarkdownTree(root, "docs/cli"); err != nil {
    return err
}
```

- Available generators: `GenMarkdownTree`, `GenMarkdownTreeCustom` (front
  matter/link handler), `GenManTree` (with `GenManHeader`), and
  `GenReSTTree`. Emit one file per command; Cobra writes usage, synopsis,
  examples, local and inherited flags.
- For static sites/LLM indexes, `GenMarkdownTreeCustom` can add YAML front
  matter (`title`, `slug`, `description`) and lowercase slugs. Keep filenames
  stable and predictable; regenerate in CI and fail on drift.
- Make `Long` explain what/why (not just “manages X”); make `Example` concrete.
  Use `GroupID` assignments before generation so command groups appear in help
  and docs consistently. Exclude `hide`d commands/flags from generated output.
- Do not hand-edit generated pages; regenerate from the definition. Commit generated docs only if the repository already tracks
  generated docs; otherwise generate during docs build.
- LLM-friendly docs: one command per file, stable H2/H3 sections, concrete
  examples showing I/O, short `Short` text, and a hand-written index/`llms.txt`
  pointing to the command pages. Avoid timestamps or environment-dependent text.

## Capability introspection

For agent-facing CLIs, consider a small `schema --json` command that walks the
command tree (via `root.Commands()`/`VisitParents`) and prints a stable
document of invocable commands, args, global flags, and error/exit-code
contract. Keep a declarations table mapping each command path to effects
(`read_only`, `idempotent`, `non_idempotent`), cardinality, and output kind;
test that every visible runnable command has a declaration. This is optional
and only useful when a machine consumer needs it; do not replace help/docs with
a private schema unless the repository has a consumer.

## Bad to good

| Do not write | Write |
| --- | --- |
| Hand-written help flag listing stale flags | Help generated from command tree |
| `completion` code that writes files/prompts/network-loops | Read-only bounded completion funcs with explicit directives |
| Timestamped generated docs committed every build | `DisableAutoGenTag = true`; regenerate deterministically |
| Exact help-output assertions | Test generated completion/docs for non-empty stable sections |
| Auto-appending `source <(...)` to shell rc files | Print the completion script/install instruction; user chooses |

## Checklist

- [ ] Every command has `Use`, `Short`, `Long` where needed, and real `Example`
  invocations (common, preview/modifier, scripted).
- [ ] Help groups/help topics configured when command count warrants them;
  bare app/help exits 0, usage errors exit 2.
- [ ] Completion command/config options deliberate; completion funcs are fast,
  read-only, and no-file directives set where appropriate.
- [ ] `cobra/doc` generator uses `DisableAutoGenTag = true`, stable slugs, and
  CI drift checking; generated output matches command definitions.
- [ ] No hand-edited generated docs, no dotfile rewrites, no network calls in
  completion.

## Sources

- [Cobra package documentation](https://pkg.go.dev/github.com/spf13/cobra)
- [Working with Commands](https://cobra.dev/docs/how-to-guides/working-with-commands/)
- [Shell Completion](https://cobra.dev/docs/how-to-guides/shell-completion/)
- [Generate LLM-Ready CLI Docs](https://cobra.dev/docs/how-to-guides/clis-for-llms/)
- [Cobra v1.10.2 release](https://github.com/spf13/cobra/releases/tag/v1.10.2)
- [spf13/go-skills cobra-viper advanced reference](https://github.com/spf13/go-skills/blob/main/cobra-viper/references/cobra-advanced.md)
- [The CLI Spec: Go (cobra)](https://clispec.dev/guide/go/)
- [CLI Style](https://cli.style/)
