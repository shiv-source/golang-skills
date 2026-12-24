# Cobra flags and configuration

## Read this when

Adding, binding, validating, hiding, or deprecating Cobra flags; designing
flag scopes, shorthands, Viper config/env/precedence, or secret-bearing options.

**Version:** Go 1.27.x, Cobra v1.10.2 (pflag v1.0.9 transitive; v1.1.0 latest
must be compatibility-tested), Viper v1.21.0 optional; verified 2026-12-24.
Generic config/security rules live in `go-baseline.md#configuration`.

## Hard rules

- Local flags (`Flags()`) by default; persistent flags (`PersistentFlags()`)
  only for global concerns. Bind typed values once (`StringVar`, `IntVar`, etc.).
- Use `Flags().Changed(name)` to tell “user set it” from “default applied”;
  never use an empty string as an omitted-flag sentinel.
- Never read config in `init()`/package vars; use `viper.New()` in
  constructors/`PersistentPreRunE` and pass typed config downward.
- Secrets never come from arguments; hidden flags are not secret storage.

## Flag scoping and binding

- `Flags()` is local; `PersistentFlags()` is inherited; `InheritedFlags()`
  views ancestors. Bind typed values once; avoid repeated `GetString` reads.
- Shorthands are scarce: reserve `-h`, follow Unix conventions (`-v`, `-q`,
  `-y`, `-o`), and avoid different meanings across siblings.
- Prefer positive boolean names (`--verbose`, `--overwrite`); allow
  `--verbose=false`. Avoid `--no-*` unless the negative is dominant.
- `StringSlice` splits commas; `StringArray` preserves each occurrence.
- Honor `--`: everything after it is positional data, even starting with `-`.
  Validate counts with `Args`, not manual checks.
- One flag, one meaning across app (`--json`, `--preview`, `--yes`/`-y`,
  `--quiet`/`-q`, `--verbose`/`-v`, `--help`/`-h`); avoid near-synonyms.

## Required and conflicting flags

- Declare constraints with annotations: `MarkFlagRequired`,
  `MarkPersistentFlagRequired`, `MarkFlagsMutuallyExclusive`,
  `MarkFlagsRequiredTogether`, `MarkFlagsOneRequired`.
- Errors from `MarkFlagRequired`/`MarkPersistentFlagRequired` signal a
  misspelled flag; return them from constructors and surface at startup.
- Validate enums/ranges/cross-field rules in `PreRunE`/`PersistentPreRunE` or
  an options `Validate()`; keep `RunE` focused.
- `Args` validators (`NoArgs`, `ExactArgs`, `MinimumNArgs`, `MaximumNArgs`,
  `RangeArgs`, `OnlyValidArgs`, `MatchAll`) run before `RunE`; show shape in
  `Use` (`Use: "copy SRC DST"`).
- Flag/arg failures are usage errors (exit `2`); classify with
  `SetFlagErrorFunc` or a typed error; do not recheck in `RunE`.

## Hidden and deprecated flags

- `cmd.Flags().MarkDeprecated("port", "use --addr")` keeps parsing, marks
  deprecated in help, prints the message on use; always name the replacement.
- `MarkShorthandDeprecated("verbose", "use --verbose")` deprecates only the
  shorthand while keeping the long form alive.
- `MarkHidden("debug-mode")` removes a flag from help/completion while it still
  parses. Use for internal/debug escape hatches, never security; hidden flags
  remain visible to users who know them and in shell history.
- Never discard `Mark*` errors. Keep deprecated flags parsing at least one
  minor release with a dated migration before removal in the next major; same
  for `Command.Deprecated`.

## Custom flag types

Implement `pflag.Value` (`String`, `Set`, `Type`) for enums/custom durations/
validated IDs; register with `Flags().Var`/`VarP`. Return a typed error from
`Set` so invalid input is a usage error.

## Viper configuration

Use one `viper.New()` instance per root command; inject it or resolve typed
config in `PersistentPreRunE` and pass a config struct to child commands. Never
use global `viper.Get*` in business code.

```go
// Construct one viper.New() per root; inject it or resolve typed config in
// PersistentPreRunE. Root sets flags before calling loadConfig.
func loadConfig(v *viper.Viper, cmd *cobra.Command) error {
	v.SetEnvPrefix("APP")
	v.SetEnvKeyReplacer(strings.NewReplacer("-", "_", ".", "_"))
	v.AutomaticEnv()
	v.SetDefault("port", 8080)        // register every config key:
	v.SetDefault("log-level", "info") // Unmarshal ignores unknown env keys.
	if err := v.BindPFlags(cmd.Flags()); err != nil {
		return err
	}
	cfgPath, _ := cmd.Flags().GetString("config")
	if cfgPath != "" {
		v.SetConfigFile(cfgPath)
	} else {
		v.SetConfigName("config")
		v.SetConfigType("yaml")
		v.AddConfigPath(".")
	}
	if err := v.ReadInConfig(); err != nil {
		if _, ok := errors.AsType[viper.ConfigFileNotFoundError](err); !ok || cfgPath != "" {
			return fmt.Errorf("read config: %w", err)
		}
	}
	return nil
}
```

