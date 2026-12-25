# Outbox and Messaging

## Read this when

Publishing events after a database commit, consuming messages from a broker,
handling ordering or schema evolution, or choosing an outbox/inbox design.

**Version:** Go 1.27.x, package-agnostic. Broker/client APIs belong in future
`skills/golang-<package>/` skills.

## Hard rules

- Do not publish an event and commit the database write as two independent
  operations. Use a transactional outbox or an equivalent atomic mechanism
  when both must happen.
- The outbox writer and publisher are separate: a relay claims committed rows,
  publishes with the event ID as idempotency key, and marks them sent only
  after acknowledgement.
- Consumers assume duplicate and out-of-order delivery. Use an inbox/dedupe
  table or idempotent state transition keyed by event ID, and make replay safe.
- Messages carry an explicit event type, version, schema identifier, and
  correlation/causation IDs. Do not use unversioned Go structs as the wire
  contract.
- Ordering is per partition/key, not global. If order matters, use one
  partition key and document the scope; do not rely on broker delivery order
  across keys.
- Poison messages go to a DLQ or quarantine after a bounded attempt count.
  Do not block a partition forever on one malformed event.

## Outbox flow

1. In the same transaction as the business write, insert an outbox row with a
   unique event ID, type, payload, and created time.
2. A publisher claims rows using `FOR UPDATE SKIP LOCKED` or a lease; it may
   publish the same row again after a crash, which is acceptable only because
   consumers are idempotent.
3. After broker acknowledgement, mark the row published or delete it. Keep
   enough retention to replay after an incident.
4. Monitor oldest unpublished age; an outbox that grows is a delivery outage.

```go
type OutboxEvent struct {
	ID          string
	Type        string
	Version     int
	Payload     []byte
	CreatedAt   time.Time
	PublishedAt *time.Time
}
```

- Store payload references for large blobs; keep transactional rows small.
- Validate the event schema on both write and consume; reject unknown major
  versions explicitly.
- Add a schema registry or generated types only if it fits the team; either
  way, version and test compatibility.

## Consumer design

- Validate type/version before decoding into a domain type; unknown fields
  and future versions follow the documented forward-compatibility policy.
- Apply the state transition and inbox dedupe in one transaction when the
  destination is the same database.
- Side effects outside the destination transaction (email, payment, webhook)
  need their own outbox/idempotency key; a consumer retry must not duplicate
  them.
- Bound in-flight messages, batch size, and prefetch; fail health checks when
  the consumer cannot make progress.
- Test duplicate delivery, crash before mark-sent, reorder across keys,
  unknown schema version, DLQ replay, and replay after retention.

## Checklist

- [ ] Business write and outbox insert share one transaction.
- [ ] Publisher is retry-safe; consumers dedupe by event ID.
- [ ] Events carry type/version/schema/correlation metadata.
- [ ] Ordering scope and partition key are explicit.
- [ ] Poison messages and unknown versions have a bounded path.
- [ ] Tests cover duplicate delivery, crash before mark-sent, and replay.

## Related references

- Read `jobs-and-queues.md` for retries, leases, and worker shutdown.
- Read `../database/database.md` for transactions, locking, and migrations.

## Sources

- [microservices.io: Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html)
- [CloudEvents specification](https://cloudevents.io/)
- [Kafka documentation](https://kafka.apache.org/documentation/)
- [PostgreSQL documentation: SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html)
