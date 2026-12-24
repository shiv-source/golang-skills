# Popular Libraries

## Read this when

Choosing a popular third-party Go library, comparing it with a standard-library
alternative, or replacing an abandoned dependency. Policy and selection rules
are in `ecosystem-packages.md`.

**Version:** Go 1.27.x; **Reviewed:** 2026-12-25. Verify the current version,
maintenance, license, and security on pkg.go.dev before adding.

## Hard rules

- Standard library first. Go 1.27 includes `encoding/json/v2`, `jsontext`,
  `uuid`, `crypto/mldsa`, `os.Root`, and `errors.AsType`; do not add a library
  for what the standard library now covers.
- Prefer the latest stable release compatible with Go 1.27.x; verify
  maintenance, releases, license, security policy, and dependency tree. This
  list is a starting point, not an endorsement.
- One framework per job: follow an existing repository choice and never add a
  second framework for the same task.
- Treat the reviewed date as a warning: package versions and maintenance change.
- Keep policy, defaults, and dependency-version rules in `ecosystem-packages.md`;
  detailed category lists live in `catalog/`.

## CLI and configuration

| Package | Use | Caveat |
| --- | --- | --- |
| `github.com/spf13/cobra` | Multi-command CLI, flags, completion | Large API; simple tools can use `flag` |
| `github.com/urfave/cli/v3` | Lightweight CLI framework | Check current major |
| `github.com/alecthomas/kong` | Struct-tag CLI parser | Reflection-based |
| `github.com/charmbracelet/bubbletea` | Interactive TUI | Check current major |
| `github.com/charmbracelet/lipgloss` | Terminal styling/layout | Pairs with Bubble Tea |
| `github.com/spf13/viper` | Layered config | Heavy; document precedence |
| `github.com/knadh/koanf/v2` | Pluggable config providers | More wiring |
| `github.com/caarlos0/env/v11` | Environment struct tags | Env-only |
| `github.com/BurntSushi/toml` | TOML decode | Decode into structs |
| `go.yaml.in/yaml/v3` | YAML | Maintained home of YAML v3 |

## HTTP, API, auth, validation

| Package | Use | Caveat |
| --- | --- | --- |
| `github.com/go-chi/chi/v5` | Groups/middleware on `net/http` | Stdlib mux covers many cases |
| `github.com/labstack/echo/v5` | Web framework default | Requires `golang-echo` skill |
| `github.com/gofiber/fiber/v3` | High-throughput framework | Not `net/http`-compatible |
| `github.com/gin-gonic/gin` | Existing Gin code | Framework lock-in |
| `github.com/go-resty/resty/v2` | Client helpers | `net/http` is enough for simple calls |
| `github.com/hashicorp/go-retryablehttp` | Idempotent retries/backoff | Never retry unsafe requests blindly |
| `github.com/sony/gobreaker` | Circuit breaker | Add only with a failure budget |
| `github.com/coder/websocket` | Context-aware WebSocket | Smaller ecosystem |
| `github.com/rs/cors` | CORS middleware | Never `*` with credentials |
| `github.com/go-playground/validator/v10` | Struct validation | Tags are not type-safe |
| `github.com/santhosh-tekuri/jsonschema/v6` | JSON Schema | Schema version matters |
| `github.com/golang-jwt/jwt/v5` | JWT parsing/signing | Validate algorithm/claims |
| `github.com/coreos/go-oidc/v3` | OIDC discovery/verification | Pair with `x/oauth2` |
| `golang.org/x/oauth2` | OAuth2 client | PKCE/state required |
| `github.com/go-jose/go-jose/v4` | JOSE/JWE/JWS | Check current major |
| `github.com/casbin/casbin/v2` | Authorization policies | Policy storage/ownership |

## Data, databases, messaging

| Package | Use | Caveat |
| --- | --- | --- |
| `github.com/jackc/pgx/v5` | New PostgreSQL work | Prefer over `lib/pq` |
| `github.com/lib/pq` | Legacy PostgreSQL | Maintenance mode |
| `github.com/go-sql-driver/mysql` | MySQL | Use `database/sql` |
| `modernc.org/sqlite` | Pure-Go SQLite | Larger binary |
| `github.com/mattn/go-sqlite3` | SQLite with cgo | cgo required |
| `github.com/sqlc-dev/sqlc` | Typed SQL codegen | Regenerate in CI |
| `github.com/pressly/goose/v3` | Migrations | Pick one migration tool |
| `github.com/golang-migrate/migrate/v4` | Migration CLI | Many drivers |
| `github.com/redis/go-redis/v9` | Redis | Context-first API |
| `github.com/segmentio/kafka-go` | Kafka without cgo | Consumer-group details |
| `github.com/IBM/sarama` | Mature Kafka ecosystem | Larger API |
| `github.com/nats-io/nats.go` | NATS | JetStream has its own API |
| `github.com/rabbitmq/amqp091-go` | RabbitMQ | Reconnect handling |
| `github.com/hibiken/asynq` | Redis jobs | Redis dependency |
| `github.com/riverqueue/river` | Postgres jobs | Postgres dependency |

