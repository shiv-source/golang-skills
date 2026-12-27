# Configuration: Typed Config and Secrets

## Read this when

Defining a typed config struct, validating settings, redacting secrets, injecting config into services, or testing
config validation/redaction.

**Version:** Go 1.27.x only. `log/slog` is standard-library; Viper v1.21.0 metadata tags are optional and verified
2026-12-25.

## Hard rules

- One typed config struct per binary, never a `map[string]any` threaded through the program. Decode once at startup,
  validate, then inject the struct or a sub-struct.
- Defaults live in code next to the field. Every field has a default or is required; nothing is implicitly zero.
  Validate required, range, enum, duration, URL, and path checks before use.
- Secrets come from the environment or a secret manager, never a committed file or CLI flag. Redact them in logs
  (including JSON `slog`), errors, JSON serialization, and `%+v` output.
- Keep the config struct separate from the service. Pass each component only the settings it needs.
- Errors name fields, never secret values or fragments; committed examples use placeholders and are never loaded in
  production.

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
- `Secret` implements `fmt.Stringer`, `fmt.GoStringer`, `slog.LogValuer`, `encoding.TextMarshaler`, and
  `json.Marshaler`, so `%v`, `%+v`, `%#v`, text or JSON `slog` handlers, and `encoding/json` redact it; `Reveal` is the
  one explicit use site. Test that the raw value never appears in serialized config or captured logs.

## Validation and secrets

- Validate once after decoding, before startup. Name the field, not the value. Keep cross-field rules together (TLS
  cert/key, retry budget/attempts, listen host/port); aggregate independent failures with `errors.Join`.
- Never log resolved config; log only source and non-secret fields. Do not accept secrets as flags (process
  listings/shell history); read from env or mounted secret via the redacting `Secret` type, exposing `Reveal()` only to
  one consumer.
- Validate presence/shape, not secret content. Keep secrets out of errors, tracing attributes, metrics labels, and crash
  reports.

## Tests

```go
func TestSecretRedaction(t *testing.T) {
	cfg := Config{APIKey: "TOPSECRET"}
	var buf bytes.Buffer
	slog.New(slog.NewJSONHandler(&buf, nil)).Info("cfg", "cfg", cfg)
	data, err := json.Marshal(cfg)
	if err != nil {
		t.Fatal(err)
	}
	for _, out := range []string{fmt.Sprintf("%+v", cfg), buf.String(), string(data)} {
		if strings.Contains(out, "TOPSECRET") {
			t.Fatalf("secret leaked: %s", out)
		}
	}
}
```

- Table-test validation: missing required, out-of-range, bad enum, bad duration/URL/path, and multiple independent
  failures with `errors.Join`.
- Assert secrets are absent from `fmt.Sprintf("%+v", cfg)`, text/JSON `slog` output, JSON serialization, and returned
  errors.
- Test zero values and explicit presence separately; a zero value must not mean both "unset" and "zero"
  (`precedence.md`).

## Bad to good

```go
// Partial: App, Config, os, slog are app-supplied types/imports.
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
// Partial: Config, slog and imports are app-supplied.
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

## Checklist

- [ ] One typed config struct; decoded once and injected as needed.
- [ ] Every field has a documented default or is required.
- [ ] Validation covers type/range/enum/duration/URL/path and cross-field rules.
- [ ] Secrets come from env/secret manager and are absent from logs, errors, JSON, and `%+v`.
- [ ] Tests cover validation failures and redaction.

## Verify

```bash
go build ./...
go vet ./...
go test ./...
```

## Related references

- Read `configuration.md` for the hub to precedence and Viper loading.
- Read `../security/security.md` for trust-boundary and secret-handling policy.

## Sources

- [`log/slog`](https://pkg.go.dev/log/slog)
- [`encoding/json`](https://pkg.go.dev/encoding/json)
- [`errors`](https://pkg.go.dev/errors)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
