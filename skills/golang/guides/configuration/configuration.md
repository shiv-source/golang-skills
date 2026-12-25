# Configuration

## Read this when

Loading, validating, or changing application configuration: defaults,
environment variables, files, flags, secrets, or a typed config struct. Cobra
command trees are owned by the `golang-cobra` skill; secret handling in code is
in `../security/security.md`.

**Version:** Go 1.27.x only. Viper v1.21.0 (verified 2026-12-25); optional.

## Hard rules

- One typed config struct per binary, never `map[string]any`. Decode once at
  startup, validate, then inject the struct or a sub-struct.
- Precedence is fixed and implemented once: explicit override > flag > env >
  file > default; lower sources never silently win.
- Defaults live in code next to the field. Every field has a default or is
  required; validate required, range, enum, duration, URL, and path before use.
- Secrets come from the environment or secret manager, never a committed file or
  flag. Redact them in logs (including JSON `slog`), errors, JSON serialization,
  and `%+v` output.
- Missing optional files are allowed; malformed, unreadable, or
  permission-denied files fail startup. Keep config separate from the service
  and pass only what each component needs.

## Route this topic

| Task or need                                                              | Read                                 |
| ------------------------------------------------------------------------- | ------------------------------------ |
| Typed config struct, validation, Secret redaction, injection, Bad/Good    | [typed-config.md](typed-config.md)   |
| Source-rank rules, flags/env/file/default precedence, zero-value handling | [precedence.md](precedence.md)       |
| Viper loader, env/flag binding, format discovery, loader tests            | [viper-loading.md](viper-loading.md) |

Load the hub plus one leaf; add a second leaf only for a cross-layer review.

## Related references

- Read `../dependency-injection/dependency-injection.md` for passing typed
  config through the graph.
- Read `../ecosystem-packages/ecosystem-packages.md` for Viper and configuration
  package choices.

## Sources

- [Viper package](https://pkg.go.dev/github.com/spf13/viper)
- [`pflag` package](https://pkg.go.dev/github.com/spf13/pflag)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go security best practices](https://go.dev/doc/security/best-practices)
