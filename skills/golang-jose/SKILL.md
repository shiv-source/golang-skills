---
name: golang-jose
description: Use when signing, verifying, encrypting, decrypting, or reviewing JOSE JWS, JWE, JWK, JWKS, or JWT tokens in Go 1.27.x with github.com/go-jose/go-jose/v4, including algorithm allowlists, claims validation, key policy, ML-DSA, headers, or token tests.
---

# go-jose v4 on Go 1.27

## Version policy

**Go 1.27.x only. The module's `go` line is law.** Read `go.mod` first.

- Below Go 1.27, recommend an upgrade; never downgrade `go` or add shims. Use **go1.27.5** (2026-12-08) or newer 1.27.x.
- **go-jose v4.1.9 only** — latest tagged v4 (verified 2026-12-26); re-verify the latest v4 tag before upgrade. The
  untagged v5 pseudo-version (`v5.0.0-20261218202127-2ab6dbb21f4e`, `go 1.27.0`) is excluded; v4.1.9's `go 1.24.0`
  module floor does not relax Go 1.27.x-only.
- Security history: v4.1.4 fixes a JWE decryption panic (`GHSA-78h2-9frx-2jm8`); v4.1.5–v4.1.7 are security/hardening
  fixes (v4.1.6 RSA modulus cap/CEK rejection; v4.1.7 limits and parse deprecations); v4.1.8 adds ML-DSA (Go 1.27+);
  v4.1.9 bug-fix release (`OpaqueSigner` key-type regression, `ErrUnsupportedKeyType` for unsupported EC curve/oversized
  RSA modulus; release notes do not label it a security fix).
- Requires companion `golang` skill by name for Go-level, protocol, fetch-trust, rotation, and audit policy; never copy
  v3 patterns or add a baseline.

| Outdated                                                     | Current                                                                              |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `github.com/go-jose/go-jose/v3` or old v4                    | `github.com/go-jose/go-jose/v4` v4.1.9+                                              |
| `jose.ParseSigned`/`jose.ParseEncrypted` (deprecated v4.1.7) | `ParseSignedCompact`/`ParseSignedJSON`; `ParseEncryptedCompact`/`ParseEncryptedJSON` |
| Root parse auto-detects compact vs JSON                      | Explicit parser for the expected serialization                                       |
| Expecting `jwt`-native ML-DSA helpers                        | `[]jose.SignatureAlgorithm` + `jwt.Signed(jose.Signer)` (v4.1.8+, Go 1.27+)          |

## Project check

1. Read `go.mod`: confirm Go `1.27.x` and go-jose `v4.1.9+`; replace v3/old v4 or verify the pinned tag. Inventory
   signing, verification, encryption, JWK/JWKS loading, caching, rotation, and tests; follow the repo's package choice.
2. Record allowlists, claims and `typ`/`cty`, key sources, limits, and any `Unsafe*`, direct JWK unmarshal, `jku`/`x5u`,
   `zip`, or `Max*` override; find real test, race, lint, and fixture commands.

## Route the task

| Request                                                                                                                   | Read                      |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| JWS sign/verify, JWT claims, OWASP signing choice, ML-DSA, detached/`b64`/headers, DPoP/logout/PAR primitives, tests/fuzz | `jws-and-jwt.md`          |
| JWE encrypt/decrypt, `alg`/`enc`, `zip`/nesting bounds, `jwt.ParseEncrypted` limits, JWE globals                          | `jwe.md`                  |
| JWK/JWKS parsing, key policy, `Max*` bounds, rotation/revocation hooks                                                    | `jwk-and-jwks.md`         |
| Protocol flows, JWKS fetch trust/SSRF, OIDC/OAuth2, rotation/tenant runbooks, audit/metrics, Go rules                     | `golang` skill references |

Load one primary reference; add another only for a named boundary. The `golang` companion owns Go-level and protocol
policy.

## Hard rules

- **Explicit parsers, non-empty allowlists.** Use `jose.ParseSignedCompact`/`ParseSignedJSON` and
  `jose.ParseEncryptedCompact`/`ParseEncryptedJSON`; never deprecated root parsers. `jwt.ParseSigned`/`ParseEncrypted`/
  `ParseSignedAndEncrypted` are non-deprecated and compact-only.
- **Verify/decrypt before trust.** Parsing checks structure and allowlists only; call `Verify`/`DetachedVerify`/
  `VerifyMulti` or `Decrypt`/`DecryptMulti` before reading payloads (`jwt.ParseSigned` verifies at `Claims(key)`). Never
  trust `Unsafe*`; fail closed (401).
- **Headers fail closed.** Reject unexpected detached/`b64=false`, unknown or unprotected `crit`, duplicate
  protected/unprotected headers (go-jose keeps protected first), `jku`/`x5u` (never fetch), and unverified `x5c`; verify
  `x5c` with `Header.Certificates`, and check `typ`/`cty` confusion.
- **Signing and claims.** Allowlist per issuer/key (never header-selected `alg`); never `none` or MAC/asymmetric mixing;
  RSA ≥2048 policy. OWASP: ES384 preferred, PS256–PS512 fallback, ML-DSA per RFC 9964, HMAC-SHA-2 only with shared
  secret (EdDSA RFC 8037; avoid ES256/RS256–RS512/EdDSA/Ed25519). `Validate` uses 1m leeway and skips zero
  `Expected`/absent claims: require `iss`/`aud`/`exp` (+ profiled `nbf`/`iat`), exact `iss`, our audience, and
  `ValidateWithLeeway` 30–60s.