## Observability and testing

| Package | Use | Caveat |
| --- | --- | --- |
| `log/slog` | Structured logging | Standard library default |
| `go.uber.org/zap` | Measured logging hot path | More API surface |
| `github.com/rs/zerolog` | High-volume logs | Chaining style |
| `github.com/prometheus/client_golang` | Prometheus metrics | Cardinality risk |
| `go.opentelemetry.io/otel` | Traces/metrics | Significant setup |
| `github.com/stretchr/testify` | Assertions | Do not overuse `mock` |
| `github.com/google/go-cmp` | Diffing structs | Use `cmp.Diff` in failures |
| `go.uber.org/mock` | Generated mocks | Prefer small fakes |
| `github.com/testcontainers/testcontainers-go` | Real DB/Redis tests | Docker required |
| `github.com/brianvoe/gofakeit/v7` | Test fixtures | Never in production |

## Language, serialization, runtime, IDs

| Package | Use | Caveat |
| --- | --- | --- |
| `google.golang.org/protobuf` | Protobuf runtime | Generated code |
| `github.com/vmihailenco/msgpack/v5` | MessagePack | Check current major |
| `github.com/fxamacker/cbor/v2` | CBOR | Standard compliance |
| `github.com/bytedance/sonic` | Measured JSON hot path | Architecture limits |
| `github.com/goccy/go-json` | JSON alternative | Compatibility test |
| `golang.org/x/sync` | `errgroup`, `semaphore`, `singleflight` | `x` package, not stdlib |
| `github.com/cenkalti/backoff/v5` | Retry/backoff policy | Bound attempts/deadline |
| `github.com/a-h/templ` | Type-safe HTML templates | Code generation |
| `github.com/yuin/goldmark` | Markdown parser | CommonMark compliance |
| `github.com/microcosm-cc/bluemonday` | HTML sanitizer | Keep policy tight |
| `github.com/tidwall/gjson` | Large JSON reads | Not a schema |
| `github.com/shopspring/decimal` | Money decimals | Store scale explicitly |
| `uuid` | UUIDs | Standard library in Go 1.27 |
| `github.com/oklog/ulid/v2` | Sortable IDs | Not a UUID |

## Files, archives, cloud

| Package | Use | Caveat |
| --- | --- | --- |
| `github.com/fsnotify/fsnotify` | File watching | Platform limits |
| `github.com/spf13/afero` | Filesystem abstraction | Adds abstraction |
| `github.com/klauspost/compress` | Faster compression | Benchmark first |
| `github.com/mholt/archives` | Archive formats | Check current major |
| `github.com/gabriel-vasile/mimetype` | Upload MIME detection | Sniffing is not trust |
| `github.com/aws/aws-sdk-go-v2` | AWS SDK | Large dependency; use needed services |
| `cloud.google.com/go` | Google Cloud | Per-service modules |
| `github.com/Azure/azure-sdk-for-go/sdk` | Azure SDK | Per-service modules |
| `github.com/stripe/stripe-go/v83` | Stripe API | Check current major |
| `github.com/google/go-github/v70` | GitHub API | Check current major |
| `github.com/minio/minio-go/v7` | S3-compatible storage | Verify server/license details |

## Bad to good

```go
// Bad: adds old dependencies for standard-library capabilities.
package sample

import (
	"github.com/google/uuid"
	"github.com/pkg/errors"
)

func newID(err error) (string, error) {
	id := uuid.New()
	if err != nil {
		return "", errors.Wrap(err, "load user")
	}
	return id.String(), nil
}
```

```go
// Good: Go 1.27 standard packages cover IDs and error wrapping.
package sample

import (
	"fmt"
	"uuid"
)

func newID(err error) (string, error) {
	id := uuid.New()
	if err != nil {
		return "", fmt.Errorf("load user: %w", err)
	}
	return id.String(), nil
}
```

## Checklist

- [ ] Standard library cannot meet the need; Go 1.27 replacements considered.
- [ ] Latest stable Go 1.27.x-compatible release verified; maintenance/license/
      security checked; no second framework per job.
- [ ] Dependency purpose recorded and transitive tree reviewed.
- [ ] `go mod tidy`, tests, `go vet`, and `govulncheck` pass.

## Related references

- Read `security.md` for supply-chain, trust-boundary, and vulnerability rules.
- Read `ecosystem-packages.md` for dependency policy and defaults.

## Sources

- [pkg.go.dev](https://pkg.go.dev)
- [Go module index](https://index.golang.org)
- [Go security best practices](https://go.dev/doc/security/best-practices)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- Each package repository and release notes
- [Awesome Go](https://github.com/avelino/awesome-go) (community list; not curated for stability)
