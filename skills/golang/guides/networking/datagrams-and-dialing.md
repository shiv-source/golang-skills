# Datagrams and Dialing

## Read this when

Writing UDP/datagram servers or clients, using `ReadMsgUDP`/`WriteMsgUDP`
control messages, configuring `net.Dialer` retries/timeouts, or reviewing
connection lifecycle and error handling.

**Version:** Go 1.27.x. `net.UDPConn`/`net.ListenPacket` handle datagrams;
`net.Dialer` has `Timeout`, `Deadline`, `KeepAlive`, and `DialContext`.
Happy-Eyeballs/fast-fallback and dial-time SSRF (`Control`/`ControlContext`)
policy live in `addresses-and-dns.md`.

## Hard rules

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
- Use a reusable `net.Dialer` with explicit timeout and keepalive; do not mutate
  a shared dialer concurrently after use. `Dialer` methods are safe for
  concurrent use, but fields are not synchronized for mutation.
- `SetDeadline` sets both read and write deadlines; use `SetReadDeadline`/
  `SetWriteDeadline` for separate phases. A zero deadline means no timeout.
- `conn.Read`/`Write` may return partial counts with an error; use
  `io.ReadFull`, `io.WriteString`, or `bufio` helpers for framed protocols.
  Never assume one write sends the whole message.

## Datagrams and UDP

- Size receive buffers explicitly and check truncation (`flags`/read length);
  reject datagrams larger than the protocol maximum rather than truncating
  silently.
- Use `WriteToUDP`/`WriteTo` with explicit destinations, or connected UDP
  (`DialUDP`) when replies should come only from the peer; still treat packets
  as untrusted.
- Validate packet headers, lengths, and source addresses before decoding; ignore
  unexpected peers and rate-limit per source/tenant. Sessions over UDP need
  explicit cookies/tokens or handshake state, never source IP alone.
- For DNS servers, serve both UDP and TCP with separate limits/timeouts and
  bound concurrent queries; set EDNS/message size policy deliberately.
- `ReadMsgUDP`/`WriteMsgUDP` expose out-of-band control data; use
  `golang.org/x/net/ipv4`/`ipv6` only when you need IP-level socket options and
  validate returned control messages.
- Bound receive loops with a context/deadline and stop on listener close; each
  packet handler must be bounded or rate-limited so a flood cannot spawn
  unbounded goroutines.
- Tests cover truncation, invalid/oversized packets, spoofed/unexpected source,
  duplicated/out-of-order delivery, deadline/timeout, and shutdown.

## Dialer, retries, and connection lifecycle

```go
dialer := &net.Dialer{
	Timeout:   5 * time.Second,
	KeepAlive: 30 * time.Second,
}
conn, err := dialer.DialContext(ctx, "tcp", addr)
if err != nil {
	return fmt.Errorf("dial %s: %w", addr, err)
}
defer func() { _ = conn.Close() }()

if err := conn.SetDeadline(time.Now().Add(10 * time.Second)); err != nil {
	return fmt.Errorf("set deadline: %w", err)
}
```

- Use a reusable `net.Dialer` with explicit timeout and keepalive. For
  `FallbackDelay`/Happy Eyeballs and dial-time SSRF checks via
  `Control`/`ControlContext`, follow `addresses-and-dns.md`.
- Set `Timeout`/`Deadline` and pass a context; use `DialContext` with the
  caller's context on request paths. Never use `net.Dial` without a timeout.
- Retry dial failures with backoff/jitter and a total deadline; do not retry
  indefinitely. Distinguish permanent errors (invalid address, permission) from
  transient ones; classify `net.Error` timeouts/cancellation explicitly.
- Do not spin on `net.ErrClosed` or temporary accept errors; stop on shutdown
  and backoff transient listen failures.
- Track connection ownership; a goroutine reading a connection must exit when
  the connection is closed or context canceled. Close connections on every path.
- Monitor open connections, accept errors, bytes in/out, and latency
  (`../observability/observability.md`); avoid logging raw peer payloads.
- Tests cover timeout/cancellation, partial I/O, closed listeners
  (`net.ErrClosed`), retry budgets, overload/limits, and graceful shutdown.

## Checklist

- [ ] Datagram size, truncation, source addresses, packet validity, and
      concurrency are bounded; source IP is never authentication.
- [ ] UDP/DNS limits cover both UDP and TCP; control messages are validated.
- [ ] Dialer has timeout/deadline/keepalive configured and the fast-fallback/
      SSRF policy from `addresses-and-dns.md` is applied; context is propagated
      and the dialer is not mutated concurrently.
- [ ] Deadlines are explicit per phase; partial reads/writes, EOF, timeouts, and
      `net.ErrClosed` are handled without spinning.
- [ ] Retries are bounded with jitter/total deadline and distinguish permanent
      vs transient errors.
- [ ] Connection ownership, close paths, metrics, and tests cover timeouts,
      cancellation, partial I/O, limits, and shutdown.

## Related references

- Read `../context/context.md` for cancellation, deadlines, and ownership.
- Read `../observability/observability.md` for connection metrics, logs, and
  error/latency alerts.

## Sources

- [`net`](https://pkg.go.dev/net)
- [`net.UDPConn`](https://pkg.go.dev/net#UDPConn)
- [`net.Dialer`](https://pkg.go.dev/net#Dialer)
- [`golang.org/x/net/ipv4`](https://pkg.go.dev/golang.org/x/net/ipv4),
  [`golang.org/x/net/ipv6`](https://pkg.go.dev/golang.org/x/net/ipv6)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
