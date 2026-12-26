---
name: golang-jose
description: Use when signing, verifying, encrypting, decrypting, or reviewing JOSE JWS, JWE, JWK, JWKS, or JWT tokens in Go 1.27.x with github.com/go-jose/go-jose/v4, including algorithm allowlists, claims validation, key policy, ML-DSA, headers, or token tests.
---

# go-jose v4 on Go 1.27

## Version policy

**Go 1.27.x only. The module's `go` line is law.** Read `go.mod` first.

- Below Go 1.27, recommend an upgrade; never downgrade `go` or add shims. Use **go1.27.5** (2026-12-08) or newer 1.27.x
  and update toolchains.
- **go-jose v4.1.9 only** — latest tagged stable v4 (verified 2026-12-26); re-verify the latest v4 tag before upgrade.
  v5 is an untagged pseudo-version (`v5.0.0-20261218202127-2ab6dbb21f4e`, `go 1.27.0`, `encoding/json/v2` planned) —
  exclude it; the v4.1.9 module's `go 1.24.0` floor does not relax Go 1.27.x-only.
- Security history: v4.1.5–v4.1.7 include security/hardening fixes (v4.1.6 RSA 4096-bit cap/CEK rejection; v4.1.7
  signature/recipient limits and parse deprecations); v4.1.8 adds ML-DSA (Go 1.27+); v4.1.9 fixes
  `OpaqueSigner`/key-type parsing (not security-labeled).
- Requires companion `golang` skill by name for Go-level, protocol, fetch-trust, rotation, and audit policy; never copy
  v3 patterns or add a baseline.

| Outdated                                                     | Current                                                                              |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `github.com/go-jose/go-jose/v3` or old v4                    | `github.com/go-jose/go-jose/v4` v4.1.9+                                              |
| `jose.ParseSigned`/`jose.ParseEncrypted` (deprecated v4.1.7) | `ParseSignedCompact`/`ParseSignedJSON`; `ParseEncryptedCompact`/`ParseEncryptedJSON` |
| Root parse auto-detects compact vs JSON                      | Explicit parser for the expected serialization                                       |
| `jwt`-only ML-DSA assumption                                 | `[]jose.SignatureAlgorithm` + `jwt.Signed(jose.Signer)` (v4.1.8+, Go 1.27+)          |

## Project check

1. Read `go.mod`: confirm Go `1.27.x` and go-jose `v4.1.9+`; replace v3/old v4 or verify the pinned tag. Inventory
   signing, verification, encryption, JWK/JWKS loading, caching, rotation, and tests; follow the repo's package choice.
2. Record allowlists, claims and `typ`/`cty`, key sources, limits, and any `Unsafe*`, direct JWK unmarshal, `jku`/`x5u`,
   `zip`, or `Max*` override; find real test, race, lint, and fixture commands.

## Route the task

| Request                                                                                                                                    | Read                      |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| JWS sign/verify, JWT claims, OWASP signing choice, ML-DSA, detached payload/headers, DPoP/logout/PAR primitives, tests/fuzz                | `jws-and-jwt.md`          |
| JWE encrypt/decrypt, `alg`/`enc`, `zip`/nesting bounds, `jwt.ParseEncrypted` limits, JWK/JWKS parsing, key policy, rotation hooks, globals | `jwe-and-jwk.md`          |
| Protocol flows, JWKS fetch trust/SSRF, OIDC/OAuth2, rotation/tenant runbooks, audit/metrics, Go rules                                      | `golang` skill references |

Load one primary reference; add the other only for a named boundary. The `golang` companion owns Go-level and protocol
policy.

## Hard rules

- **Explicit parsers, non-empty allowlists.** Use `jose.ParseSignedCompact`/`ParseSignedJSON` and
  `jose.ParseEncryptedCompact`/`ParseEncryptedJSON`; never deprecated root `jose.ParseSigned`/`ParseEncrypted`.
  `jwt.ParseSigned`/`ParseEncrypted`/`ParseSignedAndEncrypted` are non-deprecated and compact-only.
- **Verify before trust.** Parsing checks structure and allowlists only: call `Verify`/`DetachedVerify`/`VerifyMulti` or
  `Decrypt`/`DecryptMulti` and check errors before reading payloads; `jwt.ParseSigned` verifies at `Claims(key)`. Never
  trust `UnsafePayloadWithoutVerification` or `UnsafeClaimsWithoutVerification`; fail closed with a generic 401.
- **Headers.** Reject unexpected detached payloads/`b64=false` (RFC 7797 §3), unknown `crit` (RFC 7515 §4.1.11),
  duplicate protected/unprotected headers (RFC 7515 §7.2.1; go-jose merges protected first), `jku`/`x5u` (RFC 7515
  §4.1.2, §4.1.5; never fetch), and unverified `x5c` (RFC 7515 §4.1.6; verify with `Header.Certificates` against trusted
  roots). Check `typ`/`cty` against token-type/nested confusion (RFC 8725 §2.8, §3.11–3.12).
