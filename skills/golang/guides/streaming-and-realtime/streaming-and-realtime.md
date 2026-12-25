# Streaming and Realtime

## Read this when

Building or reviewing SSE, WebSocket, chunked/streaming HTTP, server push,
long-lived connections, flushing, heartbeats, reconnect, backpressure, or
realtime authorization.

**Version:** Go 1.27.x. Stdlib `net/http` supports streaming via
`ResponseController`; WebSocket is third-party. `http.CrossOriginProtection` is
Go 1.25+. Verify library versions and maintenance before adding one.

## Hard rules

- Never buffer an unbounded stream. Set a maximum message/event size, queue
  depth, connection count, and total request duration or idle timeout.
- Use `http.NewResponseController` for flush, hijack, and write deadlines; check
  every error and never type-assert optional interfaces such as `http.Flusher`.
- Set explicit read/write deadlines for long-lived connections. Server
  `ReadTimeout`/`WriteTimeout` can kill streaming responses; use per-connection
  deadlines or `ResponseController` where appropriate.
- Authenticate and authorize before the stream starts; validate WebSocket
  `Origin` and the `Connection`/`Upgrade` handshake via the maintained upgrader,
  and validate origin for SSE/EventSource streams that carry data or state
  changes.
- Apply backpressure: slow consumers must not grow memory or goroutines without
  bound. Use bounded queues, write deadlines, and disconnect on sustained lag.
- Send heartbeats/keepalives, cancel work when the client disconnects, stop
  timers/tickers, and wait for goroutines before returning where practical.
- Do not hand-roll WebSocket framing, permessage-deflate, or SSE escaping when a
  maintained library exists (`../ecosystem-packages/ecosystem-packages.md`).
- Do not log tokens or query-string secrets; avoid long-lived secrets in URLs.

## Route this topic

| Task or need                                                                              | Read                                             |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------ |
| SSE framing, headers, flush/deadline, Last-Event-ID/replay, proxy buffering, Bad/Good     | [sse.md](sse.md)                                 |
| WebSocket library, origin/ticket auth, read limits/deadlines, ping/pong, bounded queues   | [websocket.md](websocket.md)                     |
| ResponseController, streaming HTTP requests/responses, full duplex, compression, shutdown | [streaming-http.md](streaming-http.md)           |
| Reconnect/backoff/idempotency, bounded replay, synctest/httptest, proxy and leak tests    | [reconnect-and-tests.md](reconnect-and-tests.md) |

Load the hub plus one leaf; add a second leaf only for a cross-layer review.

## Related references

- Read `../http-services/http-services.md` for server timeouts, headers, and
  shutdown.
- Read `../http-operations/http-operations.md` for client timeouts, retries, and
  proxy behavior.

## Sources

- [WHATWG: Server-Sent Events](https://html.spec.whatwg.org/multipage/server-sent-events.html)
- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455)
- [`net/http.ResponseController`](https://pkg.go.dev/net/http#ResponseController)
- [`net/http`](https://pkg.go.dev/net/http)
- [MDN: Server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events)
- [MDN: WebSocket API](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
