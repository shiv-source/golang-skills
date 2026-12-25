# Reconnect and Streaming Tests

## Read this when

Designing client reconnect, backoff, resume tokens, bounded event replay,
heartbeat/proxy timeout tuning, or testing SSE/WebSocket/streaming HTTP behavior
under cancellation, slow consumers, and proxy buffering.

**Version:** Go 1.27.x. `httptest.NewTestServer` and `synctest.Sleep` are Go
1.27; `testing/synctest` is stable since Go 1.25.

## Hard rules

- Clients reconnect with exponential backoff and jitter, a total deadline or
  attempt budget, and resume tokens/`Last-Event-ID`; cap retries and surface
  failures.
- Server replay is bounded and authenticated; never let arbitrary IDs read other
  tenants' events or bypass authorization changes.
- Treat reconnects as at-least-once delivery: assign stable event/message IDs,
  deduplicate on the client, and make side effects idempotent.
- Set heartbeats below proxy/LB idle timeouts and refresh per-connection write
  deadlines; a dead peer must be detected, not left forever.
- Cancel producers and wait for handler/pump goroutines before returning;
  streaming tests must assert cleanup and leak freedom.
- Test through `httptest.NewServer` or `httptest.NewTestServer` with controlled
  time; never use wall-clock sleeps to synchronize.
- Avoid real network I/O inside `testing/synctest` bubbles: blocked network
  reads prevent the bubble from becoming idle. Use in-memory/fake transports
  (`net.Pipe`, `httptest.NewTestServer`) or test network paths outside the
  bubble.

## Reconnect and replay

- Resume from a server-owned cursor (event ID, sequence, or timestamp); keep
  cursors opaque and validate ranges.
- Bound replay by count, bytes, and age; discard old events and require a full
  resync when the cursor is too old or unauthorized.
- Authorize every resume request against current permissions and tenant;
  revoke/rotate credentials and re-check during reconnect.
- Client backoff: jitter to avoid thundering herds, respect `Retry-After` or
  server `retry:` hints, and stop after a budget; expose reconnect state in logs
  and metrics.
- Deduplicate replayed events and handle out-of-order/duplicate delivery
  explicitly; do not assume exactly-once.
- Clear/replace per-connection state on reconnect (sequence trackers, pending
  acks) and bound memory of unacknowledged events.

## Testing streaming behavior

- Build a handler test around `httptest.NewRecorder` for synchronous framing
  and a real `httptest.NewServer` for handshakes, timeouts, flushes, and
  cancellation.
- For timer/heartbeat logic inside a `synctest.Test` bubble, avoid real network
  I/O: provide fake channels/streams and advance virtual time with
  `synctest.Sleep`/`synctest.Wait`.
- Cover origin rejection, auth/size limits, write deadlines, slow consumer
  disconnect, replay bounds/tenant checks, cancellation during write, and
  graceful shutdown.
- Test proxy buffering/compression assumptions in an environment that mirrors
  the deployment when possible; unit tests cannot prove proxy flush behavior.
- Assert no goroutine leaks and run `go test -race ./...`; use `goleak` or the
  `goroutineleak` profile where appropriate
  (`../troubleshooting/hangs-leaks-and-deadlocks.md`).
- Keep tests deterministic: inject clocks/tickers or use `synctest`; avoid
  arbitrary sleeps and timing tolerances.

## Observability and operations

- Measure active connections, queue depth, dropped/coalesced messages, replay
  size, flush latency, reconnect counts, and error rates with bounded labels
  (`../observability/observability.md`).
- Log stream lifecycle transitions (open, close, reconnect, auth failure) with
  request/connection IDs, never tokens or message payloads.
- Tune heartbeat intervals, idle timeouts, and proxy timeouts together; test
  that a heartbeat arrives within the configured idle window.
- Document client retry budget, server replay window, and shutdown drain
  deadline; make them config values rather than hidden constants.

## Checklist

- [ ] Reconnect uses backoff+jitter, a deadline/attempt budget, and opaque
      resume cursors; replay is bounded and tenant/authorization checked.
- [ ] Delivery is idempotent/deduplicated; replayed/duplicate events are safe.
- [ ] Heartbeats fit below proxy idle timeouts and dead peers are detected.
- [ ] Tests cover origin, auth, size limits, deadlines, slow consumers,
      cancellation, replay bounds, shutdown, and goroutine leaks.
- [ ] `synctest` handles timer logic without real I/O; network paths use
      `httptest`; no wall-clock sleeps synchronize tests.
- [ ] Metrics/logs cover reconnect, queue health, and errors with bounded labels
      and no secrets/payloads.

## Related references

- Read `../testing/http-tests.md` for `httptest` mechanics, request construction,
  and synctest integration.
- Read `../observability/observability.md` for metrics, logs, and correlation.

## Sources

- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [`net/http/httptest`](https://pkg.go.dev/net/http/httptest)
- [`go.uber.org/goleak`](https://pkg.go.dev/go.uber.org/goleak)
- [WHATWG: Server-Sent Events](https://html.spec.whatwg.org/multipage/server-sent-events.html)
- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
