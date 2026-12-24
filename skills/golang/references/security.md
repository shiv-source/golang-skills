# Security

## Read this when

Reviewing a change for security or a trust boundary: untrusted input, SQL,
paths, secrets, crypto, TLS, headers, body limits, or dependencies. Auth/session
design is in `auth-and-sessions.md`; file/process mechanics in `os-and-files.md`.

**Version:** Go 1.27.x. `os.Root`/`crypto/mlkem` are Go 1.24+;
`crypto/mldsa`/`http.Server.MaxHeaderValueCount` are Go 1.27; `runtime/secret`
is Linux amd64/arm64 experimental (Go 1.26+); `tls.Config.Rand` is deprecated
in Go 1.27. ML-DSA checksum verification, TLS PQC defaults, and FIPS v1.26.0
require the current 1.27 security patch.

## Hard rules

- Name the trust boundary. Treat every header, path, query, body, filename, and
  URL crossing it as data, never as code, SQL, path, or command.
- Validate type, length, range, and enum; bound bodies, streams, and decompressed
  payloads. Use parameterized SQL only; allowlist identifiers and sort order.
- Confine paths with `os.Root`/`os.OpenInRoot`; `filepath.IsLocal`/`Localize`
  are lexical only and never replace `Root`. Never use `filepath.Clean` plus a
  prefix.
- Use `crypto/rand` for randomness and `crypto/subtle` for secret comparison;
  never `math/rand` for security. No custom crypto; password hashing uses
  `argon2id`/`bcrypt` per `auth-and-sessions.md`.
- Keep verification on; TLS floor is 1.2+. Never set `InsecureSkipVerify` or
  lower `MinVersion`. Do not set `CurvePreferences` by habit (it can disable PQC
  `X25519MLKEM768`); `go 1.24+` in `go.mod` enables PQ defaults.
- Load secrets from environment or a secret manager; never log/return tokens,
  passwords, cookies, auth headers, or PII. Set timeouts, header caps, body
  limits, and security headers centrally.

## Trust boundaries and input

```go
func readUpload(uploadDir, name string) ([]byte, error) {
	const maxFileBytes = 1 << 20
	f, err := os.OpenInRoot(uploadDir, name)
	if err != nil {
		return nil, fmt.Errorf("open %q: %w", name, err)
	}
	defer func() { _ = f.Close() }()
	data, err := io.ReadAll(io.LimitReader(f, maxFileBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read %q: %w", name, err)
	}
	if len(data) > maxFileBytes {
		return nil, fmt.Errorf("%q exceeds %d bytes", name, maxFileBytes)
	}
	return data, nil
}
```

`io.LimitReader` silently truncates; read one byte past the cap and reject by
length.

`os.Root` blocks `..` and escaping symlinks but not mount points, device files,
`/proc` special files, or platform limits (`GOOS=js` symlink TOCTOU; Plan 9
lexical). On Unix, `Root.Chmod`/`Chown`/`Chtimes` can race if a symlink target
is swapped mid-operation; prefer descriptor-based operations or verify the
target. `filepath.IsLocal`/`Localize` are lexical only.

- SQL: `db.QueryContext(ctx, "SELECT id FROM orders WHERE id = $1", id)`;
  placeholders follow the driver. Never concatenate input; escape `%`/`_` for
  `LIKE`. Use `html/template` only (never `template.HTML`). `encoding/json/v2`
  rejects invalid UTF-8/duplicate names; v1 preserves legacy behavior—choose
  deliberately and test the wire contract.
- Commands: `exec.CommandContext` with slice arguments, never shell strings or
  `sh -c` built from input. SSRF: allow only `http`/`https`; reject loopback,
  private, link-local, ULA, CGNAT, unspecified, multicast, and metadata
  addresses at dial time (prefer an allowlist); revalidate redirects and cap
  them.
- Browser cross-origin requests: `http.CrossOriginProtection` (`http-services.md`)
  is Fetch-metadata/origin protection, not a CSRF-token replacement for
  non-browser clients/state-changing GETs.

## Crypto, secrets, and PQC

- `crypto/rand.Text` gives 128-bit entropy; `crypto/subtle` compares secrets
  safely. Never use `math/rand`, invent crypto, or reuse a nonce.
- `crypto/mlkem` covers PQ key establishment; `crypto/mldsa` (Go 1.27) covers
  FIPS 204 signatures (docs recommend `MLDSA44`). TLS 1.3 supports
  `MLDSA44/65/87`; do not mix parameter sets.
- Current-patch TLS 1.3 clients send only `X25519MLKEM768` and P-384 key
  shares; clients/TLS 1.3 servers prefer P-384/P-521 over X25519/P-256.
  GODEBUG policy (current patch): `tlskex=pq`, `tlskex=no256ecc`,
  `tlsauth=no256ecc`, `tlsauth=pq`; `tlsdemote256ecc=0` restores old order.
  Earlier 1.27 patches lack these defaults/GODEBUGs. `CurvePreferences` can
  disable PQ.
- Private-root certs can use ML-DSA, P-384, P-521, or RSA; browsers plan to stop
  trusting P-256 CAs by March 2027.
