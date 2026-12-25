# Cache Policy and Invalidation

## Read this when

Designing cache-aside behavior, choosing keys/TTLs, preventing stampedes, or
fixing stale reads and invalidation bugs.

**Version:** Go 1.27.x. These policies are package-agnostic; Redis/Memcached
client guidance belongs in a future `golang-<package>` skill.

## Hard rules

- Start with cache-aside: read the cache, load the source on miss, populate
  with a bounded TTL. Writes update the source first, then invalidate or
  version the key.
- Every key is deterministic and namespaced by domain, schema version, and
  tenant/authorization boundary. Hash or encode user input; never concatenate
  it into a key without length/format rules.
- Set expiry plus a maximum size; a TTL is not a memory bound in an
  in-process cache. Add jitter to avoid synchronized expiry.
- Prevent stampedes with `singleflight`/coalescing or a short lease; a cache
  miss must not launch one source query per request.
- Negative-cache only bounded “not found” results for short periods, with a
  reason and tenant scope; never cache transient/internal errors.
- Invalidate on writes, schema changes, and permission changes. When exact
  invalidation is impossible, expose the consistency window and test it.

## Keys, values, and invalidation

- Include the cache generation/version in keys when a deploy changes the
  value shape; do not decode old payloads as new types.
- Store immutable values or clone before returning; callers must not mutate a
  shared cached slice/map (`../safety/bounds-and-limits.md`).
- Prefer deleting a key after a successful write over overwriting it with a
  value from a racing writer. A short TTL is a backstop, not a substitute for
  invalidation.
- For read-modify-write counters/limits, use an atomic store operation or
  accept eventual consistency explicitly; a plain get-then-set has lost
  updates.
- Keep cache keys and value schemas out of logs when they contain PII or
  secrets; log hashed/key metadata instead.

## HTTP caches

- `Cache-Control: no-store` for authenticated or sensitive responses;
  `private` for user-specific responses; `public` only for shareable ones.
- Give shared caches a correct `Vary` key when representation depends on
  headers; do not cache responses that vary on cookies/auth without explicit
  policy.
- Use `ETag`/`Last-Modified` and conditional requests for large or volatile
  resources; handle `304` and validation failures.
- Test cache hits, misses, expiry, explicit invalidation, version rollover,
  stampede coalescing, and a cache backend timeout.

## Checklist

- [ ] Source of truth, key format, TTL, size bound, and staleness window are
      documented.
- [ ] Keys cannot cross tenants or schema versions.
- [ ] Writes invalidate/version; TTL is a backstop, not the only strategy.
- [ ] Misses coalesce; negative caching is short and scoped.
- [ ] Cache failures fall back safely and are observable.

## Related references

- Read `in-process-caches.md` for bounded local storage and cleanup.
- Read `../concurrency/worker-pools-and-leaks.md` for `singleflight` usage.

## Sources

- [`golang.org/x/sync/singleflight`](https://pkg.go.dev/golang.org/x/sync/singleflight)
- [RFC 9111: HTTP Caching](https://www.rfc-editor.org/rfc/rfc9111)
- [MDN: HTTP caching](https://developer.mozilla.org/en-US/docs/Web/HTTP/Caching)
