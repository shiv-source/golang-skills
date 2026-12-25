# WebSocket

## Read this when

Adding or reviewing WebSocket upgrades, authenticated connections, ping/pong
heartbeats, read/write deadlines, bounded send queues, pub/sub fan-out, or close
and reconnect behavior.

**Version:** Go 1.27.x. WebSocket is third-party; verify the chosen library's
current release, maintenance, and Go 1.27 support on pkg.go.dev.

## Hard rules

- Use a maintained WebSocket library; do not hand-roll framing,
  permessage-deflate, masking, or close handshakes.
- Validate `Origin` against an allowlist and let the maintained upgrader
  validate the `Connection`/`Upgrade` handshake; reject invalid upgrades
  explicitly. Do not accept `*` with credentials. Authenticate on upgrade with a
  cookie/session or a short-lived ticket—never a long-lived bearer token in the
  query string.
- Call `SetReadLimit`, set read and write deadlines, ping/pong handlers, and a
  bounded send queue per connection. One reader and one writer goroutine per
  connection is the safe pattern; never write concurrently to a WebSocket
  connection.
- Send pings from the writer or a dedicated ticker with write deadlines; set a
  read deadline and extend it on pong so dead peers are detected.
- Treat every message as untrusted: bound size, validate type, decode into
  concrete structs, rate-limit, and never trust a client-provided user ID.
- Handle close codes, abnormal closes, and reconnect with backoff/jitter and an
  attempt cap; do not auto-reconnect forever without visibility.
- For pub/sub fan-out, bound per-connection queues and drop/disconnect slow
  clients; never block the broadcaster on one slow connection.
- Authorize the subscription before sending data; re-check on reconnect and
  cancel/stop the pump when the connection or server shuts down.

## Connection and message loop

```go
type conn struct {
	ws     *websocket.Conn // chosen maintained library
	send   chan []byte     // bounded
	done   chan struct{}
}

func (c *conn) writeLoop(ctx context.Context) {
	ticker := time.NewTicker(pingInterval)
	defer func() {
		ticker.Stop()
		_ = c.ws.Close()
	}()
	for {
		select {
		case <-ctx.Done():
			return
		case msg, ok := <-c.send:
			if !ok {
				return
			}
			if err := c.ws.SetWriteDeadline(time.Now().Add(writeTimeout)); err != nil {
				return
			}
			if err := c.ws.WriteMessage(websocket.TextMessage, msg); err != nil {
				return
			}
		case <-ticker.C:
			if err := c.ws.SetWriteDeadline(time.Now().Add(writeTimeout)); err != nil {
				return
			}
			if err := c.ws.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}
```

- Run one reader that sets a read limit/deadline, validates frames, and sends
  decoded messages to a bounded handler/queue; if the handler blocks, apply
  backpressure instead of spawning unbounded goroutines.
- Run one writer that owns all writes (data, pings, close frames) and owns the
  send queue. A concurrent writer corrupts frames and is a data race.
- When the reader exits, signal the writer, stop the ticker, and close the
  connection exactly once; drain/abandon the queue deliberately.
- On slow consumers, either coalesce/drop non-critical messages or close the
  connection; never block the pub/sub broadcaster or grow a per-client slice.

## Origin, authentication, and authorization

- Check `Origin` during upgrade against an explicit allowlist; same-origin
  checks must account for proxies and scheme/host normalization.
- Prefer cookie/session auth during the upgrade or a short-lived single-use
  ticket obtained over authenticated HTTP. Query-string tokens leak into logs,
  proxies, and browser history.
- Verify the authenticated principal's access to the room/topic before
  subscribing and before replaying missed messages; enforce tenant boundaries.
- Reject cross-origin upgrades with credentials unless explicitly allowlisted;
  do not rely on CORS for WebSocket authorization.
- Bound handshake headers/body sizes and upgrade rate; apply connection limits
  and authentication rate limits.

## Close, reconnection, and tests

- Use explicit close codes/reasons for normal close, policy violation, and
  server shutdown; handle abnormal closes without assuming a clean close.
- Clients reconnect with exponential backoff and jitter, a maximum attempt
  budget or deadline, and a resume token/sequence number; deduplicate replayed
  messages.
- Servers bound replay per tenant and time window and authenticate resume
  requests; reconnect must not bypass authorization changes.
- Test upgrades with `httptest.NewServer`: assert origin rejection, size limit,
  ping/pong deadlines, concurrent-writer safety, slow-consumer behavior, close
  cleanup, and goroutine leaks. `synctest` can test heartbeat timers.
- Run `go test -race ./...` for every connection/pump change; inspect
  `../testing/http-tests.md` for HTTP test mechanics.

## Checklist

- [ ] A maintained library handles framing; `SetReadLimit`, deadlines,
      ping/pong, and bounded per-connection queues are set.
- [ ] One reader and one writer own their sides; no concurrent writes.
- [ ] Origin allowlist and upgrader handshake validation are enforced; upgrade
      auth uses cookies/tickets, not long-lived query-string tokens;
      authorization happens before data/replay.
- [ ] Messages are bounded, validated, decoded into concrete types,
      rate-limited, and never trust client identity.
- [ ] Slow consumers are dropped/coalesced without blocking broadcast or growing
      memory; shutdown stops pumps and closes connections.
- [ ] Close/reconnect has backoff, jitter, attempt limits, bounded replay, and
      tests for origin, limits, deadlines, leaks, and race safety.

## Related references

- Read `../security/security.md` for trust boundaries, auth, and secret
  handling.
- Read `reconnect-and-tests.md` for reconnect policy, bounded replay, and test
  coverage.

## Sources

- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455)
- [MDN: WebSocket API](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API)
- [WHATWG: WebSocket](https://websockets.spec.whatwg.org/)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
