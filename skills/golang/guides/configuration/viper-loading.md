# Configuration: Viper Loading

## Read this when

Loading config with Viper, binding flags/env/files, handling format discovery,
distinguishing missing optional files from errors, or testing the config loader.

**Version:** Go 1.27.x only. Viper v1.21.0 (verified 2026-12-25); `pflag`
v1.0.9 compatibility; optional because the standard library suffices for small
config.

## Hard rules

- Use one `viper.New()` per loader, never the package global. Bind the flag set
  the CLI layer passes in; never read config in `init()` or package variables.
- Bind flags and environment keys explicitly; `AutomaticEnv` does not register
  keys for `Unmarshal`. Give every env-only key a `SetDefault` or `BindEnv`.
- Secrets use `BindEnv` from env/secret manager and never the file. Bind them
  before loading and never log resolved values.
- Discover YAML/JSON/TOML by extension (`SetConfigName`); omit `SetConfigType`
  in discovery mode. With `SetConfigFile`, the extension selects the parser.
- Missing optional discovery file is `viper.ConfigFileNotFoundError`; an explicit
  missing path is `*fs.PathError`; parse/permission errors always fail.
  `Unmarshal` is weak typing, not validation; validate after decode.
- For small stable config, skip Viper: decode JSON with
  `json.Decoder.DisallowUnknownFields` and apply env/flag overrides in rank order.

## Loading with Viper

Use one `viper.New()` per loader, never the package global. Bind the flag set
the CLI layer passes in; this guide does not build the command.

```go
func Load(path string, flags *pflag.FlagSet) (Config, error) {
	v := viper.New()
	v.SetDefault("addr", ":8080")
	v.SetDefault("timeout", 10*time.Second)
	v.SetDefault("log_level", "info")

	v.SetEnvPrefix("APP")
	v.SetEnvKeyReplacer(strings.NewReplacer("-", "_"))
	v.AutomaticEnv()
	if err := v.BindEnv("api_key"); err != nil {
		return Config{}, fmt.Errorf("bind api_key: %w", err)
	}

	v.SetConfigName("config")
	v.AddConfigPath(".")
	if path != "" {
		v.SetConfigFile(path) // extension selects YAML, JSON, or TOML
	}
	if err := v.ReadInConfig(); err != nil {
		var notFound viper.ConfigFileNotFoundError
		if !errors.As(err, &notFound) {
			return Config{}, fmt.Errorf("read config: %w", err)
		}
	}
	if err := v.BindPFlags(flags); err != nil {
		return Config{}, fmt.Errorf("bind flags: %w", err)
	}

	var cfg Config
	if err := v.Unmarshal(&cfg); err != nil {
		return Config{}, fmt.Errorf("decode config: %w", err)
	}
	if err := cfg.Validate(); err != nil {
		return Config{}, fmt.Errorf("validate config: %w", err)
	}
	return cfg, nil
}
```

- `BindPFlags` makes a changed flag outrank environment and file; the bound
  flag reports its own `Changed` state.
- Viper precedence is `Set` > flag > env > config > remote > default; remote
  stores are out of scope for a normal service.
- `Unmarshal` only sees known keys: a default, bound flag, `BindEnv` key, or
  file key. `AutomaticEnv` adds none, so register env-only keys explicitly.
- `SetConfigType` forces a parser and can override extension detection; omit it
  with `SetConfigName` discovery. With `SetConfigFile`, the extension selects
  the parser. Treat a missing optional discovery file as "no file" only when
  optional; parse errors always fail. Keys are case-insensitive.

## Tests

```go
func TestLoadPrecedence(t *testing.T) {
	path := filepath.Join(t.TempDir(), "config.yaml")
	if err := os.WriteFile(path, []byte("addr: :7000\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("APP_ADDR", ":8000")
	t.Setenv("APP_API_KEY", "test-key")
	flags := pflag.NewFlagSet("test", pflag.ContinueOnError)
	flags.String("addr", ":8080", "")
	cfg, err := Load(path, flags)
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Addr != ":8000" || cfg.APIKey != "test-key" {
		t.Fatalf("want env precedence: %+v", cfg)
	}
}
```

- Use `t.TempDir` and `t.Setenv`; keep loader tests serial because `t.Setenv`
  panics under `t.Parallel`.
- Use a fresh `viper.New()` and `pflag.FlagSet` per case. Test missing optional
  file, YAML/JSON/TOML discovery, malformed file, unknown field, invalid value,
  missing required value, and a secret absent from errors, JSON logs,
  serialization, and `%+v`.
- Add the flag case with `flags.Set("addr", ":9000")` and expect `:9000`. The
  default `:8080` must lose to both sources in negative cases.

## Loader review checklist

- [ ] Fresh `viper.New()` per load; flags bound from the CLI layer, not `init()`.
- [ ] Every env-only key has `SetDefault`/`BindEnv`; secrets use `BindEnv` only.
- [ ] Discovery uses extension; explicit path errors are distinguished from a
      missing optional file.
- [ ] `BindPFlags` runs before `Unmarshal`; validation runs after decode.
- [ ] Tests isolate env/files and cover each source rank, discovery format, and
      error path.

## Checklist

- [ ] Loader uses `viper.New()`, never globals or `init()`.
- [ ] Env/flag binding is explicit and secrets never come from files/flags.
- [ ] Format discovery and explicit-path errors are tested.
- [ ] `Unmarshal` is followed by `Validate`; no raw Viper escapes the CLI layer.
- [ ] Failure cases and secret redaction are tested.

## Verify

```bash
go build ./...
go vet ./...
go test ./...
```

## Related references

- Read `configuration.md` for the hub to typed config and precedence.
- Read `precedence.md` for the source-rank rules and test matrix.

## Sources

- [Viper package](https://pkg.go.dev/github.com/spf13/viper)
- [Viper repository](https://github.com/spf13/viper)
- [Viper v1.21.0 release](https://github.com/spf13/viper/releases/tag/v1.21.0)
- [`pflag` package](https://pkg.go.dev/github.com/spf13/pflag)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
