# Catalog: CLI and configuration

## Read this when

Choosing a CLI or configuration package for a Go 1.27 project.

**Version:** Go 1.27.x; **Reviewed:** 2026-12-25.

## CLI and terminal

| Package                                 | What it does                    | Use when                             | Caveat                                      |
| --------------------------------------- | ------------------------------- | ------------------------------------ | ------------------------------------------- |
| `github.com/spf13/cobra`                | Command tree, flags, completion | A multi-command CLI                  | Large API; one-command tools can use `flag` |
| `github.com/urfave/cli/v3`              | Lightweight CLI framework       | A small CLI with subcommands         | Check the current major                     |
| `github.com/alecthomas/kong`            | Struct-tag CLI parser           | You want flags derived from a struct | Reflection-based                            |
| `github.com/charmbracelet/bubbletea/v2` | Elm-style TUI                   | An interactive terminal UI           | Check the current major                     |
| `github.com/charmbracelet/lipgloss/v2`  | Terminal styling                | Colors, layout, borders              | Check the current major                     |
| `github.com/charmbracelet/bubbles/v2`   | TUI components                  | Lists, inputs, viewports             | Pairs with Bubble Tea                       |
| `github.com/jedib0t/go-pretty/v6`       | Tables, progress, lists         | Human-readable CLI output            | Presentation only                           |
| `github.com/schollz/progressbar/v3`     | Progress bar                    | A long CLI operation                 | Not for logs                                |

## Configuration

| Package                              | What it does                  | Use when                                | Caveat                                                       |
| ------------------------------------ | ----------------------------- | --------------------------------------- | ------------------------------------------------------------ |
| `github.com/spf13/viper`             | Config from files, env, flags | A large application with layered config | Heavy; watch precedence                                      |
| `github.com/knadh/koanf/v2`          | Pluggable config loader       | You want explicit providers             | More wiring than Viper                                       |
| `github.com/caarlos0/env/v11`        | Environment struct tags       | Container configuration                 | Env-only                                                     |
| `github.com/joho/godotenv`           | `.env` loading                | Local development                       | Do not ship a `.env` with secrets                            |
| `github.com/ilyakaznacheev/cleanenv` | Env plus files                | A small service                         | Check maintenance                                            |
| `github.com/BurntSushi/toml`         | TOML decoder                  | TOML config                             | Decode into a struct                                         |
| `github.com/pelletier/go-toml/v2`    | TOML encoder/decoder          | TOML with marshaling                    | Check the current major                                      |
| `go.yaml.in/yaml/v3`                 | YAML                          | YAML config                             | The maintained home of YAML v3; `gopkg.in/yaml.v3` is frozen |
| `github.com/hashicorp/hcl/v2`        | HCL                           | Terraform-style config                  | Large dependency                                             |

## Related references

- Read `../configuration/configuration.md` for typed config, precedence, and
  Viper.
- Read `../ecosystem-packages/ecosystem-packages.md` for dependency policy.

## Sources

- [pkg.go.dev](https://pkg.go.dev)
- Each package repository and release notes
