# Echo v5 Auto TLS with autocert

## Read this when

Serving HTTPS with automatic Let's Encrypt certificates through `golang.org/x/crypto/acme/autocert`, `Echo.StartConfig`,
or a custom `http.Server`.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0, published 2026-12-12; module declares `go 1.25.0`).

## Hard rules

- Echo v5 has no dedicated auto-TLS start helper. Wire `autocert.Manager` into `StartConfig{TLSConfig: m.TLSConfig()}`
  with `Start`, or into a custom `http.Server`; never call removed auto-TLS start APIs.
- Set a `HostPolicy` allowlist and a persistent `Cache`; accept the terms with `Prompt: autocert.AcceptTOS`. Missing
  policy/cache risks abuse and Let's Encrypt rate limits.
- `Manager.TLSConfig()` sets `GetCertificate` and `NextProtos` (`h2`, `http/1.1`, `acme.ALPNProto`); a manual
  `tls.Config` must keep `GetCertificate` and `acme.ALPNProto` for TLS-ALPN-01. Set server timeouts and handle
  `http.ErrServerClosed`.
- Keep `MinVersion` explicit on any supplied `tls.Config`; prefer TLS 1.3 where clients allow. Never commit
  certificates, ACME account keys, or private keys.
- `StartTLS(ctx, h, certFile, keyFile)` is for static certificate files; string paths are `fs.FS`-relative to
  `CertFilesystem` (default `os.DirFS(".")`). `fs.FS` paths must not start with `/` (use relative paths, `[]byte`, or
  `os.DirFS("/")` with a relative name). It clones non-nil `TLSConfig` and adds the certificate. Do not use it as the
  autocert path.
- Redirect HTTP to HTTPS deliberately with `HTTPSRedirect` in `Pre` and correct scheme/proxy trust; do not expose
  plaintext HTTP unintentionally.

## StartConfig with autocert

```go
// Partial: ctx is the signal-aware context from main; replace example.com with
// your domain and use a persistent cache directory.
m := &autocert.Manager{
	Prompt:     autocert.AcceptTOS,
	HostPolicy: autocert.HostWhitelist("example.com", "www.example.com"),
	Cache:      autocert.DirCache("/var/cache/acme"),
}
tlsConfig := m.TLSConfig() // GetCertificate + NextProtos (h2, http/1.1, ACME ALPN)
tlsConfig.MinVersion = tls.VersionTLS12
cfg := echo.StartConfig{
	Address:   ":443",
	TLSConfig: tlsConfig,
}
err := cfg.Start(ctx, e)
```

