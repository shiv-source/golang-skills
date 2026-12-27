# Cobra flags

## Read this when

Adding, binding, validating, hiding, or deprecating Cobra flags; designing flag scopes, shorthands, required/conflicting
groups, pass-through wrappers, or custom flag types.

**Version:** Go 1.27.x only. Cobra v1.10.2 (published 2025-12-04 UTC; verified 2026-12-26); pflag v1.1.0 (published
2026-11-06; verified 2026-12-27). Cobra v1.10.2 requires pflag v1.0.9; Viper v1.21.0 requires pflag v1.0.10; with both,
MVS selects v1.0.10. Neither brings pflag v1.1.0. Config and secret-handling rules live in `viper-config.md`; flag error
mapping in `commands.md`.

## Hard rules

- Declare local flags on `Flags()` by default; persistent flags only for global concerns. Bind typed values once
  (`StringVar`, `IntVar`, etc.).
- `Flags().Changed(name)` separates “set by user” from default; never use an empty string as an omitted-flag sentinel.
- Bind flags in constructors or `PersistentPreRunE`, not `init()` or package vars; pass typed config downward.
- Secrets never come from arguments; hidden flags are not secret storage.

## Flag scoping and binding

- Declare local flags with `Flags()`; at runtime `Flags()` is the complete applicable set (local + persistent from this
  command and ancestors). `PersistentFlags()` holds persistent flags declared on this command; `InheritedFlags()` views
  ancestor persistent flags; `LocalFlags()`/`NonInheritedFlags()` are local views. Bind typed values once; avoid
  repeated `GetString` reads.
- Reserve `-h`; follow Unix shorthand conventions (`-v`, `-q`, `-y`, `-o`); keep meanings consistent across siblings.
- Prefer positive booleans (`--verbose`, `--overwrite`); allow `--verbose=false`. Avoid `--no-*` unless the negative is
  dominant.
- `StringSlice` splits commas; `StringArray` preserves each occurrence.
- Honor `--`: everything after it is positional data, even `-`. Validate counts with `Args`, not manual checks.
- Pass-through wrappers: with normal flag parsing, `cmd.ArgsLenAtDash()` splits positional args before and after `--`.
  With `DisableFlagParsing: true`, Cobra passes raw flags to `args` and `ArgsLenAtDash()` is `-1`, so scan `args` for
  the first `--` yourself. Use `TraverseChildren` only when parent flags must parse before child execution.
- For pflag-level unknown-flag handling, pflag v1.1.0 exposes `FlagSet.ParseErrorsAllowlist.UnknownFlagsHandling` with
  `ErrorOnUnknownFlag` (default), `IgnoreUnknownFlag`, and `PassUnknownFlagToArgs`; the older `UnknownFlags` bool is
  deprecated. Check the project's resolved pflag version before using these APIs: Cobra v1.10.2 requires pflag v1.0.9;
  Viper v1.21.0 requires v1.0.10 (MVS selects v1.0.10 when both are present). Neither brings pflag v1.1.0; add an
  explicit v1.1.0 requirement.
- One flag, one meaning app-wide (`--json`, `--preview`, `--yes`/`-y`, `--quiet`/`-q`, `--verbose`/`-v`, `--help`/`-h`);
  avoid near-synonyms.

## Required and conflicting flags

- Constraints: `MarkFlagRequired`/`MarkPersistentFlagRequired` (return errors) and
  `MarkFlagsMutuallyExclusive`/`MarkFlagsRequiredTogether`/`MarkFlagsOneRequired` (panic on missing names—define flags
  first).
- Validate enums/ranges/cross-field rules in `PreRunE`/`PersistentPreRunE` or an options `Validate()`; keep `RunE`
  focused. Required-flag and flag-group validation runs after `PersistentPreRunE`/`PreRunE`, so do not assume required
  flags exist inside those hooks.
- `Args` validators (`NoArgs`, `ExactArgs`, `MinimumNArgs`, `MaximumNArgs`, `RangeArgs`, `OnlyValidArgs`, `MatchAll`)
  run before hooks and `RunE`; show shape in `Use` (`Use: "copy SRC DST"`).
- Flag/arg failures are usage errors (exit `2`); classify flag errors with `SetFlagErrorFunc` and `Args` errors with
  typed errors; do not recheck in `RunE`.

## Hidden and deprecated flags

- `MarkDeprecated("port", "use --addr")` hides a flag but still parses it and prints the replacement; always name it.
  `MarkShorthandDeprecated` hides only the shorthand; the shorthand still parses with a warning and the long form stays
  available.
- `MarkHidden("debug-mode")` removes help/completion but still parses; use only for internal/debug escape hatches, never
  security (still visible in shell history).
- Check error-returning `Mark*` helpers; pflag rejects empty deprecation messages. Keep deprecated flags parsing at
  least one minor release with a dated migration before removal in the next major; same for `Command.Deprecated`.

## Custom flag types

Implement `pflag.Value` (`String`, `Set`, `Type`) for enums, custom durations, or validated IDs; register with
`Flags().Var`/`VarP`. Return a typed error from `Set` so invalid input is a usage error.

## Common mistakes

| Do not write                                        | Write                                                               |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| `if len(os.Args) > 2 { ... }` or hand flag scanning | Declare flags on commands; use `Args` validators and annotations    |
| `StringSlice` for literal values containing commas  | `StringArray`; each occurrence is preserved                         |
| `MarkFlagsMutuallyExclusive` before flags exist     | Define flags first; group methods panic on missing names            |
| `cmd.Flags().MarkDeprecated("old", "")`             | `cmd.Flags().MarkDeprecated("old", "use --new")` + migration window |
| `DisableFlagParsing: true` plus `ArgsLenAtDash()`   | Scan raw `args` for `--`, or parse flags and use `ArgsLenAtDash()`  |
| `--token <redacted>` flag/arg                       | `--token-file`/`--token-stdin`/env/keyring; no-echo prompt          |

## Checklist

- [ ] Declare local flags on `Flags()` by default; persistent only for global concerns; typed values bound once;
      `Changed` used for precedence.
- [ ] Required/conflicting flags use annotations; constructor errors surfaced.
- [ ] Hidden/deprecated flags name replacements with a migration window; their errors are checked.
- [ ] `Args` validators shape usage and run before hooks/RunE; flag/arg errors classified as usage errors.
- [ ] Pass-through wrappers handle `--` correctly for their parsing mode; `StringSlice`/`StringArray` chosen
      deliberately.
- [ ] Secrets never in argv; hidden flags not secure.

## Related references

- Read `viper-config.md` for Viper config/env precedence, typed decode, and secrets.
- Read `commands.md` for the command tree, hooks, and exit-code wiring.

## Sources

- [Cobra package](https://pkg.go.dev/github.com/spf13/cobra)
- [Working with Flags](https://cobra.dev/docs/how-to-guides/working-with-flags/)
- [pflag package](https://pkg.go.dev/github.com/spf13/pflag)
- [pflag v1.1.0 release](https://github.com/spf13/pflag/releases/tag/v1.1.0)
- [pflag releases](https://github.com/spf13/pflag/releases)
- [spf13/go-skills cobra-viper](https://github.com/spf13/go-skills/blob/main/cobra-viper/SKILL.md)
- [CLI Spec Go](https://clispec.dev/guide/go/)
