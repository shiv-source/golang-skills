# Configuration

## Read this when

Loading, validating, or changing application configuration: defaults,
environment variables, files, flags, secrets, or a typed config struct. Cobra
command trees are owned by the `golang-cobra` skill; secret handling in code is
in `../security/security.md`.

**Version:** Go 1.27.x only. Viper v1.21.0 (verified 2026-12-25); optional.

## Hard rules

- One typed config struct per binary, never a `map[string]any` threaded through
  the program. Decode once at startup, validate, then inject the struct or a
  sub-struct.
- Precedence is fixed and implemented once: explicit override > flag > env >
  file > default; lower sources never silently win.
- Defaults live in code next to the field. Every field has a default or is
  required; nothing is implicitly zero. Validate after decoding and before use:
  required, range, enum, duration, URL, and path checks.
- Secrets come from the environment or a secret manager, never a committed
  file. Redact them in logs (including JSON `slog`), errors, JSON serialization,
  and `%+v` output.
- A missing optional file is not an error; a malformed, unreadable, or
  permission-denied file is.
- Keep the config struct separate from the service. Pass each component only the
  settings it needs.

## One typed struct

```go
type Secret string

func (s Secret) String() string   { return "[redacted]" }
func (s Secret) GoString() string { return "[redacted]" }
func (s Secret) LogValue() slog.Value {
	return slog.StringValue("[redacted]")
}
func (s Secret) MarshalText() ([]byte, error) { return []byte("[redacted]"), nil }
func (s Secret) MarshalJSON() ([]byte, error) { return []byte(`"[redacted]"`), nil }
func (s Secret) Reveal() string               { return string(s) }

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

- `mapstructure` tags are what Viper reads; match documented file/env names.
- `Secret` implements `fmt.Stringer`, `fmt.GoStringer`, `slog.LogValuer`,
  `encoding.TextMarshaler`, and `json.Marshaler`, so `%v`, `%+v`, `%#v`, text or
  JSON `slog` handlers, and `encoding/json` redact it; `Reveal` is the one
  explicit use site. Test that the raw value never appears in serialized config
  or captured logs.

## Precedence

| Rank | Source | Rule |
| --- | --- | --- |
| 1 | explicit override | `Set` or a test injection; highest |
| 2 | flag | only a changed flag wins |
| 3 | environment | `APP_` prefix, `-` becomes `_`; empty value is unset |
| 4 | file | YAML, JSON, or TOML; missing optional file is allowed |
| 5 | default | in code, documented |

- Flags express one run's intent; env configures a deployment; the file is the
  baseline; defaults live in code. Only a changed flag wins; a default-valued
  flag must not beat env.
- A zero value cannot mean both "unset" and "zero"; use a pointer, presence
  type, or the source's `IsSet`/`Changed`. Document and test precedence; an
  untested rule is a guess.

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
  stores are out of scope.
- `Unmarshal` only sees known keys: a default, bound flag, `BindEnv` key, or
  file key. `AutomaticEnv` adds none, so give environment-only keys a
  `SetDefault` or `BindEnv`. Secrets use `BindEnv` and never the file.
- `SetConfigType` forces a parser and can override extension detection; omit it
  with `SetConfigName` discovery. With `SetConfigFile`, the extension selects
  the parser. A missing optional discovery file is
  `viper.ConfigFileNotFoundError`; an explicit missing path is `*fs.PathError`.
  Treat either as "no file" only when optional; parse errors always fail.
  `Unmarshal` is weak typing, not validation; keys are case-insensitive.
- For small stable config, skip Viper: decode JSON with
  `json.Decoder.DisallowUnknownFields` and apply env/flag overrides in rank
  order; fewer layers is a feature.

## Validation and secrets

- Validate once after decoding, before startup. Name the field, not the value.
  Keep cross-field rules together (TLS cert/key, retry budget/attempts, listen
  host/port); aggregate independent failures with `errors.Join`.
- Never log resolved config; log only source and non-secret fields. Do not
  accept secrets as flags (process listings/shell history); read from env or
  mounted secret via the redacting `Secret` type, exposing `Reveal()` only to
  one consumer.
- Errors must not embed a secret or fragment; validate presence/shape, not
  content. Committed examples use placeholders and are never loaded in
  production.

## Tests

- Table-test each rank (default, file, environment, changed flag) and assert the
  winner. Use `t.TempDir` and `t.Setenv`; keep tests serial because `t.Setenv`
  panics under `t.Parallel`.
- Use a fresh `viper.New()` and `pflag.FlagSet` per case. Test missing optional
  file, YAML/JSON/TOML discovery, malformed file, unknown field, invalid value,
  missing required value, and a secret absent from errors, JSON logs,
  serialization, and `%+v`.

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

- Add the flag case with `flags.Set("addr", ":9000")` and expect `:9000`. The
  default `:8080` must lose to both sources in negative cases.

## Bad to good

```go
// Bad: map[string]any config, env reads in handlers, and a leaked secret.
type App struct {
	cfg map[string]any
}

func (a *App) Serve() {
	port := os.Getenv("PORT") // read at use site
	slog.Info("config", "cfg", a.cfg)
	_ = port
}
```

```go
// Good: one typed config, validated once, injected, with redacted secrets.
type App struct {
	cfg Config
	log *slog.Logger
}

func NewApp(cfg Config, log *slog.Logger) (*App, error) {
	if err := cfg.Validate(); err != nil {
		return nil, fmt.Errorf("new app: %w", err)
	}
	return &App{cfg: cfg, log: log}, nil
}

func (a *App) Serve() {
	a.log.Info("listening", "addr", a.cfg.Addr, "timeout", a.cfg.Timeout)
}
```

## Verify

```bash
go build ./...
go test ./...
go vet ./...
```

Run the binary with a missing file, a malformed file, an invalid value, and an
environment override. Confirm the resolved value and that no secret is printed.

## Related references

- Read `../dependency-injection/dependency-injection.md` for passing typed config through the graph.
- Read `../ecosystem-packages/ecosystem-packages.md` for Viper and configuration package choices.

## Sources

- [Viper package](https://pkg.go.dev/github.com/spf13/viper)
- [Viper repository](https://github.com/spf13/viper)
- [Viper v1.21.0 release](https://github.com/spf13/viper/releases/tag/v1.21.0)
- [`pflag` package](https://pkg.go.dev/github.com/spf13/pflag)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
