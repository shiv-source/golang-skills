# Configuration

## Read this when

Loading, validating, or changing application configuration: defaults,
environment variables, files, flags, secrets, or a typed config struct. The
Cobra command trees are owned by the `golang-cobra` skill; secret handling in
code is in `security.md`.

**Version:** Go 1.27.x only. Viper v1.21.0, verified against `pkg.go.dev` on
2026-11-25. Viper is optional; the standard library is enough for a small
configuration.

## Hard rules

- One typed config struct per binary, never a `map[string]any` threaded through
  the program. Decode once at startup, validate, then inject the struct or a
  sub-struct.
- Precedence is fixed, documented, and implemented once: explicit override >
  flag > environment > file > default. A lower source never silently wins.
- Defaults live in code next to the field. Every field has a default or is
  required; nothing is implicitly zero. Validate after decoding and before use:
  required, range, enum, duration, URL, and path checks.
- Secrets come from the environment or a secret manager, never a committed
  file. Redact them in logs, errors, and `%+v` output.
- A missing optional file is not an error; a malformed, unreadable, or
  permission-denied file is.
- Keep the config struct separate from the service. Pass each component only the
  settings it needs.

## One typed struct

```go
type Secret string

func (s Secret) String() string   { return "[redacted]" }
func (s Secret) GoString() string { return "[redacted]" }
func (s Secret) Reveal() string   { return string(s) }

type Config struct {
	Addr     string        `mapstructure:"addr"`
	Timeout  time.Duration `mapstructure:"timeout"`
	LogLevel string        `mapstructure:"log_level"`
	APIKey   Secret        `mapstructure:"api_key"`
}

func (c Config) Validate() error {
	if c.Addr == "" {
		return errors.New("addr is required")
	}
	if c.Timeout <= 0 {
		return errors.New("timeout must be positive")
	}
	switch c.LogLevel {
	case "debug", "info", "warn", "error":
	default:
		return fmt.Errorf("log_level %q is invalid", c.LogLevel)
	}
	if c.APIKey == "" {
		return errors.New("api_key is required")
	}
	return nil
}
```

- `mapstructure` tags are what Viper's decoder reads; match them to the
  documented file and environment names.

## Precedence

| Rank | Source | Rule |
| --- | --- | --- |
| 1 | explicit override | `Set` or a test injection; highest, for tests and operators |
| 2 | flag | only a changed flag wins |
| 3 | environment | `APP_` prefix, `-` becomes `_`; an empty value is unset |
| 4 | file | YAML, JSON, or TOML; a missing optional file is allowed |
| 5 | default | in code, documented |

- Flags express one run's intent; environment configures a deployment; the file
  is the baseline; defaults belong to the code. Only a changed flag wins: a flag
  sitting at its default must not beat an environment variable.
- A zero value cannot mean both "unset" and "zero". Use a pointer, a small
  presence type, or the source's own `IsSet`/`Changed` where it affects
  behavior. Document and test the order; a stated rule that is not tested is a
  guess.

## Loading with Viper (optional)

Use one `viper.New()` per loader, never the package global. Bind the flag set
the CLI layer passes in; this file does not build the command.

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
		// The extension selects YAML, JSON, or TOML.
		v.SetConfigFile(path)
	} else {
		// No extension on a search path.
		v.SetConfigType("yaml")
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

- `BindPFlags` is what makes a changed flag outrank environment and file; the
  bound flag reports its own `Changed` state.
- Viper precedence is `Set` > flag > env > config > remote key/value > default.
  Remote stores are out of scope for a normal service.
- `Unmarshal` only sees keys Viper knows: a default, a bound flag, a `BindEnv`
  key, or a key from the file. `AutomaticEnv` adds nothing to that set, so give
  every environment-only key a `SetDefault` or explicit `BindEnv`. A secret has
  no default, so `api_key` uses `BindEnv`; a secret in the file is forbidden.
- `SetConfigType` applies only to the search path; with `SetConfigFile`, the
  extension chooses the parser, so an explicit `config.toml` stays TOML.
- With search paths, a missing optional file is `viper.ConfigFileNotFoundError`;
  an explicitly named path that does not exist is a `*fs.PathError`. Treat
  either as "no file" only when the file is optional; a parse error is always an
  error. `Unmarshal` is weak typing, not validation. Keys are case-insensitive;
  do not make case meaningful.
- For a small, stable config, skip Viper: decode JSON with
  `json.Decoder.DisallowUnknownFields`, then apply environment and flag
  overrides in rank order. Fewer layers is a feature.

## Validation and secrets

- Validate once, after decoding, before the service starts. Name the field, not
  the value. Cross-field rules belong together: a TLS certificate needs its key;
  a retry budget needs a positive attempt count; a listen address needs a valid
  port. Aggregate independent failures with `errors.Join`.
- Never log the resolved config. Log the source (file path, env prefix) and
  non-secret fields.
- Do not accept secrets as flags: process listings and shell history expose
  them. Read secrets from the environment or a mounted secret. Wrap one in a
  defined `Secret string` type whose `String` and `GoString` return
  `[redacted]`, with an explicit `Reveal()` for the one consumer.
- Errors must not embed the secret or a fragment of it. Validate presence and
  shape, not content. A committed example file names placeholders and is never
  loaded in production.

## Tests

- Table-test each rank: default only, then file, then environment, then a
  changed flag. Assert the expected winner, not just that loading succeeded. Use
  `t.TempDir` for the file and `t.Setenv` for the environment; `t.Setenv` panics
  under `t.Parallel`, so keep these tests serial.
- Build a fresh `viper.New()` and `pflag.FlagSet` per case. Test a missing
  optional file, a malformed file, an unknown field, an invalid value, a missing
  required value, and a secret that must not appear in an error or captured log.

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
	if cfg.Addr != ":8000" {
		t.Fatalf("env should beat file: %q", cfg.Addr)
	}
	if cfg.APIKey != "test-key" {
		t.Fatal("env should supply api_key")
	}
}
```

- Add the flag case with `flags.Set("addr", ":9000")` and expect `:9000`. The
  default `:8080` must lose to both sources in the negative cases.

## Bad to good

| Do not write | Write |
| --- | --- |
| A `map[string]any` config passed through the app | One typed `Config`, validated once and injected |
| `os.Getenv` inside handlers | Load once at startup and pass values |
| `viper.GetString` at every use site | `Unmarshal` into `Config` and use typed fields |
| Secrets in `config.yaml`, a flag default, or an error | Environment or secret manager, a `Secret` type, and redacted errors |
| A silent zero value for a missing required setting | `Validate` returns an error that names the field |

## Verify

```bash
go build ./...
go test ./...
go vet ./...
```

Run the binary with a missing file, a malformed file, an invalid value, and an
environment override. Confirm the resolved value and that no secret is printed.

## Sources

- [Viper package](https://pkg.go.dev/github.com/spf13/viper)
- [Viper repository](https://github.com/spf13/viper)
- [Viper v1.21.0 release](https://github.com/spf13/viper/releases/tag/v1.21.0)
- [`pflag` package](https://pkg.go.dev/github.com/spf13/pflag)
- [Cobra package](https://pkg.go.dev/github.com/spf13/cobra)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
