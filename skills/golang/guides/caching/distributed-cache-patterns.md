# Distributed Cache Patterns

## Read this when

Using Redis/Memcached, coordinating cache invalidation across replicas,
handling cache outages, or deciding whether a distributed lock is safe.

**Version:** Go 1.27.x, package-agnostic. Redis/Memcached client APIs belong
in future `skills/golang-<package>/` skills; this leaf owns semantics.

## Hard rules

- A distributed cache is an optimization, not a source of truth unless the
  product explicitly accepts data loss. Reads must have a source-of-truth
  fallback or a defined failure response.
- Every client call has a timeout, context, and bounded connection/retry
  policy; never let a cache stall block request goroutines indefinitely.
- Version serialized values and reject unknown/incompatible versions. Do not
  let a rolling deploy's old and new writers corrupt each other's entries.
- Scope keys by tenant and authorization context; encrypt or omit sensitive
  values according to the security owner.
- Do not use a cache lock as a correctness guarantee. Leases can expire while
  work is still running; use fencing tokens/version checks or a transaction
  in the source of truth.
- Test backend timeout, partial failure, eviction, reconnect, and rolling
  deploy behavior with a real cache in integration tests.

## Failure semantics

- On timeout/unavailability, choose fail-open (read source) or fail-closed
  (shed) per operation; make it explicit and metric it. Never silently return
  a stale entry as fresh.
- Bound retries and use jitter; do not retry non-idempotent writes blindly.
- Distinguish miss, deserialize error, and backend error in metrics. A
  corrupted entry should be deleted/reloaded, not returned.
- Keep request deadlines dominant: a cache timeout must be shorter than the
  caller's remaining budget and must not trigger nested retries.

## Invalidation across replicas

- Use versioned keys or a generation value rather than trying to delete every
  replica's local cache. Publish invalidation events only when delivery and
  ordering are defined.
- Eventual invalidation means a bounded staleness window; document it and
  ensure writes that must be immediately visible bypass or invalidate the
  cache.
- For read-modify-write counters, use the backend's atomic primitives or the
  source of truth; never a client-side get/set.
- Avoid hot keys; shard or add a cache hierarchy only after measuring
  contention and tail latency.

## Security and operations

- Use TLS/auth, least-privilege credentials, and a private network path;
  rotate credentials without downtime.
- Never put PII/secrets in key names or logs. Redact values in traces.
- Run a warm-up/rollback plan for key migrations; cap memory and eviction
  policy in the cache service.
- Alert on backend errors, latency, evictions, and hit-rate shifts; a cache
  that is down is a capacity incident even when reads still succeed.

## Checklist

- [ ] Cache failure policy and source-of-truth fallback are explicit.
- [ ] Timeouts, bounded retries, context propagation, and connection limits
      cover every client call.
- [ ] Values/keys are versioned, tenant-scoped, and safe to serialize.
- [ ] Invalidation has a defined delivery/consistency model; locks are not
      treated as correctness guarantees.
- [ ] Integration tests cover outage, eviction, reconnect, and deploy rollover.

## Related references

- Read `cache-policy-and-invalidation.md` for key/TTL/stampede policy.
- Read `../networking/stream-sockets.md` for connection lifecycle and deadlines.

## Sources

- [Redis documentation](https://redis.io/docs/latest/)
- [Memcached protocol](https://github.com/memcached/memcached/blob/master/doc/protocol.txt)
- [RFC 9111: HTTP Caching](https://www.rfc-editor.org/rfc/rfc9111)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
