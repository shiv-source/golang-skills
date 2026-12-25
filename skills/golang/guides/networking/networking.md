# Networking

## Read this when

Writing or reviewing raw TCP/UDP/Unix sockets, `net`/`net/netip` code, DNS,
dial/listen timeouts, keepalives, connection limits, deadlines, or socket
lifecycle.

**Version:** Go 1.27.x. Use `netip.Addr`/`netip.AddrPort` for IP addresses;
`net.Dialer` and `net.ListenConfig` accept `context.Context` and deadlines.
HTTP-layer behavior stays in
`../http-services/http-services.md`/`../http-operations/http-operations.md`.

## Hard rules

- Pass a context to `DialContext`, `ListenConfig.Listen`, and deadline-bearing
  operations; set explicit connect, read, and write deadlines. A bare `net.Dial`
  can hang indefinitely.
- Always close listeners and connections on every path; use `defer`, check close
  errors when a write/close failure matters, and stop accept loops on shutdown.
- Bound concurrency: limit accepted connections, per-connection goroutines,
  buffer sizes, and message sizes. Never spawn an unbounded goroutine per
  connection without a limit/semaphore.
- Treat network input as untrusted (`../security/security.md`): bound reads,
  validate lengths, handle partial reads/writes, and never trust peer-supplied
  addresses or hostnames for authorization.
- Use `netip.Addr`/`netip.AddrPort` and `net/netip` parsing instead of `net.IP`
  slices or string splitting. Normalize IPv4-mapped IPv6 addresses (`Unmap`)
  before allow/deny checks. `IsGlobalUnicast` alone is not an SSRF check: also
  reject private, ULA, CGNAT, loopback, link-local, unspecified, and multicast
  ranges, or use an explicit allowlist.
- Do not use `net.Dial` without a timeout or `context.Background()` in a request
  path. Propagate the caller's context.
- Handle `io.EOF`, `net.ErrClosed`, and temporary timeouts explicitly; do not
  spin on errors. Backoff on transient dial/accept failures.
- TLS configuration and PQC policy belong to `../security/security.md`; use
  `tls.Dialer`/`tls.Listen` with a `*tls.Config`, never `InsecureSkipVerify`.
- Do not write raw DNS or protocol framing unless the standard library or a
  maintained package does not fit; respect message/frame size limits.

## Route this topic

| Task or need                                                                                           | Read                                                 |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| `netip` addresses/ports, DNS resolution/TTL, SSRF/dial-time checks, IPv6/Happy Eyeballs                | [addresses-and-dns.md](addresses-and-dns.md)         |
| TCP/Unix listeners, deadlines, keepalive/Nagle, accept limits, partial I/O, `net.Pipe`                 | [stream-sockets.md](stream-sockets.md)               |
| UDP/datagrams, control messages, `Dialer` timeout/keepalive/retry, connection lifecycle, observability | [datagrams-and-dialing.md](datagrams-and-dialing.md) |

Load the hub plus one leaf; add a second leaf only for a cross-layer review.

## Related references

- Read `../context/context.md` for cancellation, deadlines, and request-scoped
  values.
- Read `../http-operations/http-operations.md` for HTTP client timeouts, SSRF,
  and proxies.

## Sources

- [`net`](https://pkg.go.dev/net)
- [`net/netip`](https://pkg.go.dev/net/netip)
- [`net/http`](https://pkg.go.dev/net/http)
- [Cloudflare: The Complete Guide to Go net/http timeouts](https://blog.cloudflare.com/the-complete-guide-to-golang-net-http-timeouts/)
- [RFC 6555: Happy Eyeballs](https://www.rfc-editor.org/rfc/rfc6555)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
