# Server-Sent Events

## Read this when

Serving SSE/EventSource streams, resumable events with `Last-Event-ID`, bounded replay, flush/deadline behavior, proxy
buffering, or SSE escaping.

**Version:** Go 1.27.x. Use `http.NewResponseController` for flushing and write deadlines; `http.CrossOriginProtection`
is Go 1.25+.

## Hard rules

- Use `Content-Type: text/event-stream`, `Cache-Control: no-cache`, and `X-Accel-Buffering: no` when a proxy would
  buffer; do not set `Content-Length`.
- Flush after each event with `ResponseController` and check the error; set a write deadline before writing.
  `ResponseController` unwraps wrapped response writers. After `Hijack`, the handler owns the returned `net.Conn` and
  must set deadlines/close it directly; the server library no longer manages it.
- Normalize `\r\n` and `\r` to `\n`, prefix every content line with `data:` plus one space, emit a blank line per event,
  and include `id:` only from trusted server state. Never let untrusted content introduce unprefixed `event:`, `id:`, or
  `retry:` lines.
- Handle `Last-Event-ID` from reconnect requests and bound replay buffers by size, age, and tenant; never let arbitrary
  IDs read another tenant's events.
- Use `http.MaxBytesReader` on request bodies, limit subscriber count and event size, and close the stream on client
  disconnect or server shutdown.
- Disable response compression unless verified not to buffer; proxies/LBs may need explicit streaming/flush
  configuration.
- Authenticate/authorize before writing headers; validate origin for data-bearing or state-changing streams, subject to
  SameSite/CORS behavior.
- Stop tickers/timers and exit the handler when `r.Context()` is done.

## Headers, flushing, and framing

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

- Event fields are line-oriented; a data value may span multiple `data:` lines joined by newlines. Prefix each line of
  an untrusted multiline value individually so it cannot inject `event:`/`id:`/`retry:`.
- `id:` becomes the client's `Last-Event-ID` on reconnect; generate it from a server-owned monotonic cursor or event ID,
  never from user input.
- `retry:` sets the client's reconnect delay in milliseconds; choose a bounded server-side default and still apply
  client backoff/jitter.
- Comment lines (`: heartbeat\n\n`) keep intermediaries alive without dispatching an event; set the interval below proxy
  idle timeouts.
- Do not write a normal error response after headers/events are sent; stop and let the connection close. To abort
  mid-response, panic with the sentinel `http.ErrAbortHandler`; otherwise return.

## Replay, limits, and proxies

- Authorize the stream before subscribing; re-check access for replay keys so a reconnect cannot cross tenants or roles.
- Bound replay by event count/bytes and age; discard oldest events and tell clients to resync when the cursor is too
  old.
- Cap concurrent subscribers and per-subscriber queue depth; drop the connection or coalesce events when a client cannot
  keep up.
- Use a write deadline per event and a heartbeat deadline; a slow client must not pin a goroutine or grow memory
  forever.
- Compression can buffer SSE: disable gzip/br middleware for this route or verify flush support; test through the real
  reverse proxy/LB when possible.
- `http.CrossOriginProtection` does not protect GET SSE streams: it always allows safe methods and requests lacking
  `Origin`/`Sec-Fetch-Site`. Require an explicit Origin allowlist/CORS policy and authenticate/authorize before
  streaming data; never put state changes in a GET stream.

## Bad to good

```go
// Partial: imports fmt and net/http; events is the caller's event channel.
// Bad: unchecked Flusher assertion, no cancellation, event-size limit, escaping, or write deadline.
func stream(w http.ResponseWriter, r *http.Request, events <-chan string) {
	flusher := w.(http.Flusher)
	for msg := range events {
		fmt.Fprintf(w, "data: %s\n\n", msg)
		flusher.Flush()
	}
}
```

```go
// Partial: imports fmt, net/http, strings, and time; events is the caller's event channel.
// Good: bounded event stream, checked flushing, cancellation, write deadline.
func stream(w http.ResponseWriter, r *http.Request, events <-chan string) {
	const (
		maxEventBytes = 64 << 10
		writeTimeout  = 10 * time.Second
	)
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

- [ ] Headers are `text/event-stream`, `no-cache`, and proxy-buffering aware; no `Content-Length`; compression is
      disabled or verified.
- [ ] Every event line is escaped/prefixed, line endings normalized, events end with a blank line, and only trusted
      state sets `id:`/`retry:`.
- [ ] Flushing uses `ResponseController` with checked write deadlines and client-disconnect cancellation.
- [ ] Replay is authenticated, tenant-scoped, bounded, and tested with stale and forged `Last-Event-ID` values.
- [ ] Subscribers, queues, event size, and durations are bounded; slow clients are disconnected without goroutine
      growth.
- [ ] Proxies/compression and reconnect behavior are tested end to end.

## Related references

- Read `../http-services/http-services.md` for server timeouts, headers, and shutdown.
- Read `reconnect-and-tests.md` for reconnect, bounded replay, and test strategy.

## Sources

- [WHATWG: Server-Sent Events](https://html.spec.whatwg.org/multipage/server-sent-events.html)
- [MDN: Server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events)
- [`net/http.ResponseController`](https://pkg.go.dev/net/http#ResponseController)
- [`http.CrossOriginProtection`](https://pkg.go.dev/net/http#CrossOriginProtection)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
