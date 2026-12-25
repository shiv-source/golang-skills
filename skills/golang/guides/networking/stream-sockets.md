# Stream Sockets

## Read this when

Implementing TCP/Unix listeners, accept loops, connection deadlines, keepalive
or Nagle tuning, partial read/write handling, graceful connection close, or
in-memory `net.Pipe` tests.

**Version:** Go 1.27.x. Use standard-library `net` with `context.Context`;
`net.ListenConfig` and `net.Dialer` take context and configure deadlines/
keepalives.

## Hard rules

- Pass a context to `ListenConfig.Listen` and `DialContext`; set explicit connect,
  read, and write deadlines. A bare `net.Dial` can hang indefinitely.
- Always close listeners and connections on every path; use `defer`, check close
  errors when a write/close failure matters, and stop accept loops on shutdown.
- Bound accepted connections, per-connection goroutines, buffer sizes, and
  message sizes. Never spawn an unbounded goroutine per connection without a
  limit/semaphore.
- Set both connection deadlines and idle timeouts; refresh deadlines before each
  I/O operation on long-lived connections. `SetDeadline` sets both read and write
  deadlines; zero means no timeout.
- `conn.Read`/`Write` may return partial counts with an error; use `io.ReadFull`,
  `io.WriteString`, or `bufio` helpers for framed protocols. Never assume one
  write sends the whole message.
- Close both ends gracefully where the protocol requires it (`CloseWrite` for
  TCP FIN) and always `Close` to release file descriptors.
- Track connection ownership; a goroutine reading a connection must exit when
  the connection is closed or context canceled.
- Do not expose raw peer data or addresses in logs; bound framing/length-prefix
  sizes before allocation.

## Listeners, accept loops, and shutdown

- Use `net.ListenConfig.Listen(ctx, ...)` for context-aware listener creation;
  `Close` on shutdown and check `errors.Is(err, net.ErrClosed)` to exit accept
  loops cleanly.
- Bound `Accept` with a semaphore or worker pool. On overload, reject or close
  immediately rather than queueing unboundedly.
- Enable TCP keepalive deliberately (`net.Dialer.KeepAlive`,
  `net.ListenConfig.KeepAlive`, or `net.TCPConn.SetKeepAlive*`) when idle
  connections cross firewalls/LBs; set intervals consistent with infrastructure.
- Disable Nagle only after measuring latency; `TCP_NODELAY` is already on for
  `net/http` and many libraries. Do not tune socket options blindly.
- Use `SO_REUSEPORT` only with a library/syscall when scaling listeners is
  measured; standard `net.Listen` behavior is safer by default.
- For graceful shutdown, stop accepting, close the listener, cancel connection
  contexts, cancel reads/writes via deadlines/Close, wait for handlers within a
  bounded grace period, then close remaining connections.
- Set an accept deadline if you need to wake an accept loop periodically; handle
  timeout errors without busy-spinning.
- Track active connection count and accept errors; cap them and alert on
  saturation (`../observability/observability.md`).

## Deadlines, framing, and partial I/O

- `SetReadDeadline`/`SetWriteDeadline` bound each phase; refresh before each
  read/write on long-lived connections and avoid a single stale connection-wide
  deadline.
- Use `io.ReadFull` for fixed-size headers, check `io.ErrUnexpectedEOF`, and
  bound length prefixes before allocating. Use `bufio.Reader`/`Writer` with
  explicit buffer limits where appropriate.
- On `Read`, handle `n > 0` before `err != nil` so final bytes are processed;
  on `Write`, loop or use `io.Copy` for short writes.
- Treat timeouts as retryable only per protocol/request policy; set a total
  request deadline and do not retry forever. Distinguish permanent errors
  (invalid address, permission) from transient ones.
- Close or half-close connections in protocol order: `CloseWrite` sends FIN
  while still reading; `Close` releases the descriptor. Most callers should
  simply `Close`.
- Verify the peer's identity/TLS state before trusting application data; use
  `tls.Conn.HandshakeContext` with a deadline.

## Unix sockets and tests

- For Unix sockets, set appropriate permissions (restrictive mode for local
  trust boundaries), remove stale socket files safely only after confirming no
  live listener, and keep paths short. The socket path is a local trust
  boundary; do not expose it to untrusted users.
- Clean up socket files on normal shutdown; avoid unlinking a socket owned by a
  newer live process.
- Use `net.Pipe` in tests for synchronous in-memory connections; it has no
  buffering by default, so tests must read/write concurrently or use deadlines
  to avoid deadlock.
- Tests cover timeouts, cancellation, partial reads/writes, closed listeners
  (`net.ErrClosed`), slow peers, connection limits, half-close, and shutdown
  cleanup; run `go test -race ./...`.

## Checklist

- [ ] Listen/dial use contexts and explicit deadlines; accept loops exit on
      `net.ErrClosed` and shutdown.
- [ ] Listeners/connections close on all paths; active connection count and
      buffers are bounded; overload rejects instead of queueing.
- [ ] Deadlines are refreshed per phase; partial reads/writes and EOF are
      handled; length prefixes are bounded.
- [ ] Keepalive/Nagle/socket options are configured deliberately and measured;
      no blind tuning.
- [ ] Unix socket permissions, stale-file cleanup, and trust boundary are
      handled; `net.Pipe` tests avoid deadlock.
- [ ] Tests cover timeouts, cancellation, partial I/O, overload, half-close,
      shutdown, and leaks.

## Related references

- Read `../context/context.md` for cancellation, deadlines, and ownership.
- Read `../observability/observability.md` for connection metrics, logs, and
  saturation alerts.

## Sources

- [`net`](https://pkg.go.dev/net)
- [`net.ListenConfig`](https://pkg.go.dev/net#ListenConfig)
- [`net.TCPConn`](https://pkg.go.dev/net#TCPConn)
- [`net.UnixListener`](https://pkg.go.dev/net#UnixListener)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