- **Precedence:** explicit `Set()` → bound flags (`BindPFlag`/`BindPFlags`) →
  environment (`APP_PORT`) → config file → defaults; document and test it.
  `SetDefault` supplies defaults; an unchanged flag default must not beat
  env/file input.
- **Env mapping:** prefix `APP` + `AutomaticEnv()` + `SetEnvKeyReplacer`:
  `port` → `APP_PORT`, `log-level`/`serve.addr` → `APP_LOG_LEVEL`/`APP_SERVE_ADDR`.
- **Critical gotcha:** `AutomaticEnv` does not register keys for `Unmarshal`.
  Call `SetDefault` or `BindEnv` for every config field or env-only values are
  ignored.
- Bind flags in constructor/`PersistentPreRunE`, not `init()`, to avoid
  last-writer-wins collisions. Never read Viper before setup has run.
- Missing default config file is fine; explicitly named missing `--config` or
  malformed config errors, using Go 1.27
  `errors.AsType[viper.ConfigFileNotFoundError]`.
- Unmarshal once into a typed config struct (`mapstructure` tags), validate
  after decode, pass it to domain packages; never pass `*viper.Viper` into
  business logic.
- Use platform-standard user paths (`XDG_CONFIG_HOME`, macOS Application
  Support, Windows `%APPDATA%`); support running with no config. Lifespan
  decides layer: flag=run, env=shell/CI, project=repo, user=person, system=machine.
- **Writing config:** never write on a read path (`PersistentPreRunE`,
  `serve`). Dedicated `init`/`config set` commands resolve an explicit path and
  use `SafeWriteConfigAs`/`WriteConfigAs`; `WriteConfig`/`SafeWriteConfig` fail
  on first run with no discovered file. Re-encoding loses comments/order.
- Go 1.27 JSON keeps v1 `encoding/json` semantics (duplicate keys last-wins,
  invalid UTF-8 replaced); strict rejection needs `encoding/json/v2` validation
  before `ReadConfig`. `v.Unmarshal` uses `mapstructure` tags. Use `v.Debug()`
  for missing keys; test precedence with `t.Setenv` + temp dir.

## Secrets and trust

- Never accept secrets as flags/args: they leak via process list, history, CI
  logs, and agent transcripts. Accept `--token-file`, `--token-stdin`, env, or
  OS keychain; prompt on TTY with echo disabled (`x/term` `ReadPassword`) on stderr.
- `MarkHidden` is not security. Redact secrets from errors, logs, debug output,
  and crash reports; print config file paths/sources, not values.
- Validate/normalize config paths; confine file operations with `os.Root` or
  equivalent; store secret files with `0600` in a `0700` directory if no
  keychain is available.
- Config errors say what to do next (`set APP_TOKEN or pass --token-file`) and
  never echo the secret.

## Bad to good

| Do not write | Write |
| --- | --- |
| Package-level `var cfg string` + `init()` binding | `viper.New()` in factory; bind in `PersistentPreRunE`/constructor |
| `viper.GetString` inside domain package | Typed config struct unmarshaled once at CLI boundary |
| `if port == 0 { port = 8080 }` after parse | `SetDefault` + `Changed`-aware binding; test precedence |
| `AutomaticEnv` only, then `Unmarshal` | `SetDefault`/`BindEnv` every config key |
| `MarkDeprecated("old", "")` | `MarkDeprecated("old", "use --new")` + migration window |
| `--token <secret>` flag/arg | `--token-file`/`--token-stdin`/env/keyring; no-echo prompt |

## Checklist

- [ ] Local flags by default; persistent only for global concerns; typed values
  bound once; `Changed` used for precedence.
- [ ] Required/conflicting flags use annotations; constructor errors surfaced.
- [ ] Hidden/deprecated flags name replacements with a migration window; their
  errors are checked.
- [ ] One `viper.New()`; typed `Unmarshal` + validation; env keys registered;
  flags bound outside `init()`.
- [ ] Missing optional file accepted; explicit missing/malformed errors; Go 1.27
  `errors.AsType` used; no config writes on read paths.
- [ ] Secrets never in argv; hidden flags not secure; logs redacted.

## Sources

- [Cobra package](https://pkg.go.dev/github.com/spf13/cobra)
- [Working with Flags](https://cobra.dev/docs/how-to-guides/working-with-flags/)
- [12-Factor Viper tutorial](https://cobra.dev/docs/tutorials/12-factor-app/)
- [pflag releases](https://github.com/spf13/pflag/releases)
- [Viper package](https://pkg.go.dev/github.com/spf13/viper)
- [spf13/go-skills cobra-viper](https://github.com/spf13/go-skills/blob/main/cobra-viper/SKILL.md)
- [CLI Style](https://cli.style/)
- [CLI Spec Go](https://clispec.dev/guide/go/)