- **JWE, keys, and bounds.** Separate `alg`/`enc` allowlists (RFC 7516/7518); prefer AEAD `A256GCM`/`A128GCM` and
  `RSA-OAEP-256` (RSA ≥2048 policy), `A256KW`/`A128KW`, `ECDH-ES`/`ECDH-ES+A128KW`/`ECDH-ES+A256KW`, or `dir`; deny
  `RSA1_5`/`RSA-OAEP`, PBES2, `ED25519` (defined but not implemented for JWE); bind keys (`use`/`key_ops`/`alg`/`kid`).
  Reject `zip` unless required; bound sizes. `jwt.ParseEncrypted`/`ParseSignedAndEncrypted` accept symmetric `alg` only;
  asymmetric JWE JWTs use jose parsers + `Decrypt()` + JSON claims.
- **Globals and JWK/JWKS.** Set `MaxRSAModulusBits` (4096; JWK parsing and x5c verification via `Header.Certificates`),
  `MaxSignatures` (32), `MaxRecipients` (32) before parsing; never raise without review. Never unmarshal a single
  untrusted JWK; parse bounded `JSONWebKeySet` and require `Valid()`/`IsPublic()`, policy fields, unique `kid`; details
  in `jwk-and-jwks.md`.
- **ML-DSA.** `MLDSA44`/`MLDSA65`/`MLDSA87` (RFC 9964, Go 1.27+) sign via `jose.NewSigner` + `jwt.Signed`; `jwt`
  docs/tests do not cover ML-DSA in v4.1.9; never for JWE.
- **Operations and Go floor.** Never log tokens/keys/verifiers/CEKs or auth headers; audit time, tenant, `iss`/`aud`,
  `jti`/`kid`, and result without secrets; redact `Authorization`; use `<redacted>`. Follow `golang` for protocol flows,
  fetch trust/SSRF, rotation, and metrics; do not hand-roll JOSE or copy a baseline.

## Top go-jose mistakes to avoid

| Do not write                                                                        | Write                                                                                           |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Root `jose.ParseSigned`/`ParseEncrypted`, header-selected/mixed alg allowlists      | Explicit compact/JSON parser; per issuer/key allowlist; no `none`; never mix MAC and asymmetric |
| Trusting parse output without `Verify`/`Decrypt`; `UnsafeClaimsWithoutVerification` | Verify/decrypt first; `Claims(key, &claims)` + checks                                           |
| `Validate` alone (1m leeway; skips absent claims/zero `Expected`)                   | Explicit `iss`/`aud`/`exp` and `ValidateWithLeeway` 30–60s                                      |
| `jwt.ParseEncrypted` for RSA-OAEP-256/ECDH-ES JWE JWTs                              | jose parser + `Decrypt()` + JSON claims validation                                              |
| Expecting `jwt`-native ML-DSA; late/raised `Max*`; direct untrusted JWK unmarshal   | `jose` signer + `jwt.Signed`; 4096/32/32 before parsing; bounded `JSONWebKeySet` + policy       |
| Accepting `zip`/PBES2/`RSA1_5`/`RSA-OAEP`; fetching `jku`/`x5u`                     | Explicit allowlists; reject `zip`; never fetch                                                  |

## Workflow

1. Read `go.mod`; confirm Go 1.27.x and go-jose v4.1.9+, then inspect boundaries, keys, and limits.
2. Read one primary reference; add another only for a named boundary; follow `golang` for Go/protocol policy.
3. Make the smallest correct change with explicit parsers, allowlists, verified keys, and config limits; add tests/fuzz
   for malformed, alg, claim, header, size, and rotation cases; compile examples and run checks.

## Verify

```bash
gofmt -l .
go vet ./...
go test -count=1 -race ./...
go mod tidy -diff
golangci-lint run ./...
```

Add bounded fuzz runs where parsers accept untrusted tokens. Confirm no deprecated root parser calls remain. Never claim
a command passed without output; if a tool or fixture is missing, say so.

## Red flags

- "`ParseSigned` handles both formats" / "parse now, verify later" / "allow every alg the issuer might use."
- "Pick the verifier from `alg`" / "`UnsafeClaimsWithoutVerification` then verify."
- "`Validate` checks everything" / "zero `Expected` fields are fine" / "enable `zip`."
- "`jwt.ParseEncrypted` handles RSA-OAEP-256" / "`jwt` has ML-DSA-specific helpers."
- "Raise `MaxSignatures` or set globals late" / "unmarshal the JWK locally" / "fetch `jku`/`x5u`."
- "One valid-token test is enough."

## Sources

- [go-jose v4.1.9 source](https://github.com/go-jose/go-jose/tree/v4.1.9)
- [go-jose package documentation](https://pkg.go.dev/github.com/go-jose/go-jose/v4@v4.1.9)
- [go-jose jwt package documentation](https://pkg.go.dev/github.com/go-jose/go-jose/v4/jwt@v4.1.9)
- [go-jose releases](https://github.com/go-jose/go-jose/releases)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [RFC 7515](https://www.rfc-editor.org/rfc/rfc7515.html), [RFC 7516](https://www.rfc-editor.org/rfc/rfc7516.html),
  [RFC 7517](https://www.rfc-editor.org/rfc/rfc7517.html), [RFC 7518](https://www.rfc-editor.org/rfc/rfc7518.html),
  [RFC 7519](https://www.rfc-editor.org/rfc/rfc7519.html), [RFC 7797](https://www.rfc-editor.org/rfc/rfc7797.html),
  [RFC 8037](https://www.rfc-editor.org/rfc/rfc8037.html), [RFC 8725](https://www.rfc-editor.org/rfc/rfc8725.html),
  [RFC 9964](https://www.rfc-editor.org/rfc/rfc9964.html)
- [OWASP JSON Web Token Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html)
