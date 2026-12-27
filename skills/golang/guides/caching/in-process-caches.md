# In-Process Caches

## Read this when

Implementing a local TTL/LRU cache, using `sync.Map`, cleaning up expired entries, or debugging memory growth and stale
values.

**Version:** Go 1.27.x. `sync.Map` is for specific concurrency shapes, not a general eviction policy;
`runtime.AddCleanup` and weak references are covered in `../safety/object-lifetime.md`.

## Hard rules

- Bound entries and estimated bytes; choose eviction (TTL, LRU, FIFO) and make it observable. An unbounded map is a
  memory leak with extra steps.
- Guard a normal map with a mutex for read-modify-write operations; use `sync.Map` only when keys are mostly stable and
  writes are rare and measured (`../concurrency/synchronization.md`).
- Never store a value that callers can mutate without cloning or an immutable contract.
- Do not let cache hits bypass validation, authorization, or schema checks.
- Stop cleanup goroutines on shutdown and tie them to an owner; avoid a cleanup ticker per cache instance in a hot path.
- Test expiry, eviction, concurrent reads/writes, shutdown, and memory bounds.

## A bounded cache skeleton

```go
type cacheEntry[V any] struct {
	value   V
	expires time.Time
}

type Cache[V any] struct {
	mu      sync.Mutex
	entries map[string]cacheEntry[V]
	max     int
	now     func() time.Time
}

func (c *Cache[V]) Get(key string) (V, bool) {
	now := c.now() // sample before locking; never call time.Now under the lock in production
	c.mu.Lock()
	defer c.mu.Unlock()
	e, ok := c.entries[key]
	if !ok || (!e.expires.IsZero() && !now.Before(e.expires)) {
		delete(c.entries, key)
		var zero V
		return zero, false
	}
	return e.value, true
}
```

- Injection of `now` makes expiry tests deterministic; set it once at construction and sample the clock before taking
  the lock instead of calling `time.Now` under the lock in production.
- Keep the critical section small. Do not copy large values while holding the mutex; take a value snapshot under the
  lock and release before doing work.
- A simple TTL map is not an LRU. If you need LRU, use a library or maintain a bounded list under the same lock; measure
  contention first.
- For single-flight fills, callers must share errors safely and must not receive a canceled request's error for another
  caller; use a short-lived operation context or a package that handles this explicitly.

## Memory and lifecycle

- Estimate value size including slices/maps and set a byte budget, not just an entry count; large values can exhaust
  memory despite a small count.
- Remove expired entries lazily on access plus a bounded periodic sweep; do not scan the whole map on every lookup.
- Invalidate all entries on tenant/schema changes or use a generation in keys; a global `clear` is a write-lock spike,
  so measure it.
- Expose hits, misses, evictions, size, and expired entries; logs belong at startup/shutdown, not per lookup.

## Checklist

- [ ] Cache has entry and byte limits, eviction, TTL, and clock injection.
- [ ] Concurrency uses the right primitive; no unprotected map writes.
- [ ] Values are immutable/cloned and keys are tenant/schema scoped.
- [ ] Cleanup and goroutine lifetime are owned and shut down.
- [ ] Tests cover expiry, eviction, race, and bounded memory behavior.

## Related references

- Read `../concurrency/synchronization.md` for mutexes, atomics, and `sync.Map`.
- Read `cache-policy-and-invalidation.md` for TTL, invalidation, and stampedes.

## Sources

- [`sync.Map`](https://pkg.go.dev/sync#Map)
- [`sync.Mutex`](https://pkg.go.dev/sync#Mutex)
- [`time.Tick` warning](https://pkg.go.dev/time#Tick)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
