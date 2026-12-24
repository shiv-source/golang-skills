# Security

## Read this when

Reviewing a change for security, or touching a trust boundary, untrusted input,
SQL, filesystem paths, secrets, crypto, TLS, headers, body limits, or
dependencies. Measurement is in `benchmarking.md`.

**Version:** Go 1.27.x. `os.Root` and `crypto/mlkem` are Go 1.24+;
`crypto/mldsa` and `http.Server.MaxHeaderValueCount` are Go 1.27;
`runtime/secret` is experimental behind `GOEXPERIMENT=runtimesecret` on
linux/amd64 and linux/arm64 (Go 1.26+).

## Hard rules

- Name the trust boundary. Treat every header, path, query, body, filename, and
  URL crossing it as data, never as code, SQL, path, or command.
- Validate type, length, range, and enum at the boundary; bound every body,
  stream, and decompressed payload. Use parameterized SQL only; identifiers and
  sort order need an allowlist.
- Confine a user path with `os.Root`, not `filepath.Clean` or a prefix check.
- Use `crypto/rand` for randomness and `crypto/subtle` to compare secrets;
  never `math/rand` for security. Do not write custom crypto; hash passwords
  with `argon2id` or `bcrypt`.
- The TLS floor is 1.2; never lower `MinVersion`, set
  `InsecureSkipVerify: true`, or accept an unverified certificate.
- Load secrets from the environment or a secret manager; never log or return a
  token, password, cookie, authorization header, or personal data.
- Set timeouts, header caps, body limits, and security headers centrally.
- Keep `govulncheck` clean, fuzz parsers, run `-race` and `go vet`, and review
  each dependency addition.

## Data protection

- Classify data as public, internal, confidential, or restricted, and carry the
  handling rule with the field.
- Collect the minimum for the stated purpose; define retention and deletion. No
  field without an owner, a purpose, and an expiry.
- Encrypt confidential and restricted data at rest with managed keys, and in
  transit with the TLS floor above. Never put such data in a log or trace.
- Grant least privilege: one credential per component, narrow database roles,
  and no shared administrator secret. Read only the columns needed.
- Log access to restricted data with who, what, when, and the outcome; ship those
  logs to an append-only sink. Alert on failed or bulk access.
- Backups and test data share the classification; scrub production copies before
  testing.

## Trust boundaries and input

