# Networking

## Read this when

Writing or reviewing raw TCP/UDP/Unix sockets, `net`/`net/netip` code, DNS,
dial/listen timeouts, keepalives, connection limits, deadlines, or socket
lifecycle.

**Version:** Go 1.27.x. Use `netip.Addr`/`netip.AddrPort` for IP addresses;
`net.Dialer` and `net.ListenConfig` accept `context.Context` and deadlines.
HTTP-layer behavior stays in `http-services.md`/`http-operations.md`.

## Hard rules

- Pass a context to `DialContext`, `ListenConfig.Listen`, and deadline-bearing
  operations; set explicit connect, read, and write deadlines. A bare
  `net.Dial` can hang indefinitely.
- Always close listeners and connections on every path; use `defer`, check
  close errors when a write/close failure matters, and stop accept loops on
  shutdown.
- Bound concurrency: limit accepted connections, per-connection goroutines,
  buffer sizes, and message sizes. Never spawn an unbounded goroutine per
  connection without a limit/semaphore.
- Treat network input as untrusted (`security.md`): bound reads, validate
  lengths, handle partial reads/writes, and never trust peer-supplied addresses
  or hostnames for authorization.
- Use `netip.Addr`/`netip.AddrPort` and `net/netip` parsing instead of
  `net.IP` slices or string splitting. Normalize IPv4-mapped IPv6 addresses
  (`Unmap`) before allow/deny checks.
- Do not use `net.Dial` without a timeout or `context.Background()` in a request
  path. Propagate the caller's context.
- Handle `io.EOF`, `net.ErrClosed`, and temporary timeouts explicitly; do not
  spin on errors. Backoff on transient dial/accept failures.
- TLS configuration and PQC policy belong to `security.md`; use
  `tls.Dialer`/`tls.Listen` with a `*tls.Config`, never `InsecureSkipVerify`.
- Do not write raw DNS or protocol framing unless the standard library or a
  maintained package does not fit; respect message/frame size limits.

## Addr, ports, and DNS

```go
addr, err := netip.ParseAddr(raw)
if err != nil {
	return err
}
addr = addr.Unmap()
if !addr.IsGlobalUnicast() {
	return errors.New("address is not globally routable")
}
```

- Keep `netip.Addr` as a value type; zero `netip.Addr` is invalid, use
  `IsValid()` before comparing. Do not compare `net.IP` with `==`.
- Validate ports with `netip.ParseAddrPort` or numeric range checks; port 0 is
  for ephemeral listen/test addresses only.
- Resolve hostnames with `net.DefaultResolver` or a custom `net.Resolver` with
  context and a timeout. Do not block a request without a deadline.
- DNS can return multiple addresses; try them with bounded attempts or let
  `net.Dialer` handle Happy Eyeballs. Do not cache DNS results forever; respect
  TTLs or use a bounded cache with refresh.
- For allowlists/SSRF, check the actual IP at dial time (`Control` hook or
  custom `DialContext`), not only the original hostname, and re-check redirects
  for HTTP (`http-operations.md`).
- Use `net.JoinHostPort` for host:port formatting; never concatenate IPv6
  addresses with colons.

## TCP and Unix sockets

- Set both connection deadlines and idle timeouts; refresh deadlines before each
  I/O operation on long-lived connections.
- Disable Nagle only after measuring latency; `TCP_NODELAY` is already on for
  `net/http` and many libraries. Do not tune socket options blindly.
- Enable TCP keepalive deliberately (`net.Dialer.KeepAlive`,
  `net.TCPConn.SetKeepAlive*`) when idle connections cross firewalls/LBs; set
  intervals consistent with infrastructure.
- Use `net.ListenConfig` with context for listeners, and `Close` on shutdown;
  accept loops check `net.ErrClosed` and exit cleanly.
- Bound `Accept` with a semaphore or worker pool. On overload, reject or close
  immediately rather than queueing unboundedly.
- Use `SO_REUSEPORT` only with a library/syscall when scaling listeners is
  measured; standard `net.Listen` behavior is safer by default.
- For Unix sockets, set appropriate permissions, remove stale socket files
  safely, and keep paths short; `unix` sockets are local trust boundaries.
- Use `net.Pipe` in tests for synchronous in-memory connections; it has no
  buffering by default.

## UDP and datagrams

- UDP is unreliable and unordered: enforce a maximum datagram size, validate
  every packet, and never assume one read equals one message on the receiver
  side. `ReadFromUDP` returns one datagram per read but may truncate if the
  buffer is too small.
