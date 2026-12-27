# Standard library: Go 1.25 to 1.26

## Read this when

Applying or reviewing Go 1.25 → 1.26 standard-library API, crypto, HTTP, URL, errors, testing, or performance changes.
Read with `coverage.md` and the shared workflow.

**Version:** Hop `go-1.25-to-1.26`; source Go 1.25.x → destination Go **1.26.12** (verified 2026-12-26). Standalone.

## Hard rules

- Review required crypto-random/stricter-key, HTTP/URL behaviour, and `ReverseProxy` changes against tests and callers
  before editing; verify with `GOTOOLCHAIN=go1.26.12`.
- Deprecated APIs (`EncryptPKCS1v15`/`DecryptPKCS1v15`/`DecryptPKCS1v15SessionKey`, `ecdsa` raw `big.Int` fields, and
  `ReverseProxy.Director`) are source/Before-only and never recommended. After code must compile on go1.26.12.
- Optional APIs are non-blocking; adopt only with tests and record the decision. Do not copy current-target guide
  content from `golang` into this leaf; link to it when available.

## Crypto and security APIs

- **Required: crypto random readers and key validation.** `crypto/dsa`, `ecdh`, `ecdsa`, `rand`, and `rsa` ignore their
  random `io.Reader` parameters; `ed25519.GenerateKey` uses a secure source only when `random` is nil (non-nil readers
  are still used) while `PrivateKey.Sign` ignores its reader. `GODEBUG=cryptocustomrand=1` restores old behavior.
  `rsa.PrivateKey.Validate`/`D` checks are stricter. Audit custom/deterministic readers, migrate tests to
  `testing/cryptotest.SetGlobalRandom`, and test existing keys. `rsa.EncryptOAEPWithOptions` is added for separate
  OAEP/MGF1 hash choices.
- **Recommended: PKCS #1 v1.5 encryption and ECDSA fields.** `rsa.EncryptPKCS1v15`, `DecryptPKCS1v15`, and
  `DecryptPKCS1v15SessionKey` are deprecated for safety; use OAEP (`EncryptOAEP`/`DecryptOAEP` or
  `EncryptOAEPWithOptions`). `crypto/ecdsa` raw `big.Int` key fields are deprecated; use `PrivateKey.Bytes`,
  `PublicKey.Bytes`, `ParseRawPrivateKey`, `ParseUncompressedPublicKey`, `crypto/x509`, or `crypto/ecdh`. `crypto/sha3`
  zero values are usable and `crypto/subtle.WithDataIndependentTiming` inheritance changed; test relevant crypto paths.
- **Recommended: FIPS/TLS/PQC surface.** `crypto/fips140` module v1.26.0 is selectable via `GOFIPS140` with
  `WithoutEnforcement`, `Enforced`, and `Version`; `crypto/mlkem` is faster; `crypto/tls` enables
  `SecP256r1MLKEM768`/`SecP384r1MLKEM1024` by default (`tlssecpmlkem=0` disables), adds `HelloRetryRequest` fields, a
  QUIC error event, and accepts `crypto.MessageSigner.SignMessage` for `Certificate.PrivateKey`. Go 1.26.12 backports
  the TLS 1.3 key-share/group preference change (`tlsdemote256ecc=0`) and `tlskex`/`tlsauth`; `tlsauth=pq` is
  unsupported in Go 1.26 and panics at startup. Review FIPS mode, TLS interop tests, and explicit curve/PQC settings.
- **Optional: new crypto/experimental surface.** `crypto/hpke` (RFC 9180, post-quantum hybrid KEMs), experimental
  `simd/archsimd` (`GOEXPERIMENT=simd`, amd64), and experimental `runtime/secret` (`GOEXPERIMENT=runtimesecret`, Linux
  amd64/arm64) are available; adopt only when needed, test with the experiment/API, and record the decision.

## HTTP, URL, and general APIs

