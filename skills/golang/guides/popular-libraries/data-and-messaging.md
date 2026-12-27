# Catalog: Data and messaging

## Read this when

Choosing a data or messaging package for a Go 1.27 project.

**Version:** Go 1.27.x; **Reviewed:** 2026-12-25.

## Databases and migrations

| Package                                  | What it does                   | Use when                     | Caveat                                               |
| ---------------------------------------- | ------------------------------ | ---------------------------- | ---------------------------------------------------- |
| `github.com/jackc/pgx/v5`                | PostgreSQL driver and toolkit  | New Postgres work            | Prefer for native/toolkit features; see `golang-pgx` |
| `github.com/lib/pq`                      | `database/sql` Postgres driver | Existing `database/sql` code | No pgx-specific features                             |
| `github.com/go-sql-driver/mysql`         | MySQL driver                   | MySQL                        | Use `database/sql`                                   |
| `github.com/mattn/go-sqlite3`            | SQLite driver                  | SQLite with cgo              | cgo required                                         |
| `modernc.org/sqlite`                     | Pure-Go SQLite                 | SQLite without cgo           | Larger binary                                        |
| `github.com/jmoiron/sqlx`                | `database/sql` helpers         | Struct scanning              | Adds an API layer                                    |
| `github.com/sqlc-dev/sqlc`               | Typed SQL codegen              | Many queries                 | A tool and workflow                                  |
| `github.com/uptrace/bun`                 | Query builder/ORM              | A team already uses Bun      | ORM trade-offs                                       |
| `entgo.io/ent`                           | Entity framework               | A large graph model          | Code generation                                      |
| `gorm.io/gorm`                           | ORM                            | A team already uses GORM     | Hidden queries                                       |
| `github.com/golang-migrate/migrate/v4`   | Migrations                     | A migration CLI              | Many drivers                                         |
| `github.com/pressly/goose/v3`            | Migrations                     | SQL or Go migrations         | Pick one migration tool                              |
| `github.com/redis/go-redis/v9`           | Redis client                   | Redis                        | Context-first API                                    |
| `go.mongodb.org/mongo-driver/v2`         | MongoDB driver                 | MongoDB                      | Use v2; v1 is legacy                                 |
| `github.com/elastic/go-elasticsearch/v8` | Elasticsearch client           | Elasticsearch                | Version match                                        |
| `github.com/meilisearch/meilisearch-go`  | Meilisearch client             | Meilisearch                  | Vendor API                                           |

## Messaging, queues, jobs

| Package                              | What it does                                                 | Use when                                                           | Caveat                                                                |
| ------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `github.com/ThreeDotsLabs/watermill` | Transport-agnostic pub/sub, routers, middleware, CQRS, sagas | A message-driven architecture over Kafka, RabbitMQ, NATS, or Redis | Add the broker transport module; know the broker's delivery semantics |
| `github.com/segmentio/kafka-go`      | Kafka client                                                 | Kafka without cgo                                                  | Consumer-group details                                                |
| `github.com/IBM/sarama`              | Kafka client                                                 | A mature Kafka ecosystem                                           | Larger API                                                            |
| `github.com/nats-io/nats.go`         | NATS client                                                  | NATS                                                               | JetStream has its own API                                             |
| `github.com/rabbitmq/amqp091-go`     | RabbitMQ client                                              | RabbitMQ                                                           | Reconnect handling                                                    |
| `github.com/hibiken/asynq`           | Redis task queue                                             | Background jobs on Redis                                           | Redis dependency                                                      |
| `github.com/riverqueue/river`        | Postgres job queue                                           | Background jobs on Postgres                                        | Postgres dependency                                                   |
| `github.com/robfig/cron/v3`          | Cron scheduler                                               | In-process schedules                                               | Not a distributed scheduler                                           |

## Related references

- Read `../database/database.md` for SQL, pools, transactions, and migrations.
- Read `../ecosystem-packages/ecosystem-packages.md` for dependency policy.

## Sources

- [pkg.go.dev](https://pkg.go.dev)
- Each package repository and release notes
