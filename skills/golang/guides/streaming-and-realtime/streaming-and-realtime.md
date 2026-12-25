# Streaming and Realtime

## Read this when

Building or reviewing SSE, WebSocket, chunked/streaming HTTP, server push,
long-lived connections, flushing, heartbeats, reconnect, backpressure, or realtime
authorization.

**Version:** Go 1.27.x. Stdlib `net/http` supports streaming via
`ResponseController`; WebSocket is third-party. `http.CrossOriginProtection` is
Go 1.25+. Verify library versions and maintenance before adding one.

## Hard rules

- Never buffer an unbounded stream. Set a maximum message/event size, queue
  depth, connection count, and total request duration or idle timeout.
- Use `http.NewResponseController` for flush, hijack, and write deadlines; check
  every error and never type-assert optional interfaces such as `http.Flusher`.
  `ResponseController` unwraps wrappers instead of hiding methods.
- Set explicit read/write deadlines for long-lived connections. Server
  `ReadTimeout`/`WriteTimeout` can kill streaming responses; use per-connection
  deadlines or `ResponseController` where appropriate.
- Authenticate and authorize before the stream starts. For WebSocket, validate
  the `Origin` allowlist and `Upgrade`; for SSE/EventSource, cookies are sent
  cross-origin subject to SameSite/CORS—validate origin on state-changing or
  data-bearing streams.
- Apply backpressure: slow consumers must not grow memory or goroutines without
  bound. Use bounded channels/queues, write deadlines, and disconnect on
  sustained lag.
- Send heartbeats/keepalives to detect dead peers/proxies; configure intervals
  and timeouts, not magic values.
- Cancel work when the client disconnects (`r.Context()`), stop tickers/timers,
  and wait for goroutines before returning where practical. Do not leak a
  goroutine per connection.
- Do not hand-roll WebSocket framing, permessage-deflate, or SSE escaping when a
  maintained library exists (`../ecosystem-packages/ecosystem-packages.md`).
- Do not log tokens or query-string secrets; browsers cannot set custom headers
  on `EventSource`/WebSocket, so avoid putting long-lived secrets in URLs.

## SSE

- Content type `text/event-stream`, `Cache-Control: no-cache`, and
  `X-Accel-Buffering: no` when a proxy would buffer.
- Use `ResponseController` to flush after each event and set a write deadline:

```go
func events(w http.ResponseWriter, r *http.Request) {
	rc := http.NewResponseController(w)
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.WriteHeader(http.StatusOK)
	if err := rc.Flush(); err != nil {
		return
	}
	// Send events with id:, event:, and data: fields; end each with \n\n.
	if err := rc.SetWriteDeadline(time.Now().Add(writeTimeout)); err != nil {
		return
	}
}
```

- Normalize `\r\n` and `\r` to `\n`, prefix every content line with `data:`,
  emit a blank line per event, and include `id:` for resumable EventSource
  connections; `retry:` controls reconnect delay. Never let untrusted content
  introduce unprefixed `event:`, `id:`, or `retry:` lines.
- Handle `Last-Event-ID` from reconnect requests and bound replay buffers.
- Use `http.MaxBytesReader` on request bodies; limit subscriber count and event
  size; close the stream when the client goes away or the server shuts down.
- Disable response compression for event streams unless it is verified not to
  buffer; proxies/LBs may need configuration. Do not set `Content-Length`.

## WebSocket

- Use a maintained WebSocket library; set `ReadLimit`, read/write deadlines,
  ping/pong handlers, and a bounded send queue per connection.
- Validate `Origin` against an allowlist; do not accept `*` with credentials.
  Authentication can use a cookie on the upgrade or a short-lived ticket—do not
  accept long-lived bearer tokens in query strings.
- One reader and one writer goroutine per connection is the safe pattern; never
  write concurrently to a WebSocket connection. Send pings from the writer or a
  dedicated ticker with write deadlines.
- Treat every message as untrusted: bound size, validate type, decode into
  concrete structs, and rate-limit. Do not trust a client-provided user ID.
- Handle close codes, abnormal closes, and reconnect with backoff/jitter. Do not
  auto-reconnect forever without a cap and visibility into failure.
- For pub/sub fan-out, bound per-connection queues and drop/disconnect slow
  clients; do not block the broadcaster on one slow connection.
- Test upgrades with `httptest.NewServer`; assert origin, size limit, deadlines,
  and cleanup. `synctest` can test timers/heartbeats (`../testing/testing.md`).