- **Required: net/http and net/url behavior.** Review `HTTP2Config.StrictMaxConcurrentRequests`,
  `Transport.NewClientConn`, client cookies scoped to `Request.Host`, `ServeMux` trailing-slash redirects changing from
  301 to 307, and `httptest.Server.Client` redirects for `example.com`. `net/url.Parse` now rejects colons in the host
  (`urlstrictcolons=0` restores old behavior); update callers/tests. `image/jpeg` output may change; `io.ReadAll` is
  faster; the `go/types` alias representation changes and `gotypesalias` is removed next. Refresh golden tests and
  record results.
- **Recommended: ReverseProxy.** `httputil.ReverseProxy.Director` is deprecated in favor of `Rewrite`, which removes
  hop-by-hop headers before rewriting and avoids header-smuggling hazards. Replace `Director` usages and test headers,
  redirects, and forwarded values; see `Before and after`.
- **Optional: new standard-library APIs.** Adopt as needed with tests: `errors.AsType`, `log/slog.NewMultiHandler`,
  `net` `Dialer.DialIP`/`DialTCP`/`DialUDP`/`DialUnix`, `reflect` `Type`/`Value` field/method helpers,
  `testing.T/B/F.ArtifactDir` with `go test -artifacts`/`-outputdir`, `testing/cryptotest.SetGlobalRandom`,
  `go/ast.ParseDirective`/ `BasicLit.ValueEnd`, `os.Process.WithHandle`, and `os/signal.NotifyContext` cause. Record
  decisions; optional APIs are not exit blockers.

## Before and after

```go
// Partial: random, pub, msg are app-supplied.
// Before (source; Go 1.26 deprecates PKCS #1 v1.5 encryption; never recommend).
func encryptSecret(random io.Reader, pub *rsa.PublicKey, msg []byte) ([]byte, error) {
	return rsa.EncryptPKCS1v15(random, pub, msg)
}
```

```go
// Partial: random, pub, msg are app-supplied.
// After (Go 1.26 destination): RSA-OAEP with SHA-256.
func encryptSecret(random io.Reader, pub *rsa.PublicKey, msg []byte) ([]byte, error) {
	return rsa.EncryptOAEP(sha256.New(), random, pub, msg, nil)
}
```

```go
// Partial: target is the upstream URL.
// Before (source; Director is deprecated in Go 1.26 and insecure for hop-by-hop headers; never recommend).
func newProxy(target *url.URL) *httputil.ReverseProxy {
	return &httputil.ReverseProxy{Director: func(req *http.Request) {
		req.URL.Scheme = target.Scheme
		req.URL.Host = target.Host
	}}
}
```

```go
// Partial: target is the upstream URL.
// After (Go 1.26 destination): Rewrite with ProxyRequest.
func newProxy(target *url.URL) *httputil.ReverseProxy {
	return &httputil.ReverseProxy{Rewrite: func(pr *httputil.ProxyRequest) {
		pr.SetURL(target)
		pr.Out.Host = target.Host
	}}
}
```

## Checklist

- [ ] Crypto readers/deterministic randomness audited; tests use `testing/cryptotest.SetGlobalRandom` where needed;
      stricter key validation passed.
- [ ] Deprecated PKCS #1 v1.5 encryption replaced with OAEP; raw ECDSA fields migrated; `sha3`/`subtle` paths tested.
- [ ] FIPS/TLS/PQC configuration reviewed; `GOFIPS140` and TLS interop tests recorded; optional crypto/hpke/simd/secret
      decisions recorded.
- [ ] HTTP/URL/redirect/cookie/colon-host tests updated; `Director` replaced with `Rewrite`; proxy tests pass.
- [ ] Optional APIs decided and tested; no optional item blocks the checkpoint; `After` examples compile on go1.26.12.

## Related references

- Read `deprecations-and-removals.md` for removed tools/platforms and GODEBUGs scheduled for 1.27 removal.
- Read `coverage.md` for the authoritative rows, classes, and verification methods for this dimension.

## Sources

- [Go 1.26 release notes](https://go.dev/doc/go1.26)
- [Go release history](https://go.dev/doc/devel/release)
- [GODEBUG history](https://go.dev/doc/godebug)
- [FIPS 140-3](https://go.dev/doc/security/fips140)
