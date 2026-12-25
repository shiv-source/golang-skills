# Jobs and Queues

## Read this when

Implementing durable workers, job leases, retry policies, dead-letter queues,
cron-like work, or graceful shutdown for background processing.

**Version:** Go 1.27.x, package-agnostic. The broker/job-library API stays in
its package skill.

## Hard rules

- Persist enough job state to resume after a crash: type, version, payload
  reference, attempt count, visibility/lease deadline, and idempotency key.
- Claim work with an atomic lease/visibility operation. A worker that loses its
  lease must stop or fence its writes; do not let two workers commit the same
  side effect.
- Acknowledge on durable completion only. Handle duplicate delivery and
  out-of-order completion explicitly; idempotency belongs in the handler or
  destination, not only in the queue.
- Retry transient failures with bounded exponential backoff and jitter; do not
  retry permanent validation errors. Record the final failure in a DLQ with
  enough context to replay safely.
- Bound worker concurrency, per-job timeout, queue size, and shutdown grace. On
  SIGTERM stop claiming, cancel/allow in-flight work, then exit; never abandon
  an acknowledged job.
- Use a unique job key or transactional enqueue to prevent duplicate work from
  retries of the producer request.

## Lifecycle and retries

```go
ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
defer stop()

for {
	job, err := queue.Claim(ctx)
	if errors.Is(err, context.Canceled) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("claim job: %w", err)
	}
	if err := handleJob(ctx, job); err != nil {
		if retryErr := queue.Retry(ctx, job, err); retryErr != nil {
			return fmt.Errorf("retry job: %w", retryErr)
		}
		continue
	}
	if err := queue.Ack(ctx, job); err != nil {
		return fmt.Errorf("ack job: %w", err)
	}
}
```

- The snippet is a shape: production code must also bound attempts, handle claim
  errors without a tight loop, and let an in-flight handler finish or cancel
  within the shutdown budget.
- Retry policy belongs in one place; handlers classify errors as retryable or
  permanent. A permanent failure should move directly to the DLQ.
- Timeouts must be per attempt and include downstream I/O. A timeout does not
  prove the downstream side effect did not happen; retries still need
  idempotency.

## Scheduling and isolation

- Distinguish a scheduler (decides due work) from a worker (executes it).
  Multiple replicas need a leader lease or an idempotent enqueue, not a local
  ticker per process.
- Cron-like jobs use an explicit timezone and missed-run policy; do not run a
  backlog implicitly after an outage without a cap.
- Use separate queues/worker pools for latency-sensitive and bulk work; bound
  per-tenant work so one tenant cannot exhaust the pool.
- Keep payloads small and reference large blobs from durable storage; encrypt or
  redact secrets before enqueueing.

## Verification

- Test redelivery, duplicate delivery, lease expiry, retry exhaustion, DLQ
  replay, shutdown during a job, and one tenant exceeding its quota.
- Run `go test -race ./...` and check for goroutine leaks
  (`../troubleshooting/hangs-leaks-and-deadlocks.md`).
- Emit job type, queue, attempt, outcome, duration, and age; never emit raw
  payloads or credentials.

## Checklist

- [ ] Job state is durable and a worker can recover after a crash.
- [ ] Claims are atomic/leased; losing a lease stops or fences writes.
- [ ] Handlers are idempotent under duplicate and reordered delivery.
- [ ] Retries are bounded/backed off; permanent failures reach a DLQ.
- [ ] Concurrency, timeouts, tenant quotas, and graceful shutdown are bounded.
- [ ] Metrics and alerts cover depth, age, attempts, failures, and duration.

## Related references

- Read `outbox-and-messaging.md` for transactional enqueue and event consumers.
- Read `../concurrency/worker-pools-and-leaks.md` for bounded workers and leaks.

## Sources

- [`os/signal.NotifyContext`](https://pkg.go.dev/os/signal#NotifyContext)
- [PostgreSQL documentation: SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html)
- [AWS: at-least-once delivery](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues-at-least-once-delivery.html)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
