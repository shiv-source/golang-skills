# Security: Crypto, TLS/PQC, and FIPS

## Read this when

Choosing or reviewing randomness, crypto libraries, TLS configuration, PQC, certificates, secret rotation, FIPS 140-3
mode, or crypto-related deprecations.

**Version:** Go 1.27.x. `crypto/mlkem` is Go 1.24+; `crypto/mldsa` is Go 1.27; `tls.Config.Rand` is deprecated in Go
1.27; `runtime/secret` is Linux amd64/arm64 experimental (Go 1.26+). Go 1.27.5 adds checksum ML-DSA verification, TLS
group-order/`tlskex`/`tlsauth` backports, and the updated FIPS v1.26.0 snapshot; Go 1.26 introduced PQ TLS defaults and
FIPS v1.26.0.

## Hard rules

- Use `crypto/rand` for randomness and `crypto/subtle` for secret comparison; never `math/rand` for security.
- Never hand-roll crypto, password KDFs, or token parsers. Password hashing uses `argon2id`/`bcrypt` per
  `../auth-and-sessions/auth-and-sessions.md`.
- Keep TLS verification on; floor is TLS 1.2+. Never set `InsecureSkipVerify` or lower `MinVersion`. Don't set
  `CurvePreferences` by habit (it can disable PQC `X25519MLKEM768`); `go 1.24+` in `go.mod` enables PQ defaults.
- Use Go 1.27.5+ (current 1.27 patch) for checksum ML-DSA verification, TLS group-order/`tlskex`/`tlsauth` backports,
  and the updated FIPS v1.26.0 snapshot; earlier patches have earlier snapshots.
- Rotate secrets at source, redact errors before clients/crash reports, and keep keys out of logs, fixtures, and source
  control.

## Crypto, secrets, and PQC

- `crypto/rand.Text` returns at least 128 bits of randomness; `crypto/subtle` compares secrets safely. Never use
  `math/rand`, invent crypto, or reuse a nonce.
- `crypto/mlkem` covers PQ key establishment; `crypto/mldsa` (Go 1.27) covers FIPS 204 signatures (docs recommend
  `MLDSA44` for most applications). TLS 1.3 supports `MLDSA44`/`MLDSA65`/`MLDSA87`; do not mix parameter sets.
- Go 1.27.5 TLS 1.3 clients send `X25519MLKEM768` + P-384 key shares (P-384 only when PQ is disabled); clients/TLS 1.3
  servers prefer P-384/P-521 over X25519/P-256. GODEBUG policy: `tlskex=pq`, `tlskex=no256ecc`, `tlsauth=no256ecc`,
  `tlsauth=pq`; `tlsdemote256ecc=0` restores old order. Earlier 1.27 patches lack these 1.27.5 backports; PQ defaults
  arrived in Go 1.26.
- Private-root certs can use ML-DSA, P-384, P-521, or RSA; browsers plan to stop trusting P-256 CAs by March 15, 2027.
- `runtime/secret` (Linux amd64/arm64, `GOEXPERIMENT=runtimesecret`) erases temporaries but is not a secret store; 1.27
  goroutines inherit secret mode.
- `tls.Config.Rand` is deprecated; tests use `testing/cryptotest.SetGlobalRandom(t, seed)`.

## TLS configuration checklist

- Prefer TLS 1.3; set `MinVersion` explicitly and let current-patch PQ defaults apply. Do not copy old cipher or curve
  lists without measuring interoperability.
- Keep verification and hostname checking on. Configure `GetCertificate` for rotation; set `NextProtos` explicitly for
  HTTP/2 or ACME ALPN where needed.
- mTLS: require `ClientAuth: tls.RequireAndVerifyClientCert`, set explicit `ClientCAs`, verify SAN/identity and
  certificate EKU/expiry, and rotate the CA with overlap. Do not use the client certificate's CN as the only
  authorization grant; test expired, revoked, wrong-EKU, and wrong-host certs.
- Test handshakes with real client/server pairs and current-patch toolchains. Check certificate chains, expiry, SNI,
  ALPN, and failure paths.
- Go 1.27 adds `ConnectionState.LocalCertificate`, `QUICConfig.ClientHelloInfoConn`, and TLS ALPN in `net/http`
  `Transport`/`Server` for user-provided `net.Conn` connections implementing `ConnectionState() tls.ConnectionState`;
  x509 `SystemCertPool` respects `SSL_CERT_FILE`/`SSL_CERT_DIR` on Windows/Darwin.
  `GODEBUG=x509sslcertoverrideplatform=0` disables that override and restores platform certificate verification APIs.

## FIPS 140-3

- `GODEBUG=fips140=on` enables approved algorithms, self-tests, and FIPS TLS; `fips140=only` is a best-effort mode for
  testing, assessment, and debugging (not production; non-approved algorithms error or panic).
- Go 1.27.5 ships the updated v1.26.0 snapshot (ML-DSA); build with `GOFIPS140=v1.26.0` (earlier patches have an earlier
  iteration). `GOFIPS140=certified` selects v1.0.0 until Go 1.28 (no ML-DSA).
- Verify with `go version -m`; treat FIPS as compliance, not a substitute for threat modeling. Record the chosen mode in
  deployment/security documentation.

## Secret handling

- Read secrets from environment or a secret manager; never accept them as flags, pass them on command lines, or commit
  them to examples. Use `<redacted>` in documentation.
- Rotate credentials and signing keys at the source; retire old keys after the token/session lifetime. KDF tuning, token
  rotation, and sessions live in `../auth-and-sessions/auth-and-sessions.md`.
- Redact errors, logs, traces, and crash reports. Prefer short-lived credentials and least privilege over storing
  long-lived secrets in process memory.

## Checklist

- [ ] Randomness and comparisons use `crypto/rand`/`crypto/subtle`.
- [ ] TLS verification stays on; `MinVersion`, ALPN, certificates, and PQ curve defaults are deliberate and tested.
- [ ] Go 1.27.5+ (current 1.27 patch) is used and FIPS mode is stated and verified.
- [ ] Secrets come from env/secret manager, rotate at source, and stay out of logs/errors/examples.
- [ ] Password hashing and session policy follow `../auth-and-sessions/auth-and-sessions.md`.

## Verify

```bash
go version
go version -m ./bin/app
go test -race ./...
```

## Related references

- Read `security.md` for the hub to trust-boundaries and supply-chain guides.
- Read `../auth-and-sessions/auth-and-sessions.md` for password hashing, token rotation, and session policy.

## Sources

- [`crypto/rand`](https://pkg.go.dev/crypto/rand), [`crypto/subtle`](https://pkg.go.dev/crypto/subtle),
  [`crypto/tls`](https://pkg.go.dev/crypto/tls), [`crypto/mldsa`](https://pkg.go.dev/crypto/mldsa)
- [Go, 256-bit ECC, and Post-Quantum Cryptography](https://go.dev/blog/go-256ecc-pqc)
- [The FIPS 140-3 Go Cryptographic Module](https://go.dev/blog/fips140)
- [FIPS 140-3 documentation](https://go.dev/doc/security/fips140)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
