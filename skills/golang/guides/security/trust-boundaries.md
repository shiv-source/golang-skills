# Security: Trust Boundaries and Input

## Read this when

Validating trust boundaries, untrusted input, SQL, paths, commands, SSRF, browser cross-origin requests, headers, or
request/response limits.

**Version:** Go 1.27.x. `os.Root`/`crypto/mlkem` are Go 1.24+; `http.CrossOriginProtection` is Go 1.25+;
`http.Server.MaxHeaderValueCount` and `crypto/mldsa` are Go 1.27.

## Hard rules

- Name the trust boundary. Treat every header, path, query, body, filename, and URL crossing it as data, never as code,
  SQL, path, or command.
- Validate type, length, range, and enum; bound bodies, streams, and decompressed payloads. Use parameterized SQL only;
  allowlist identifiers and sort order.
- Confine user paths with `os.Root`/`os.OpenInRoot`. `filepath.IsLocal`/ `Localize` are lexical only; never use
  `filepath.Clean` plus a prefix.
- Use `exec.CommandContext` with argument slices, never shell strings or `sh -c` built from input. Allow only
  `http`/`https` for outbound URLs and enforce SSRF checks at dial time, including redirects.
- Set security headers, server timeouts, header caps, and body limits centrally; log detail, never return internal error
  text to clients.

## Threat-modeling checklist

Before changing a boundary, name the asset, actor, entry point, trust crossing, and failure mode. Check:

- [ ] Which fields are attacker-controlled, and what are their hard bounds?
- [ ] What parser, SQL statement, path, command, or URL consumes each field?
- [ ] What happens on missing, duplicate, malformed, oversized, or partial input?
- [ ] Are errors, logs, and metrics free of secrets and internal detail?
- [ ] Do tests cover rejection paths, not only the happy path?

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

`io.LimitReader` silently truncates; read one byte past the cap and reject by length.

`os.Root` blocks `..` and escaping symlinks but not mount points, device files, `/proc` special files, or platform
limits (`GOOS=js` symlink TOCTOU; Plan 9 lexical). On Unix, `Root.Chmod`/`Chown`/`Chtimes` can race if a symlink target
is swapped mid-operation; prefer descriptor-based operations or verify the target. `filepath.IsLocal`/`Localize` are
lexical only.

- SQL: `db.QueryContext(ctx, "SELECT id FROM orders WHERE id = $1", id)`; placeholders follow the driver. Never
  concatenate input; escape `%`/`_` for `LIKE`. Use `html/template` only (never `template.HTML`). `encoding/json/v2`
  rejects invalid UTF-8/duplicate names; v1 preserves legacy behavior—choose deliberately and test the wire contract.
- Commands: `exec.CommandContext` with slice arguments, never shell strings or `sh -c` built from input. SSRF: allow
  only `http`/`https`; reject loopback/private/link-local/ULA/CGNAT/unspecified/multicast/metadata at dial time (prefer
  an allowlist); revalidate redirects and cap them.
- Browser cross-origin requests: `http.CrossOriginProtection` (`../http-services/http-services.md`) uses Fetch metadata
  and Origin/Host checks; it is not a CSRF-token replacement for non-browser clients or state-changing GETs.
- SSRF address checks: `netip.Addr.IsGlobalUnicast()` alone is insufficient; combine it with the explicit
  private/ULA/CGNAT/loopback/link-local/unspecified/ multicast deny list or a stricter allowlist
  (`../networking/networking.md`).

## Headers and limits

Set headers centrally: HSTS only over HTTPS, CSP, `nosniff`, `Referrer-Policy`, `Cache-Control: no-store` for sensitive
responses. CORS/CSRF/session: `../auth-and-sessions/auth-and-sessions.md`. Set timeouts, `MaxHeaderBytes`, and
`MaxHeaderValueCount` (1.27, default 500) per `../http-services/http-services.md`; use
`http.MaxBytesReader`/`io.LimitReader` and bound decompressed gzip/zip/tar.

## Bad to good

```go
// Partial: imports context, crypto/tls, database/sql, fmt, math/rand as mathrand, os, path/filepath.
// Bad: path join, string SQL, weak randomness, disabled TLS verification, ignored errors.
func reset(ctx context.Context, db *sql.DB, dir, name, id string) (string, error) {
	_, _ = db.Exec("DELETE FROM sessions WHERE id = '" + id + "'")
	_ = os.Remove(filepath.Join(dir, name))
	return fmt.Sprint(mathrand.Int()), nil
}

var badTLS = &tls.Config{InsecureSkipVerify: true}
```

```go
// Partial: imports context, crypto/rand as rand, crypto/tls, database/sql, errors, os.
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

- [ ] Threat actor, assets, and trust crossings identified.
- [ ] Inputs validated/bounded; SQL parameterized; identifiers allowlisted.
- [ ] Paths use `os.Root`/`OpenInRoot`; lexical checks are not symlink safety.
- [ ] Commands use argument slices; SSRF checks run at dial time and on redirects.
- [ ] Security headers, timeouts, header caps, and body limits are set centrally.
- [ ] Tests cover malformed, oversized, traversing, and unauthorized input.

## Verify

```bash
go vet ./...
go test -race ./...
govulncheck ./...
```

## Related references

- Read `security.md` for the hub to crypto/TLS/FIPS and supply-chain guides.
- Read `../http-services/http-services.md` for server timeouts, headers, and middleware.

## Sources

- [Go security best practices](https://go.dev/doc/security/best-practices)
- [Traversal-resistant file APIs](https://go.dev/blog/osroot)
- [`net/http`](https://pkg.go.dev/net/http)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
