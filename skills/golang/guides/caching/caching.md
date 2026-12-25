# Caching

## Read this when

Adding an in-process or distributed cache, fixing stale data, preventing cache
stampedes, choosing TTLs/invalidation, or reviewing cache failure modes.

**Version:** Go 1.27.x, standard library concepts; package-specific clients (for
example Redis) belong in future `skills/golang-<package>/` skills.

## Hard rules

- Name the source of truth and the cache key. Keys include namespace, version,
  and tenant/authorization scope; never let one tenant read another's entry.
- Cache only data whose staleness is acceptable. Authorization decisions,
  balances, and other correctness-critical values need an explicit invalidation
  or no cache.
- Bound every cache in entries and bytes, set TTLs, and define what happens on
  lookup failure, eviction, and stampede.
- Invalidate or version on writes; do not rely on TTL alone when stale reads can
  violate the contract.
- A cache failure degrades to the source of truth when safe; never turn a cache
  outage into a data-integrity error or leak internal details.
- Treat cached values as data: validate decoded shape/version, clone mutable
  values, and never cache request contexts or secrets without scope.

## Route this topic

| Task or need                                                             | Read                                                                 |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Cache-aside policy, keys, TTLs, invalidation, stampedes, HTTP caching    | [cache-policy-and-invalidation.md](cache-policy-and-invalidation.md) |
| In-process maps, bounded TTL/LRU caches, cleanup, concurrency, and tests | [in-process-caches.md](in-process-caches.md)                         |
| Distributed cache semantics, failures, serialization, and consistency    | [distributed-cache-patterns.md](distributed-cache-patterns.md)       |

Load the hub plus one leaf; add a package skill only for its client API.

## Related references

- Read `../concurrency/worker-pools-and-leaks.md` for singleflight and bounded
  work.
- Read `../observability/observability.md` for cache hit/miss and failure
  metrics.

## Sources

- [`sync.Map`](https://pkg.go.dev/sync#Map)
- [`golang.org/x/sync/singleflight`](https://pkg.go.dev/golang.org/x/sync/singleflight)
- [RFC 9111: HTTP Caching](https://www.rfc-editor.org/rfc/rfc9111)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
