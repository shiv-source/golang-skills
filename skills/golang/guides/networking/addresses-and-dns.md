# Addresses and DNS

## Read this when

Parsing/validating IPs and ports, normalizing IPv4-mapped IPv6, building an
SSRF/egress check, resolving hostnames with timeouts/TTLs, or configuring
IPv4/IPv6 fallback behavior.

**Version:** Go 1.27.x. `netip.Addr`/`netip.AddrPort` are value types;
`net.Dialer`/`net.Resolver` accept `context.Context`. `Dialer.FallbackDelay`
controls Happy Eyeballs/fast fallback (RFC 6555) and is enabled by default.

## Hard rules

- Use `netip.Addr`/`netip.AddrPort` and `net/netip` parsing instead of `net.IP`
  slices or string splitting. `netip.Addr` is comparable and immutable; its zero
  value is invalid, so check `IsValid()` before comparing.
- Normalize IPv4-mapped IPv6 addresses (`Unmap`) before allow/deny checks and
  before map keys/comparisons. Do not compare `net.IP` with `==`.
- `IsGlobalUnicast` allows RFC1918, ULA, and CGNAT addresses; never use it as
  the only check for an SSRF/egress guard. Apply a deny check (or stricter
  allowlist) to the resolved IP at dial time, not just the original hostname:
  reject private, ULA, CGNAT, loopback, link-local, unspecified, multicast, and
  interface-local ranges, or require an explicit allowlist.
- Re-check resolved IPs after HTTP redirects and for every dial; DNS can rebind
  between lookup and connect. Check at dial time via `Dialer.Control`/
  `ControlContext` or a custom `DialContext`.
- Resolve hostnames with `net.DefaultResolver` or a custom `net.Resolver` with
  context and a timeout. Do not block a request without a deadline.
- DNS can return multiple addresses; try them with bounded attempts or let
  `net.Dialer` handle Happy Eyeballs. Do not cache DNS results forever; respect
  TTLs or use a bounded cache with refresh.
- Validate ports with `netip.ParseAddrPort` or numeric range checks; port 0 is
  for ephemeral listen/test addresses only. Use `net.JoinHostPort` for host:port
  formatting; never concatenate IPv6 addresses with colons.

## Address and port validation

```go
var cgnatPrefix = netip.MustParsePrefix("100.64.0.0/10")

func isBlockedDialAddr(addr netip.Addr) bool {
	addr = addr.Unmap()
	if !addr.IsValid() || !addr.IsGlobalUnicast() {
		return true
	}
	return addr.IsPrivate() ||
		addr.IsUnspecified() ||
		addr.IsLoopback() ||
		addr.IsLinkLocalUnicast() ||
		addr.IsLinkLocalMulticast() ||
		addr.IsMulticast() ||
		addr.IsInterfaceLocalMulticast() ||
		cgnatPrefix.Contains(addr)
}
```

- `netip.Addr` retains IPv6 zones (`fe80::1%eth0`); compare/validate zones where
  scoped addresses are allowed, and reject unexpected zones on public inputs.
- Keep `netip.Addr` as a value type; zero `netip.Addr` is invalid, use
  `IsValid()` before comparing. Do not compare `net.IP` with `==`.
- Validate ports with `netip.ParseAddrPort` or numeric range checks; port 0 is
  for ephemeral listen/test addresses only. Reject privileged/unexpected ports
  where policy requires.
- Convert carefully at legacy APIs: `Addr.AsSlice()`/`net.IP(addr.AsSlice())`
  allocates/copies; keep `netip` in new code.
- Use `netip.Prefix.Contains` for CIDR allow/deny policies; check both IPv4 and
  IPv6 (including IPv4-mapped forms) and normalize with `Unmap` first.
- Separate syntax validation (parseable address) from policy validation (allowed
  range/port); never let one imply the other.

## DNS resolution and SSRF

- Default resolver uses context deadlines; a custom resolver needs a `Dial`
  function with its own timeout and connection limits. Do not use
  `context.Background()` in request paths.
- Try all returned addresses with bounded attempts or rely on `Dialer` fast
  fallback; set `FallbackDelay` deliberately (zero uses default ~300ms, negative
  disables). Do not cache stale results indefinitely.
- For allowlists/SSRF, check the actual IP at dial time (`Control` hook or
  custom `DialContext`), not only the original hostname, and re-check redirects
  for HTTP (`../http-operations/http-operations.md`).
- DNS rebinding: resolve/validate at the socket creation point or after
  resolution; connecting by hostname after a separate validation allows the
  answer to change. If pinning an IP, preserve TLS SNI/hostname verification.
- Reject credentials/tokens embedded in URLs or DNS names; never log raw query
  strings or full URLs with secrets.
- Tests cover IPv4/IPv6, IPv4-mapped IPv6, private/ULA/CGNAT/loopback/link-local
  addresses, invalid/zero addresses and ports, zone IDs, DNS timeout, multiple
  answers, and redirect/re-resolution behavior.

## Checklist

- [ ] `netip` value types are used; `IsValid`, `Unmap`, zones, and
      `JoinHostPort` are handled; no `net.IP ==` comparisons.
- [ ] Ports are parsed/range-checked; port 0 is restricted to ephemeral use.
- [ ] SSRF/egress checks reject all non-global ranges or use an explicit
      allowlist at dial time, including redirect re-checks.
- [ ] DNS resolution has context/timeouts, bounded attempts, and TTL-aware or
      bounded caching.
- [ ] Fast fallback/IPv4-IPv6 behavior is deliberate; TLS hostname verification
      survives IP pinning.
- [ ] Tests cover mapped/IPv6/private/CGNAT/invalid inputs, DNS timeout,
      multiple answers, and rebinding/redirect behavior.

## Related references

- Read `../security/trust-boundaries.md` for SSRF, untrusted input, and boundary
  rules.
- Read `../http-operations/http-operations.md` for HTTP redirects, URL handling,
  and proxy behavior.

## Sources

- [`net/netip`](https://pkg.go.dev/net/netip)
- [`net.Resolver`](https://pkg.go.dev/net#Resolver)
- [`net.Dialer`](https://pkg.go.dev/net#Dialer)
- [RFC 6555: Happy Eyeballs](https://www.rfc-editor.org/rfc/rfc6555)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
