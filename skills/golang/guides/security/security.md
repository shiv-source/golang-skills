# Security

## Read this when

Reviewing a change for security or a trust boundary: untrusted input, SQL, paths, secrets, crypto, TLS, headers, body
limits, dependencies, or supply-chain verification. Auth/session design is in
`../auth-and-sessions/auth-and-sessions.md`; file/process mechanics are in `../os-and-files/os-and-files.md`.

**Version:** Go 1.27.x. `os.Root`/`crypto/mlkem` are Go 1.24+; `crypto/mldsa`/`http.Server.MaxHeaderValueCount` are Go
1.27; `runtime/secret` is Linux amd64/arm64 experimental (Go 1.26+); `tls.Config.Rand` is deprecated in Go 1.27. Go
1.27.5 adds checksum-database ML-DSA verification, TLS group/key-share backports, and the updated FIPS v1.26.0 snapshot;
Go 1.26 introduced PQ TLS defaults and FIPS v1.26.0.

## Hard rules

- Name the trust boundary and treat headers, paths, queries, bodies, filenames, and URLs as data—never as code, SQL,
  paths, or commands.
- Validate type, length, range, and enum; bound bodies, streams, and decompressed payloads. Use parameterized SQL and
  allowlisted identifiers/sort order.
- Confine paths with `os.Root`/`os.OpenInRoot`; lexical checks never replace `Root`. Use `exec.CommandContext` with
  argument slices, never shell strings.
- Use `crypto/rand` and `crypto/subtle`; never `math/rand` for security and never invent crypto. Keep TLS verification
  on and never weaken PQC defaults by habit.
- Load secrets from env/secret manager; never log/return tokens, passwords, cookies, auth headers, or PII. Set timeouts,
  header/body limits, and security headers centrally.
- Use Go 1.27.5+ (current 1.27 patch), run `govulncheck`, keep dependencies patched, and record verification output.

## Route this topic

| Task or need                                                                                        | Read                                       |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Trust boundaries, input/SQL/path/command validation, SSRF, browser protection, headers, body limits | [trust-boundaries.md](trust-boundaries.md) |
| Crypto, secrets, TLS/PQC, FIPS 140-3, certificates, rotation                                        | [crypto-tls-fips.md](crypto-tls-fips.md)   |
| Checksums, toolchain patches, `govulncheck`, dependency review, fuzz/race verification              | [supply-chain.md](supply-chain.md)         |

Load one primary leaf; add a second only for a named boundary or review.

## Related references

- Read `../auth-and-sessions/auth-and-sessions.md` for authentication, sessions, CSRF/CORS, and authorization.
- Read `../os-and-files/os-and-files.md` for path confinement, permissions, and child processes.

## Sources

- [Go security best practices](https://go.dev/doc/security/best-practices)
- [Go vulnerability database and `govulncheck`](https://go.dev/doc/security/vuln/)
- [Go, 256-bit ECC, and Post-Quantum Cryptography](https://go.dev/blog/go-256ecc-pqc)
- [FIPS 140-3 documentation](https://go.dev/doc/security/fips140)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
