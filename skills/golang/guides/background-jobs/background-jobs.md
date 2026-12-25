# Background Jobs and Messaging

## Read this when

Designing durable jobs, workers, queues, transactional outbox, event consumers,
retries, dead-letter handling, or graceful worker shutdown.

**Version:** Go 1.27.x, package-agnostic. Broker/client APIs (Kafka, NATS, SQS,
River, Redis) belong in future `skills/golang-<package>/` skills.

## Hard rules

- Choose in-process work only for loss-tolerant tasks. Durable jobs need
  persisted state, acknowledgement/visibility semantics, and a recovery path.
- Assume at-least-once delivery: every consumer is idempotent, keyed by a stable
  business/idempotency ID, and safe under redelivery and reordering.
- Acknowledge only after the work is durably complete. Bound retries, record
  attempts, and route poison messages to a dead-letter path with an operator
  workflow.
- Every worker has a timeout, concurrency limit, context cancellation, and
  graceful shutdown budget. Never inherit an HTTP request context for work that
  outlives the request.
- Messages are versioned data: reject unknown schema versions explicitly, evolve
  compatibly, and never log payloads/secrets by default.
- Observe queue depth, age, attempts, failures, DLQ size, and processing
  duration; alert on stalled or growing work, not just process liveness.

## Route this topic

| Task or need                                                        | Read                                               |
| ------------------------------------------------------------------- | -------------------------------------------------- |
| Durable jobs, leases, retries, DLQ, idempotency, workers, schedules | [jobs-and-queues.md](jobs-and-queues.md)           |
| Transactional outbox, events, ordering, schema evolution, consumers | [outbox-and-messaging.md](outbox-and-messaging.md) |

Load the hub plus one leaf; add a second only for an end-to-end design.

## Related references

- Read `../architecture/architecture.md` for boundaries and side-effect ports.
- Read `../context/context.md` for cancellation and detached-work contexts.

## Sources

- [Go concurrency patterns](https://go.dev/doc/effective_go#concurrency)
- [PostgreSQL documentation: SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html)
- [Kafka documentation](https://kafka.apache.org/documentation/)
- [CloudEvents specification](https://cloudevents.io/)
