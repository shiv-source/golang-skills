# Catalog: Observability and testing

## Read this when

Choosing an observability or testing package for a Go 1.27 project.

**Version:** Go 1.27.x; **Reviewed:** 2026-12-27.

## Logging, metrics, tracing

| Package                               | What it does             | Use when                    | Caveat                     |
| ------------------------------------- | ------------------------ | --------------------------- | -------------------------- |
| `log/slog`                            | Structured logging       | Almost always               | Standard library           |
| `go.uber.org/zap`                     | High-performance logger  | A measured logging hot path | More API surface           |
| `github.com/rs/zerolog`               | Zero-allocation logger   | High-volume structured logs | Chaining style             |
| `github.com/sirupsen/logrus`          | Legacy structured logger | Existing code only          | Prefer `slog` for new code |
| `github.com/prometheus/client_golang` | Prometheus metrics       | A Prometheus deployment     | Cardinality is a risk      |
| `go.opentelemetry.io/otel`            | Tracing and metrics      | Distributed tracing         | Significant setup          |
| `github.com/getsentry/sentry-go`      | Error reporting          | Sentry                      | Vendor dependency          |
| `github.com/DataDog/dd-trace-go/v2`   | Datadog tracing          | Datadog                     | Vendor dependency          |

## Testing and test data

| Package                                       | What it does              | Use when                     | Caveat                                            |
| --------------------------------------------- | ------------------------- | ---------------------------- | ------------------------------------------------- |
| `github.com/stretchr/testify`                 | Assertions and mocks      | Readable assertions          | Do not overuse `mock`                             |
| `github.com/google/go-cmp`                    | Deep comparison and diffs | Struct comparisons           | Use `cmp.Diff` in failures                        |
| `github.com/onsi/ginkgo/v2`                   | BDD test runner           | A BDD suite                  | Extra layer over `testing`                        |
| `github.com/onsi/gomega`                      | BDD matchers              | Pairs with Ginkgo            | Extra dependency                                  |
| `go.uber.org/mock`                            | Generated mocks           | Interface doubles            | Prefer a small fake                               |
| `github.com/vektra/mockery/v3`                | Mock generator            | Many interfaces              | A tool, not a runtime dep                         |
| `github.com/testcontainers/testcontainers-go` | Container fixtures        | Real Postgres/Redis in tests | Docker required                                   |
| `github.com/ory/dockertest/v3`                | Container fixtures        | A lighter container harness  | Docker required                                   |
| `github.com/DATA-DOG/go-sqlmock`              | SQL mocks                 | Unit-testing queries         | Does not test SQL semantics                       |
| `github.com/pashagolub/pgxmock/v6`            | pgx mocks                 | pgx unit tests               | Wraps pgx v5; v5/v6 bump is independent of pgx v5 |
| `github.com/brianvoe/gofakeit/v7`             | Fake data                 | Test fixtures                | Do not use in production                          |

## Related references

- Read `../testing/testing.md` for test structure, fakes, and fuzzing.
- Read `../observability/observability.md` for logs, metrics, traces, and health.

## Sources

- [pkg.go.dev](https://pkg.go.dev)
- Each package repository and release notes