- Use `ReadMsgUDP`/`WriteMsgUDP` only when you need control messages; validate
  source addresses and ignore unexpected peers.
- Packets may be duplicated, delayed, or spoofed; never use source IP as
  authentication.
- Use `net.ListenPacket`/`net.UDPConn` with read/write deadlines and a bounded
  receive loop; use `netip.AddrPort` for endpoints.
- For DNS servers, set UDP and TCP limits, and bound concurrent queries.

## Dialing, deadlines, and connection lifecycle

```go
dialer := &net.Dialer{
	Timeout:   5 * time.Second,
	KeepAlive: 30 * time.Second,
}
conn, err := dialer.DialContext(ctx, "tcp", addr)
if err != nil {
	return fmt.Errorf("dial %s: %w", addr, err)
}
defer conn.Close()

if err := conn.SetDeadline(time.Now().Add(10 * time.Second)); err != nil {
	return fmt.Errorf("set deadline: %w", err)
}
```

- Use a reusable `net.Dialer` with explicit timeout and keepalive; do not mutate
  a shared dialer concurrently after use.
- `SetDeadline` sets both read and write deadlines; use `SetReadDeadline`/
  `SetWriteDeadline` for separate phases. A zero deadline means no timeout.
- `conn.Read`/`Write` may return partial counts with an error; use `io.ReadFull`,
  `io.WriteString`, or `bufio` helpers for framed protocols. Never assume one
  write sends the whole message.
- Close both ends gracefully where the protocol requires it (`CloseWrite` for
  TCP FIN) and always `Close` to release file descriptors.
- Track connection ownership; a goroutine reading a connection must exit when
  the connection is closed or context canceled.
- Retry dial failures with backoff/jitter and a total deadline; do not retry
  indefinitely. Distinguish permanent errors (invalid address, permission) from
  transient ones.
- Monitor open connections, accept errors, bytes in/out, and latency
  (`observability.md`); avoid logging raw peer payloads.

## Bad to good

```go
// Bad: no timeout, unbounded goroutine, ignores partial write and error.
func serve(ln net.Listener) {
	for {
		conn, err := ln.Accept()
		if err != nil {
			continue
		}
		go func() {
			buf := make([]byte, 1024)
			n, _ := conn.Read(buf)
			conn.Write([]byte("echo: " + string(buf[:n])))
		}()
	}
}
```

```go
// Good: context-aware dialer, deadlines, bounded reads/writes, clean shutdown.
func dial(ctx context.Context, addr string) (net.Conn, error) {
	dialer := &net.Dialer{Timeout: 5 * time.Second, KeepAlive: 30 * time.Second}
	conn, err := dialer.DialContext(ctx, "tcp", addr)
	if err != nil {
		return nil, fmt.Errorf("dial %s: %w", addr, err)
	}
	if err := conn.SetDeadline(time.Now().Add(10 * time.Second)); err != nil {
		conn.Close()
		return nil, fmt.Errorf("set deadline: %w", err)
	}
	return conn, nil
}
```

## Checklist

- [ ] Every dial/listen/read/write has a context and explicit timeout/deadline.
- [ ] Listeners and connections close on all paths; accept loops exit on shutdown.
- [ ] Connection/goroutine counts and buffers are bounded; slow peers cannot
      exhaust memory.
- [ ] Partial reads/writes, `EOF`, timeouts, and `net.ErrClosed` are handled.
- [ ] `netip`, `net.JoinHostPort`, and `Unmap` are used; no `net.IP ==` compares.
- [ ] DNS/SSRF checks happen at dial time with timeouts; retries are bounded.
- [ ] TLS uses a verified config from `security.md`; no raw `InsecureSkipVerify`.
- [ ] Tests cover timeouts, cancellation, partial I/O, closed listeners, and limits.

## Related references

- Read `context.md` for cancellation, deadlines, and request-scoped values.
- Read `http-operations.md` for HTTP client timeouts, SSRF, and proxies.

## Sources

- [`net`](https://pkg.go.dev/net)
- [`net/netip`](https://pkg.go.dev/net/netip)
- [`net/http`](https://pkg.go.dev/net/http)
- [Go blog: The Complete Guide to Go Net/http timeouts](https://blog.cloudflare.com/the-complete-guide-to-gos-net-http-timeouts/)
- [RFC 6555: Happy Eyeballs](https://www.rfc-editor.org/rfc/rfc6555)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