## Streaming HTTP responses and requests

- Flush at natural event boundaries, not after every byte; excessive flushes hurt
  throughput. Use `http.NewResponseController` for `Flush` and deadlines.
- Handle `http.ErrAbortHandler`/cancellations by stopping producers; do not write
  a normal error response after headers are sent.
- Bound request bodies (`http.MaxBytesReader`) and stream-parse large uploads
  incrementally with limits; never `io.ReadAll` an unbounded upload (`../data-json-io/data-json-io.md`).
- Compression (gzip) can buffer streams and break SSE/realtime; disable or flush
  explicitly; test with the deployment proxy.
- Set `ReadHeaderTimeout`, `IdleTimeout`, and per-request write deadlines; long
  streams need deadlines refreshed on each write or idle timeout handling.
- Graceful shutdown: stop accepting connections, cancel streams via request
  context, wait with a deadline, then close; do not block forever on a live
  stream (`../http-services/http-services.md`).

## Reconnect, idempotency, and tests

- Clients reconnect with exponential backoff/jitter, an attempt budget, and
  resume tokens/`Last-Event-ID`.
- Server replay is bounded and authenticated; do not let arbitrary IDs read other
  tenants' events.
- Make handlers testable with `httptest.NewServer`; test flush timing with a
  controlled clock/`synctest`, cancellation, slow consumers, and proxy buffering
  assumptions.
- Measure connections, queue depth, dropped messages, flush latency, and error
  rates (`../observability/observability.md`).

## Bad to good

```go
// Bad: unchecked Flusher assertion, unbounded goroutine, no deadlines or cancellation.
func stream(w http.ResponseWriter, r *http.Request) {
	flusher := w.(http.Flusher)
	ch := make(chan string)
	go func() { ch <- expensive(r) }()
	for msg := range ch {
		fmt.Fprintf(w, "data: %s\n\n", msg)
		flusher.Flush()
	}
}
```

```go
// Good: bounded event stream, checked flushing, cancellation, write deadline.
func stream(w http.ResponseWriter, r *http.Request, events <-chan string) {
	const maxEventBytes = 64 << 10
	rc := http.NewResponseController(w)
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.WriteHeader(http.StatusOK)
	if err := rc.Flush(); err != nil {
		return
	}
	for {
		select {
		case <-r.Context().Done():
			return
		case msg, ok := <-events:
			if !ok || len(msg) > maxEventBytes {
				return
			}
			if err := rc.SetWriteDeadline(time.Now().Add(writeTimeout)); err != nil {
				return
			}
			msg = strings.ReplaceAll(msg, "\r\n", "\n")
			msg = strings.ReplaceAll(msg, "\r", "\n")
			for line := range strings.SplitSeq(msg, "\n") {
				if _, err := fmt.Fprintf(w, "data: %s\n", line); err != nil {
					return
				}
			}
			if _, err := fmt.Fprint(w, "\n"); err != nil {
				return
			}
			if err := rc.Flush(); err != nil {
				return
			}
		}
	}
}
```

## Checklist

- [ ] Streaming endpoints bound event/message size, queues, connections, and
      durations; SSE normalizes line endings and prefixes every data line.
- [ ] Flushing uses `ResponseController` with write deadlines; no unchecked
      `Flusher` assertions.
- [ ] Authentication/authorization happen before streaming; origin checks for
      WebSocket/CORS; no tokens in URLs.
- [ ] Backpressure disconnects or drops slow consumers without unbounded growth.
- [ ] Heartbeats, cancellation, cleanup, and graceful shutdown are implemented.
- [ ] Proxies/compression do not buffer streams; deployment behavior tested.
- [ ] Reconnect has backoff/jitter, bounded retries, and safe replay.
- [ ] Tests cover origin rejection, limits, deadlines, cancellation, and leaks.

## Related references

- Read `../http-services/http-services.md` for server timeouts, headers, and shutdown.
- Read `../http-operations/http-operations.md` for client timeouts, retries, and proxy behavior.

## Sources

- [WHATWG: Server-Sent Events](https://html.spec.whatwg.org/multipage/server-sent-events.html)
- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455)
- [`net/http.ResponseController`](https://pkg.go.dev/net/http#ResponseController)
- [`net/http`](https://pkg.go.dev/net/http)
- [MDN: Server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events)
- [MDN: WebSocket API](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
