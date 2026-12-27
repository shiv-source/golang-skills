# Viper configuration and secrets

## Read this when

Designing or reviewing Viper config loading, env mapping, precedence, typed `Unmarshal`, config writing, or
secret-bearing CLI options.

**Version:** Go 1.27.x only. Viper v1.21.0 and Cobra v1.10.2 (published 2025-12-04 UTC; verified 2026-12-26); pflag
v1.1.0 (published 2026-11-06; verified 2026-12-27). Cobra v1.10.2 requires pflag v1.0.9; Viper v1.21.0 requires pflag
v1.0.10; with both, MVS selects v1.0.10. Neither brings pflag v1.1.0. Flag definitions live in `flags.md`; Go-level
config guidance lives in the `golang` skill.

## Hard rules

- One `viper.New()` per root command, created in the constructor or `PersistentPreRunE`; never use global Viper or read
  config in `init()`. Pass typed config downward; never pass `*viper.Viper` into domain packages.
- Register keys used with `Unmarshal` through flags, config, `SetDefault`, or `BindEnv`; `AutomaticEnv` alone is not
  enough.
- A missing optional config file is fine; explicit missing `--config` or malformed config is an error.
- Secrets never come from arguments; hidden flags and `MarkHidden` are not secret storage.

## Viper configuration

Use one `viper.New()` instance per root command; inject it or resolve typed config in `PersistentPreRunE` and pass a
config struct to child commands. Never use global `viper.Get*` in business code.

```go
// One viper.New() per root; root sets flags before calling loadConfig.
func loadConfig(v *viper.Viper, cmd *cobra.Command) error {
	v.SetEnvPrefix("APP")
	v.SetEnvKeyReplacer(strings.NewReplacer("-", "_", ".", "_"))
	v.AutomaticEnv()
	v.SetDefault("port", 8080)        // register every config key:
	v.SetDefault("log-level", "info") // Unmarshal ignores unregistered env keys.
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

- **Precedence:** explicit `Set()` → changed bound flag (`BindPFlag`/`BindPFlags`) → env (`APP_PORT`) → config file →
  `SetDefault` → unchanged bound-flag default; document and test it. An unchanged flag default must not beat env or
  file, and `AutomaticEnv` is evaluated during `Get`, so `IsSet` alone does not prove a key reaches `Unmarshal`.
- **Env mapping:** `SetEnvPrefix("APP")` + `AutomaticEnv` + `SetEnvKeyReplacer` maps `port` to `APP_PORT` and
  `log-level`/`serve.addr` to `APP_LOG_LEVEL`/`APP_SERVE_ADDR`.
- **Gotcha:** `AutomaticEnv` does not register keys for `Unmarshal`; use `SetDefault` or `BindEnv` for every
  field/env-only value.
- Bind flags in constructors/`PersistentPreRunE`, not `init()`; never read Viper before setup. A missing default file is
  fine; `errors.AsType[viper.ConfigFileNotFoundError]` detects a discovered file that was not found. An explicit missing
  `--config` returns the file-open error, and malformed config returns `viper.ConfigParseError`; surface both in the
  `configPath != ""` error path.
- Unmarshal once into a typed config struct (`mapstructure` tags), validate after decode, and pass it to domain
  packages; never pass `*viper.Viper` inward. Use `UnmarshalExact` when unknown keys are typos; `Unmarshal` stays
  forward-compatible.
- Use platform config dirs (XDG, Application Support, `%APPDATA%`) and allow no config. Lifespan: flag=run,
  env=shell/CI, project=repo, user=person, system=machine.
- **Writing config:** never write on a read path (`PersistentPreRunE`, `serve`). `init`/`config set` commands resolve an
  explicit path and use `SafeWriteConfigAs`/`WriteConfigAs`. `WriteConfig` requires a discovered or explicit file and
  overwrites it; `SafeWriteConfig` requires a configured search path, writes to the first path, and refuses to
  overwrite. Prefer explicit `*As` paths.
- Go 1.27 JSON keeps v1 `encoding/json` semantics (duplicate keys last-wins, invalid UTF-8 replaced); strict rejection
  needs `encoding/json/v2` validation before `ReadConfig`. `v.Unmarshal` uses `mapstructure` tags. Check missing keys
  with `v.IsSet`/required-field validation; never dump raw config (`DebugTo` prints unredacted values). Log key
  names/sources only. Test precedence with `t.Setenv` + temp dir.

## Secrets and trust

- Never accept secrets as flags/args: they leak via process list, history, CI logs, and agent transcripts. Accept
  `--token-file`, `--token-stdin`, env, or OS keychain; prompt on TTY with echo disabled (`golang.org/x/term`
  `ReadPassword`) on stderr.
- `MarkHidden` is not security. Redact secrets from errors, logs, debug output, and crash reports; print config file
  paths/sources, not values.
- Validate/normalize config paths; confine file operations with `os.Root` or equivalent; store secret files with `0600`
  in a `0700` directory if no keychain is available.
- Config errors say what to do next (`set APP_TOKEN or pass --token-file`) and never echo the secret.

## Common mistakes

| Do not write                                      | Write                                                             |
| ------------------------------------------------- | ----------------------------------------------------------------- |
| Package-level `var cfg string` + `init()` binding | `viper.New()` in factory; bind in `PersistentPreRunE`/constructor |
| `viper.GetString` inside domain package           | Typed config struct unmarshaled once at CLI boundary              |
| `if port == 0 { port = 8080 }` after parse        | `SetDefault` + `Changed`-aware binding; test precedence           |
| `AutomaticEnv` only, then `Unmarshal`             | `SetDefault`/`BindEnv` every config key                           |
| `v.DebugTo(os.Stderr)` or logging full config     | Log key names/sources; redact secrets; never dump raw config      |
| `WriteConfig` on `serve`/`PersistentPreRunE`      | Explicit `*As` write in `init`/`config set` from a resolved path  |
| `--token <redacted>` flag/arg or hidden flag      | `--token-file`/`--token-stdin`/env/keyring; no-echo prompt        |

## Checklist

- [ ] One `viper.New()`; typed `Unmarshal` + validation; env keys registered; flags bound outside `init()`.
- [ ] Precedence documented and tested; unchanged flag default does not beat env/file; `IsSet` not mistaken for key
      registration.
- [ ] Missing optional file accepted; explicit missing/malformed errors; Go 1.26+ `errors.AsType` used; no config writes
      on read paths.
- [ ] Explicit `*As` writes or first-path `SafeWriteConfig` semantics; no raw config dumps.
- [ ] Secrets never in argv; hidden flags not secure; logs/errors redacted; secret files `0600` in `0700` dir if no
      keychain.

## Related references

- Read `flags.md` for flag definitions, binding, and deprecation.
- Read `testing.md` for precedence, environment, and config isolation tests.

## Sources

- [Viper package](https://pkg.go.dev/github.com/spf13/viper)
- [Cobra package](https://pkg.go.dev/github.com/spf13/cobra)
- [Working with Flags](https://cobra.dev/docs/how-to-guides/working-with-flags/)
- [spf13/go-skills cobra-viper](https://github.com/spf13/go-skills/blob/main/cobra-viper/SKILL.md)
- [CLI Spec Go](https://clispec.dev/guide/go/)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