- `m.TLSConfig()` does not set `MinVersion`; set it explicitly (TLS 1.2 floor or 1.3 where clients allow).
  `Address: ":443"` (or the edge's configured port) serves HTTPS with certificates provided by `autocert`. Use a
  persistent `DirCache`/custom cache so restarts do not re-request certificates.
- `HostWhitelist` matches exact hostnames (no wildcards/subdomains); dynamic multi-tenant deployments need a deliberate
  host policy rather than an open manager.
- `m.TLSConfig()` enables TLS-ALPN-01. For HTTP-01, serve `m.HTTPHandler(fallback)` on port 80: it answers
  `/.well-known/acme-challenge/` and delegates other paths to `fallback`. A nil fallback makes autocert redirect
  GET/HEAD to HTTPS (302) and return 400 for other methods; pass a fallback that redirects non-challenge traffic if
  requests can arrive on port 80.
- `HTTPSRedirect` (and an HTTP listener on port 80 if needed) should canonicalize traffic. `Context.Scheme()` behind a
  proxy/CDN needs explicit `TrustIPRange`/`SchemeExtractor` setup (see `redirect.md` and `operations.md`); otherwise
  redirect loops or missing HSTS/secure cookies.
- Handle startup/shutdown errors once; use a signal context and `GracefulTimeout` with `OnShutdownError` as in
  `operations.md`.
- `StartConfig.Start` creates an HTTP server; `TLSConfig` is used to wrap the listener with TLS. For non-default
  transport tuning use `BeforeServeFunc`.

## Custom `http.Server`

```go
// Partial: e is the router; replace example.com and cache path.
manager := &autocert.Manager{
	Prompt:     autocert.AcceptTOS,
	HostPolicy: autocert.HostWhitelist("example.com"),
	Cache:      autocert.DirCache("/var/cache/acme"),
}
tlsConfig := manager.TLSConfig()
tlsConfig.MinVersion = tls.VersionTLS12
s := &http.Server{
	Addr:              ":443",
	Handler:           e,
	TLSConfig:         tlsConfig,
	ReadHeaderTimeout: 5 * time.Second,
	ReadTimeout:       30 * time.Second,
	IdleTimeout:       60 * time.Second,
}
err := s.ListenAndServeTLS("", "")
```

- Use a custom server when you need full timeout/HTTP2/connection control. `ListenAndServeTLS("", "")` uses certificates
  from `TLSConfig.GetCertificate`; `m.TLSConfig()` provides `GetCertificate`, `h2`, `http/1.1`, and `acme.ALPNProto`.
  Set explicit timeouts and `MinVersion`.
- `http.ErrServerClosed` is normal on graceful shutdown; use `s.Shutdown(ctx)` with a timeout from the signal context.
  Echo's `StartConfig` handles this for the managed path with `GracefulTimeout`.
- Custom listeners passed to `StartConfig` are not wrapped by Echo; if you provide your own TLS listener, it must
  already carry certificates.

## Static TLS vs Auto TLS

- `StartConfig.StartTLS(ctx, e, "cert.pem", "key.pem")` is for static certificate files/content, not the autocert path.
  The managed autocert path is `StartConfig{TLSConfig: m.TLSConfig()}.Start(ctx, e)`.
- Static `StartTLS` uses TLS 1.2 + h2 only when `TLSConfig` is nil; a non-nil `TLSConfig` keeps its `MinVersion` and is
  cloned in v5.5.0 with a fresh `Certificates` slice. Custom listeners are not wrapped by Echo; full server TLS
  semantics are in `operations.md`.
- Do not mix static certificate loading with autocert's `GetCertificate`/ALPN config, and do not rely on `StartTLS`
  mutating a shared caller `TLSConfig`.
- HTTP/2 is negotiated over TLS when `NextProtos` includes `h2` (as `m.TLSConfig()` does); verify with a TLS deployment,
  not h2c/plaintext. For edge TLS termination, do not run autocert in the app; use `Start` behind the proxy with correct
  `SchemeExtractor`/`IPExtractor` trust.

## Operations and testing

- Use a signal-aware context and `GracefulTimeout`/`OnShutdownError` per `operations.md`; log startup/shutdown errors
  once and never commit or log private keys/certificates.
- Test issuance logic without Let's Encrypt: assert `m.TLSConfig()` has `GetCertificate` and `acme.ALPNProto`, set and
  assert `MinVersion`, compile the custom server shape, and check host policy rejects unknown hosts and cache directory
  is writable.
- In staging, test the TLS handshake and HTTP→HTTPS redirect with trusted proxy headers; never disable TLS verification.
- `middleware.Secure` HSTS and `HTTPSRedirect`/secure cookies depend on `Context.Scheme()` (`redirect.md`).

## Bad to good

```go
// Partial: e is *echo.Echo.
// Bad: open manager, no cache or MinVersion, and no server timeouts.
m := &autocert.Manager{Prompt: autocert.AcceptTOS}
s := &http.Server{Addr: ":443", Handler: e, TLSConfig: m.TLSConfig()}
```

```go
// Partial: e is *echo.Echo.
// Good: host allowlist, persistent cache, explicit TLS floor and timeouts.
m := &autocert.Manager{
	Prompt:     autocert.AcceptTOS,
	HostPolicy: autocert.HostWhitelist("example.com"),
	Cache:      autocert.DirCache("/var/cache/acme"),
}
tlsConfig := m.TLSConfig()
tlsConfig.MinVersion = tls.VersionTLS12
s := &http.Server{
	Addr: ":443", Handler: e, TLSConfig: tlsConfig,
	ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 30 * time.Second,
	IdleTimeout: 60 * time.Second,
}
```

| Do not write                                              | Write                                                                                                          |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Removed auto-TLS start API or per-request cert loading    | `tlsConfig := m.TLSConfig(); tlsConfig.MinVersion = tls.VersionTLS12` then `StartConfig{TLSConfig: tlsConfig}` |
| Autocert with no host policy/cache                        | `HostWhitelist` + persistent cache + TOS prompt                                                                |
| `GetCertificate` without `acme.ALPNProto`                 | `m.TLSConfig()` or `NextProtos` with `acme.ALPNProto`                                                          |
| Sharing mutable `TLSConfig` expecting `StartTLS` mutation | Set certificates explicitly; v5.5.0 clones config                                                              |
| `TLSConfig` without `MinVersion`                          | Set `MinVersion` explicitly after `m.TLSConfig()`                                                              |
| Plaintext HTTP without redirect/trust plan                | `HTTPSRedirect` + trusted proxy scheme config                                                                  |

## Checklist

- [ ] Autocert manager has TOS prompt, host allowlist, and persistent cache.
- [ ] Managed path uses `StartConfig{TLSConfig: m.TLSConfig()}.Start(ctx, e)` with explicit `MinVersion`.
- [ ] Custom server wires `GetCertificate` + `acme.ALPNProto`, timeouts, and `http.ErrServerClosed`/`Shutdown` handling.
- [ ] TLS `MinVersion` explicit; no private keys committed or logged.
- [ ] HTTP→HTTPS redirect/scheme trust and human/automated handshake checks are documented.
- [ ] Static `StartTLS` path and autocert path are not mixed by mistake.

## Related references

- Read `redirect.md` for HTTPS redirects and HTTP-01 handling.
- Read `operations.md` for `StartConfig`, static TLS, timeouts, and shutdown.

## Sources

- [Echo v5 Auto TLS cookbook](https://echo.labstack.com/cookbook/auto-tls/)
- [Echo v5 HTTP/2 server cookbook](https://echo.labstack.com/cookbook/http2/)
- [Echo v5.5.0 source server.go](https://github.com/labstack/echo/blob/v5.5.0/server.go)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
- [Go autocert package](https://pkg.go.dev/golang.org/x/crypto/acme/autocert)