```go
func readUpload(uploadDir, name string) ([]byte, error) {
	const maxFileBytes = 1 << 20

	root, err := os.OpenRoot(uploadDir)
	if err != nil {
		return nil, fmt.Errorf("open upload root: %w", err)
	}
	defer root.Close()

	f, err := root.Open(name)
	if err != nil {
		return nil, fmt.Errorf("open %q: %w", name, err)
	}
	defer f.Close()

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

`io.LimitReader` returns a short read without an error, so read one byte past
the cap and reject the result by length; a bare `LimitReader` would silently
truncate the upload.

`os.Root` (Go 1.24) blocks names and symlinks that escape the root, but not
filesystem boundaries, bind mounts, `/proc`, or device files. File and JSON
depth belongs to `data-json-io.md`.

- SQL: `db.QueryContext(ctx, "SELECT id FROM orders WHERE id = $1", id)`;
  placeholder syntax follows the driver. Never concatenate input, and escape
  `%` and `_` before `LIKE`.
- HTML and JSON: use `html/template` only (never cast to `template.HTML`) and
  prefer `encoding/json/v2`, which rejects invalid UTF-8 and duplicate object
  names by default. CSP is defense in depth, not escaping.
- Commands: `exec.CommandContext` with slice arguments, never a shell string or
  `sh -c` built from input.
- SSRF: allow only `http` and `https`; reject loopback, private, link-local,
  ULA, and metadata addresses at dial time, then revalidate redirects and cap
  them. Clients: `http-operations.md`.

## Crypto and secrets

- `crypto/rand.Text` (1.24) returns a token with at least 128 bits of entropy;
  `crypto/subtle.ConstantTimeCompare` compares secrets without the timing leak
  of `bytes.Equal`.
- Use `crypto/mlkem` (1.24) for post-quantum key establishment and
  `crypto/mldsa` (1.27) for FIPS 204 signatures; `MLDSA44` is the recommended
  baseline, and
  TLS 1.3 accepts `MLDSA44`, `MLDSA65`, and `MLDSA87`. Never invent a scheme,
  reuse a nonce, or mix a key with a different parameter set.
- `golang.org/x/crypto/bcrypt` only handles 72 password bytes:
  `GenerateFromPassword` returns `ErrPasswordTooLong` above that, so reject the
  input explicitly or deliberately pre-hash it. Tune `argon2id` time, memory,
  and parallelism to the deployment budget and store the parameters beside the
  hash.
- One source of truth per secret: rotate at the source, and redact errors before
  a client or a crash report sees them.
- `runtime/secret` erases temporary storage in `secret.Do`; it is a narrow tool,
  not a secret store, and needs the experiment build and supported platform.

## Transport, headers, and limits

- Keep Go's TLS 1.2 minimum, or raise it to 1.3 when clients support it; load
  certificates from restricted files and never disable verification.
- Set headers centrally: HSTS only over HTTPS, a CSP for HTML, and `nosniff`,
  `Referrer-Policy`, and `Cache-Control: no-store` for sensitive responses.
  Configure the framework's own layer; do not copy a middleware recipe here.
- CORS allows exact origins, never a wildcard with credentials, and is not CSRF
  protection. For cookie-authenticated changes, use `SameSite` plus a
  per-session token.
- Set `ReadHeaderTimeout`, `ReadTimeout`, `WriteTimeout`, `IdleTimeout`,
  `MaxHeaderBytes`, and `MaxHeaderValueCount` (1.27, default
  `http.DefaultMaxHeaderValueCount` = 500); mechanics are in `http-services.md`.
- Use `http.MaxBytesReader` before decoding and `io.LimitReader` for streams.
  For gzip, zip, or tar, bound the decompressed size, not the compressed count.

## Supply chain and verification

- `govulncheck ./...` reports vulnerabilities whose symbol is reachable from
  the module. Update the Go patch release and the dependency; transitive is not
  a waiver.
- `go list -m -u all` shows updates to review, not to apply blindly. Dependency
  policy and the catalog are in `ecosystem-packages.md`.
- Fuzz every parser with `go test -fuzz=FuzzX -fuzztime=30s ./pkg` and keep the
  failing input as a seed. The race detector sees only executed paths; `go vet`
  catches suspicious constructs; in 1.27 `go test` runs `stdversion` too.

```bash
go vet ./...
go test -race ./...
go test -fuzz=FuzzParser -fuzztime=30s ./pkg
govulncheck ./...
```

## Bad to good

| Bad | Good |
| --- | --- |
| `"SELECT * FROM users WHERE id = '" + id + "'"` | `QueryContext(ctx, "... WHERE id = $1", id)` |
| `filepath.Join(root, name)` then `os.Open` | `os.OpenRoot(root)` then `root.Open(name)` |
| `math/rand.Int()` for a reset token | `crypto/rand.Text()` |
| `bytes.Equal(got, want)` for a token | `subtle.ConstantTimeCompare(got, want) == 1` |
| `&tls.Config{InsecureSkipVerify: true}` | A real CA pool; verification stays on |
| `io.ReadAll(r.Body)` | `io.ReadAll(http.MaxBytesReader(w, r.Body, maxBody))` |
| A transitive `govulncheck` finding ignored | Update or replace the dependency |

## Checklist

- [ ] The trust boundary is named; inputs are typed, validated, and bounded.
- [ ] SQL is parameterized; identifiers and sort order are allowlisted.
- [ ] User paths are confined by `os.Root`, not `filepath.Clean`.
- [ ] Randomness is `crypto/rand`; secret comparison uses `crypto/subtle`.
- [ ] No hand-rolled crypto; passwords use `argon2id` or `bcrypt`.
- [ ] TLS is 1.2+ with verification on, and secrets stay out of source, logs,
      traces, and errors.
- [ ] Timeouts, header caps, body and decompression limits, and security
      headers are set.
- [ ] `govulncheck` is clean, parsers are fuzzed, `-race` and `go vet` pass, and
      dependencies are reviewed.

## Sources

- [Go security best practices](https://go.dev/doc/security/best-practices), [vulnerability database and `govulncheck`](https://go.dev/doc/security/vuln/), [fuzzing](https://go.dev/doc/security/fuzz/), [race detector](https://go.dev/doc/articles/race_detector)
- [Go 1.24 release notes](https://go.dev/doc/go1.24) — `os.Root`, `crypto/mlkem`, `crypto/rand.Text`; [Go 1.26 release notes](https://go.dev/doc/go1.26) — [`runtime/secret`](https://pkg.go.dev/runtime/secret)
- [`crypto/rand`](https://pkg.go.dev/crypto/rand), [`crypto/subtle`](https://pkg.go.dev/crypto/subtle), [`crypto/tls`](https://pkg.go.dev/crypto/tls), [`crypto/mldsa`](https://pkg.go.dev/crypto/mldsa), [`golang.org/x/crypto/bcrypt`](https://pkg.go.dev/golang.org/x/crypto/bcrypt)
- [Go 1.27 release notes](https://go.dev/doc/go1.27) — `crypto/mldsa`, `http.Server.MaxHeaderValueCount`
