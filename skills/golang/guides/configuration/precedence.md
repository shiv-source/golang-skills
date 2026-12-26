# Configuration: Precedence

## Read this when

Designing or reviewing source precedence: defaults, files, environment, flags, explicit overrides, changed-flag
behavior, or zero-value/unset handling.

**Version:** Go 1.27.x only. Viper v1.21.0 precedence verified 2026-12-25; `pflag` flag semantics are standard CLI
behavior.

## Hard rules

- Precedence is fixed and implemented once: explicit override > flag > env > file > default. A lower source never
  silently wins.
- Only a changed flag wins; a flag sitting at its default must not beat an environment variable or file value.
- A zero value cannot mean both "unset" and "zero"; use a pointer, a small presence type, or the source's
  `IsSet`/`Changed` where behavior depends on it.
- Document and test the order for every rank. An untested precedence rule is a guess.

## Precedence table

| Rank | Source            | Rule                                                  |
| ---- | ----------------- | ----------------------------------------------------- |
| 1    | explicit override | `Set` or a test injection; highest                    |
| 2    | flag              | only a changed flag wins                              |
| 3    | environment       | `APP_` prefix, `-` becomes `_`; empty value is unset  |
| 4    | file              | YAML, JSON, or TOML; missing optional file is allowed |
| 5    | default           | in code, documented                                   |

- Flags express one run's intent; env configures a deployment; the file is the baseline; defaults live in code.
- A default-valued flag must not beat env/file. A changed flag outranks env and file. An explicit `Set`/test override
  outranks all sources.
- Treat empty environment values as unset unless the contract explicitly says otherwise; distinguish "absent" from
  "present but empty" with `IsSet` or a presence type.

## Stdlib `flag`

- Use the standard library `flag` package for simple single-command tools; Cobra/pflag parsing and subcommand UX are
  owned by the `golang-cobra` skill. The rank order is unchanged: only flags set on the command line beat environment or
  file values.
- Use `flag.NewFlagSet(name, flag.ContinueOnError)` instead of the global `flag.CommandLine`; the zero `FlagSet` also
  defaults to `ContinueOnError`. `ExitOnError` calls `os.Exit` and must not be used in tests or library code.
- `FlagSet.Parse` stops at the first non-flag argument or `--`; read positionals with `fs.Args()`. Boolean flags accept
  `-flag` and `-flag=false` and never consume the next argument, so use `-flag=false` to turn one off.
- Detect whether a flag was set with `fs.Visit` (it visits only set flags), not by comparing the parsed value with the
  default; `fs.VisitAll` visits every defined flag. For custom flags, record presence in `flag.Value.Set`.
- Apply changed flags after parsing and explicit overrides last, so explicit > flag > env > file > default holds;
  `fs.Set(name, value)` is the explicit override and test-injection path.
- In tests, parse a fresh `FlagSet` per case with `fs.SetOutput(io.Discard)` or a `bytes.Buffer`; assert the winner,
  unset-vs-empty behavior, and the `--` terminator.

## Test matrix

| Case                            | Expected winner            |
| ------------------------------- | -------------------------- |
| Default only                    | default                    |
| File overrides default          | file                       |
| Env overrides file              | env                        |
| Changed flag overrides env/file | flag                       |
| Unchanged flag at default       | env/file/default, not flag |
| Explicit `Set`/test injection   | explicit override          |

- Table-test each rank and assert the winner, not just that loading succeeded.
- Use `t.TempDir` for files and `t.Setenv` for env; keep tests serial because `t.Setenv` panics under `t.Parallel`.
- Use a fresh parser/flag set per case; do not share mutable global state.
- Test negative cases where a lower rank must lose and where an unset value remains distinct from an explicit empty
  value.

## Checklist

- [ ] One documented rank order; lower sources never win silently.
- [ ] Changed-flag semantics tested; unchanged defaults do not outrank env/file.
- [ ] Unset vs empty values have explicit presence semantics.
- [ ] Every rank has a table test with a fresh parser/flag set.
- [ ] Stdlib `flag` parsing uses a fresh `FlagSet` per parse, detects set flags with `Visit`, and applies explicit
      overrides last.

## Verify

```bash
go test ./...
go vet ./...
```

## Related references

- Read `configuration.md` for the hub to typed config and Viper loading.
- Read `viper-loading.md` for binding flags/env/files and the loader tests.

## Sources

- [Viper package](https://pkg.go.dev/github.com/spf13/viper)
- [`pflag` package](https://pkg.go.dev/github.com/spf13/pflag)
- [`flag` package](https://pkg.go.dev/flag)
- [Viper v1.21.0 release](https://github.com/spf13/viper/releases/tag/v1.21.0)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