- Rotate secrets at the source and redact errors before clients/crash reports.
  KDF tuning, token rotation, and sessions are in `auth-and-sessions.md`.
  `runtime/secret` (Linux amd64/arm64, `GOEXPERIMENT=runtimesecret`) erases
  temporaries but is not a secret store; 1.27 child goroutines inherit secret
  mode. `tls.Config.Rand` is deprecated; tests use
  `testing/cryptotest.SetGlobalRandom(t, seed)`.

## FIPS 140-3

- `GODEBUG=fips140=on` enables approved algorithms, self-tests, and FIPS TLS;
  `fips140=only` is experimental strict mode.
- The current 1.27 security patch ships v1.26.0 (ML-DSA); build with
  `GOFIPS140=v1.26.0`; earlier 1.27 patches have an earlier iteration.
  `GOFIPS140=certified` selects v1.0.0 until Go 1.28 (no ML-DSA). Verify with
  `go version -m`; FIPS is compliance, not threat modeling.

## Transport, headers, and limits

Set headers centrally: HSTS only over HTTPS, CSP, `nosniff`, `Referrer-Policy`,
`Cache-Control: no-store` for sensitive responses. CORS/CSRF/session rules are
in `auth-and-sessions.md`. Set server timeouts, `MaxHeaderBytes`, and
`MaxHeaderValueCount` (1.27, default 500) per `http-services.md`; use
`http.MaxBytesReader`/`io.LimitReader` and bound decompressed gzip/zip/tar.

Go 1.27 TLS adds `ConnectionState.LocalCertificate`,
`QUICConfig.ClientHelloInfoConn`, and ALPN on custom `net/http` connections
implementing `ConnectionState() tls.ConnectionState`; x509 `SystemCertPool`
respects `SSL_CERT_FILE`/`SSL_CERT_DIR` on Windows/Darwin
(`x509sslcertoverrideplatform=0` disables).

## Supply chain and verification

- `govulncheck ./...` reports reachable vulnerabilities; update Go and
  dependencies (transitive is not a waiver). The current 1.27 security patch
  verifies Ed25519 + ML-DSA-44 checksums; earlier patches do not. Update
  local/CI toolchains.
- `go list -m -u all` shows updates to review, not apply blindly
  (`ecosystem-packages.md`). Fuzz parsers
  (`go test -fuzz=FuzzX -fuzztime=30s ./pkg`) with small seeds. `-race` sees only
  executed paths; `go vet` catches constructs; `go test` runs `stdversion`.

```bash
go vet ./...
go test -race ./...
go test -fuzz=FuzzParser -fuzztime=30s ./pkg
govulncheck ./...
```

## Bad to good

```go
// Bad: path join, string SQL, weak randomness, disabled TLS verification.
func reset(db *sql.DB, dir, name, id string) string {
	_, _ = db.Exec("DELETE FROM sessions WHERE id = '" + id + "'")
	_ = os.Remove(filepath.Join(dir, name))
	return fmt.Sprint(mathrand.Int())
}

var badTLS = &tls.Config{InsecureSkipVerify: true}
```

```go
// Good: Root confinement, parameterized SQL, crypto randomness, verified TLS.
func reset(ctx context.Context, db *sql.DB, dir, name, id string) (string, error) {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return "", err
	}
	defer func() { _ = root.Close() }()
	if err := root.Remove(name); err != nil && !errors.Is(err, os.ErrNotExist) {
		return "", err
	}
	_, err = db.ExecContext(ctx, "DELETE FROM sessions WHERE id = $1", id)
	if err != nil {
		return "", err
	}
	return rand.Text(), nil
}

var goodTLS = &tls.Config{MinVersion: tls.VersionTLS13}
```

## Checklist

- [ ] Trust boundary named; inputs validated/bounded; SQL parameterized; paths
      use `os.Root`/`OpenInRoot` (lexical checks are not symlink safety).
- [ ] Crypto uses `rand`/`subtle`; no hand-rolled crypto; TLS verification and PQC
      defaults preserved; auth/session rules in `auth-and-sessions.md`.
- [ ] Current 1.27 security patch and dependencies updated; FIPS choice recorded
      if regulated; secrets stay out of logs/errors; timeouts/headers/body
      limits set; `govulncheck` clean, parsers fuzzed, `-race`/vet pass.

## Related references

- Read `auth-and-sessions.md` for authentication, sessions, CSRF/CORS, and
  authorization.
- Read `os-and-files.md` for path confinement, permissions, and child processes.

## Sources

- [Go security best practices](https://go.dev/doc/security/best-practices)
- [Go vulnerability database and `govulncheck`](https://go.dev/doc/security/vuln/)
- [Go, 256-bit ECC, and Post-Quantum Cryptography](https://go.dev/blog/go-256ecc-pqc)
- [The FIPS 140-3 Go Cryptographic Module](https://go.dev/blog/fips140)
- [FIPS 140-3 documentation](https://go.dev/doc/security/fips140)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Traversal-resistant file APIs](https://go.dev/blog/osroot)
- [`crypto/rand`](https://pkg.go.dev/crypto/rand), [`crypto/subtle`](https://pkg.go.dev/crypto/subtle), [`crypto/tls`](https://pkg.go.dev/crypto/tls), [`crypto/mldsa`](https://pkg.go.dev/crypto/mldsa)