- **JWS signing and claims.** Allowlist per issuer/key; never `none`; never let headers choose `alg`. OWASP JWT: ES384
  preferred for classical interoperability; PS256–PS512 fallback; ML-DSA-44/65/87 per RFC 9964 (check verifier support;
  test larger tokens against transport/storage limits); HMAC-SHA-2 recommended only with a shared secret, never mixed
  with asymmetric keys; ES256, RS256–RS512, and EdDSA/Ed25519 not recommended; EdDSA is RFC 8037. `jwt.Claims.Validate`
  uses 1m leeway and skips zero `Expected` and absent `exp`/`nbf`/`iat`: require `iss`/`aud`/`exp` (plus `nbf`/`iat`
  when profiled), exact `iss`, our audience, and `ValidateWithLeeway` 30–60s.
- **JWE, keys, and bounds.** Use separate `alg`/`enc` allowlists (RFC 7516/7518), not JWS preferences: AEAD `enc`
  `A256GCM`/`A128GCM`; `alg` `RSA-OAEP-256` (RSA 2048–4096), `A256KW`/`A128KW`, `ECDH-ES`/`+A128KW`/`+A256KW`
  (P-256/P-384/P-521/X25519), or `dir`; deny `RSA1_5`/`RSA-OAEP` (SHA-1), PBES2, undocumented `ED25519`; bind keys with
  `use`/`key_ops`/`alg`/`kid`. Reject `zip` unless required; if accepted, inspect protected `zip` and rely on `Decrypt`
  bounds. Bound token/header/payload/recipient/CEK/nesting/JWKS. `jwt.ParseEncrypted`/`ParseSignedAndEncrypted` accept
  only symmetric `alg`; RSA-OAEP-256/ECDH-ES JWE JWTs use jose parsers + `Decrypt()` + JSON claim checks.
- **Globals and JWK/JWKS.** Set `jose.MaxRSAModulusBits` (4096), `MaxSignatures` (32), `MaxRecipients` (32) before
  parsing; never raise without review. Never unmarshal an untrusted JWK directly (it accepts private material); parse
  bounded `JSONWebKeySet`, then require `Valid()`/`IsPublic()`, `use`/`key_ops`/`alg`/`kid`, RSA 2048–4096, EC curve
  allowlist, Ed25519/ML-DSA policy, unique `kid`; details in `jwe-and-jwk.md`.
- **ML-DSA.** `jose.MLDSA44`/`MLDSA65`/`MLDSA87` (RFC 9964, FIPS 204, Go 1.27+) signs via `jose.NewSigner` +
  `jwt.Signed(jose.Signer)`; `jwt` lacks ML-DSA docs/tests, so test behavior; never for JWE.
- **Operations and Go floor.** Never log tokens, assertions, verifier values, keys, or auth headers; audit time, tenant,
  `iss`/`aud`, `jti`/`kid`, result, without secrets; redact `Authorization`; use `<redacted>`. Follow `golang` for Go,
  protocol flows, fetch trust/SSRF, rotation runbooks, and metrics; do not hand-roll JOSE or copy a baseline.

## Top go-jose mistakes to avoid

| Do not write                                                                        | Write                                                                                           |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Root `jose.ParseSigned`/`ParseEncrypted`, header-selected/mixed alg allowlists      | Explicit compact/JSON parser; per issuer/key allowlist; no `none`; never mix MAC and asymmetric |
| Trusting parse output without `Verify`/`Decrypt`; `UnsafeClaimsWithoutVerification` | Verify/decrypt first; `Claims(key, &claims)` + checks                                           |
| `Validate` alone (1m leeway; skips absent claims/zero `Expected`)                   | Explicit `iss`/`aud`/`exp` and `ValidateWithLeeway` 30–60s                                      |
| `jwt.ParseEncrypted` for RSA-OAEP-256/ECDH-ES JWE JWTs                              | jose parser + `Decrypt()` + JSON claims validation                                              |
| Assuming `jwt` ML-DSA; late/raised `Max*`; direct untrusted JWK unmarshal           | `jose` signer + `jwt.Signed`; 4096/32/32 before parsing; bounded `JSONWebKeySet` + policy       |
| Accepting `zip`/PBES2/`RSA1_5`/`RSA-OAEP`; fetching `jku`/`x5u`                     | Explicit allowlists; reject `zip`; never fetch                                                  |

## Workflow

1. Read `go.mod`; confirm Go 1.27.x and go-jose v4.1.9+, then inspect boundaries, keys, and limits.
2. Read one primary reference; add the other only for a named boundary; follow `golang` for Go/protocol policy.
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
- "`jwt.ParseEncrypted` handles RSA-OAEP-256" / "`jwt` probably supports ML-DSA."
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
