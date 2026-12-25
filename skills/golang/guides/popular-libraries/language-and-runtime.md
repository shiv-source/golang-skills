# Catalog: Language, text, and runtime

## Read this when

Choosing a language, text, or runtime package for a Go 1.27 project.

**Version:** Go 1.27.x; **Reviewed:** 2026-12-25.

## Serialization and encoding

| Package                               | What it does           | Use when                 | Caveat                    |
| ------------------------------------- | ---------------------- | ------------------------ | ------------------------- |
| `google.golang.org/protobuf`          | Protobuf               | Schema-driven messages   | Generated code            |
| `github.com/vmihailenco/msgpack/v5`   | MessagePack            | Compact binary messages  | Check the current major   |
| `github.com/fxamacker/cbor/v2`        | CBOR                   | CBOR protocols           | Standard compliance       |
| `github.com/bytedance/sonic`          | Fast JSON              | A measured JSON hot path | amd64/arm64               |
| `github.com/goccy/go-json`            | JSON alternative       | A measured JSON hot path | Compatibility test        |
| `github.com/go-viper/mapstructure/v2` | Map-to-struct decoding | Config decoding          | Reflection-based          |
| `github.com/spf13/cast`               | Type conversions       | Config values            | Keep conversions explicit |

## Concurrency and resilience

| Package                          | What it does                            | Use when                          | Caveat                       |
| -------------------------------- | --------------------------------------- | --------------------------------- | ---------------------------- |
| `golang.org/x/sync`              | `errgroup`, `semaphore`, `singleflight` | Bounded fan-out and deduplication | `x` package, not stdlib      |
| `github.com/sourcegraph/conc`    | Structured concurrency                  | Panic-safe pools                  | `errgroup` covers much of it |
| `github.com/panjf2000/ants/v2`   | Goroutine pool                          | A measured high-volume pool       | Do not pool for its own sake |
| `github.com/cenkalti/backoff/v6` | Backoff                                 | Retry with a policy               | Bound the attempts           |
| `github.com/sethvargo/go-retry`  | Retry helpers                           | Small retry loops                 | Check maintenance            |
| `github.com/avast/retry-go/v4`   | Retry helpers                           | Simple retry                      | Bound the attempts           |

## Text, HTML, templates

| Package                              | What it does             | Use when                | Caveat                |
| ------------------------------------ | ------------------------ | ----------------------- | --------------------- |
| `github.com/a-h/templ`               | Type-safe HTML templates | A Go-first web UI       | Code generation       |
| `github.com/yuin/goldmark/v2`        | Markdown parser          | Render Markdown         | CommonMark compliance |
| `github.com/microcosm-cc/bluemonday` | HTML sanitizer           | Render user HTML        | Keep the policy tight |
| `github.com/PuerkitoBio/goquery`     | HTML scraping            | Parse untrusted HTML    | Not a browser         |
| `github.com/tidwall/gjson`           | JSON path reads          | Read a large JSON blob  | Not a schema          |
| `github.com/tidwall/sjson`           | JSON edits               | Set a value by path     | Validate the result   |
| `github.com/itchyny/gojq`            | jq in Go                 | Transform JSON          | jq semantics          |
| `github.com/expr-lang/expr`          | Expression evaluation    | User-configurable rules | Sandbox the input     |
| `github.com/yuin/gopher-lua`         | Lua interpreter          | Embedded scripting      | Sandbox the input     |

## Money, IDs, dates

| Package                              | What it does                 | Use when                   | Caveat                     |
| ------------------------------------ | ---------------------------- | -------------------------- | -------------------------- |
| `github.com/shopspring/decimal`      | Arbitrary-precision decimals | Money                      | Store the scale explicitly |
| `uuid`                               | UUIDs                        | IDs                        | Standard library in 1.27   |
| `github.com/oklog/ulid/v2`           | ULIDs                        | Sortable IDs               | Not a UUID                 |
| `github.com/golang-module/carbon/v2` | Date helpers                 | A team already uses Carbon | Check maintenance          |

## Related references

- Read `../language-and-idioms/language-and-idioms.md` for language and generic
  rules.
- Read `../data-json-io/data-json-io.md` for JSON, I/O, time, and UUID.

## Sources

- [pkg.go.dev](https://pkg.go.dev)
- Each package repository and release notes
