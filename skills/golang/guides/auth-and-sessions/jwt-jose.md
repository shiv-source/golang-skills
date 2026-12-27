# JWT, JOSE, and JWK

## Read this when

JWT/JOSE validation/signing, JWK hardening, JWKS fetch/rotation, or tenant key pinning.

**Version:** Go 1.27.x, current patch go1.27.5 (2026-12-08)+. Maintained JWT/JOSE libraries (verify releases). Go 1.27
adds `crypto/mldsa` (FIPS 204) and TLS `MLDSA44`/`MLDSA65`/`MLDSA87`; JOSE ML-DSA is RFC 9964
(`../security/crypto-tls-fips.md`).

## Hard rules

- Verify before trust: expected serialization, non-empty algorithm allowlist per issuer/key; reject `none`/confusion and
  validate explicit `iss`/`aud`/`exp`/`nbf`/`iat` (exact issuer/audience, 30–60s leeway); use the `golang-jose` skill
  for go-jose APIs.
- Fetch JWKS only from trusted HTTPS issuers; never per-request discovery or `jku`/`x5u`; enforce key policy/binding,
  JWS/JWE separation, bounds, fail closed.

## JWT and JWS validation

- Explicit serialization (compact/JSON; engineering), non-empty algorithm allowlist per issuer/key; reject `none`,
  confusion, and symmetric/legacy algorithms (RFC 8725, OWASP JWT).
- Require explicit `iss` (exact), `aud` (includes our client/audience), `exp`, `nbf`, `iat` (libraries may skip
  zero/absent claims) with 30–60s leeway (engineering; RFC 7519 "small leeway"); `exp` is not revocation. Check
  `typ`/`cty` and nested layers.
- JWS signing (nested JWS/DPoP; not JWE): prefer ES384 for classical interop or ML-DSA-44/65/87 (RFC 9964; check
  verifier support/size); PS256–PS512 fallback; deprioritize ES256 for new signing (P-384/P-521 are preferred and P-256
  CA distrust is planned), while legacy verification may still require P-256; RS256–RS512, EdDSA/Ed25519 (RFC 8037, PQC
  migration) not recommended; HMAC-SHA-2 shared-secret only, never with asymmetric keys; never `none`; RSA keys at least
  2048 bits (RFC 7518).
- Reject duplicate protected/unprotected headers (RFC 7515 §7.2.1), unknown `crit` (§4.1.11), unexpected detached
  payloads, and `b64=false` unless protected and in `crit` (RFC 7797 §3); never fetch `jku` (§4.1.2) or `x5u` (§4.1.5);
  `x5c` only from trusted chains (§4.1.6); header/detached: engineering.

## JWE

- JWE: separate explicit `alg`/`enc` allowlists; authenticated only (AEAD `A256GCM`/`A128GCM` preferred; CBC-HS if
  required); allow RSA-OAEP-256 (RSA keys ≥2048), A128KW/A256KW, ECDH-ES on allowlisted curves (verify library support;
  go-jose v4 supports P-256/P-384/P-521 only), `dir` matching `enc`; exclude RSA1_5, RSA-OAEP-SHA1, PBES2; reject `zip`
  (bound if accepted), bound nesting/recipients/CEK length/payload; validate both sign-then-encrypt layers (`cty=JWT`);
  fail closed on legacy algs (engineering; RFC 7516/7518, 8725 §3.2/§3.6, OWASP JWT).

## JWK policy and JWKS fetch trust

- JWK policy: RSA >=2048 bounded max; EC P-256/P-384/P-521; Ed25519; ML-DSA-44/65/87; HMAC >= hash; AES matches `enc`;
  bind `use`/`key_ops`/`alg`/`kid`; reject malformed/invalid-curve keys (RFC 7517 §4.2–4.5, 7518, 9964).
- Use a startup-configured HTTPS issuer allowlist; no cross-host redirects; block private/loopback/link-local/metadata
  except allowlisted; DNS-rebinding-safe dial; cap size/timeouts (`../http-operations/http-operations.md`).
- Cache: clamp `Cache-Control`/TTL, cap entries, rotate with overlap, single-flight refresh, unknown-`kid` cooldown,
  verify first (engineering).
- Multi-tenant: pin issuer/JWKS per tenant, exact `iss`, tenant-scoped caches; never accept an issuer with a valid key;
  test cross-tenant mix-up.

## Bounds and tests

- Bound token/header/payload/JWKS; deny on any error. Tests/fuzz: malformed; wrong alg/`none`/confusion; tampered
  signature/ciphertext; missing claims; exp/nbf/iat/skew; duplicate headers; `crit`; `jku`/`x5u`/`x5c`; detached; JWE
  `zip`/recipients/CEK; rotated/unknown `kid`; oversized inputs; nested/token-type confusion; cross-tenant mix-up; JWKS
  timeout/oversize/SSRF; JWS alg preference/allowlist. Fuzz parsers; `go vet`, `go test -race`, `govulncheck`; patch;
  review advisories.

## Checklist

- [ ] Explicit serialization, alg allowlists, verify-before-trust, claims/skew, OWASP signing, fail closed.
- [ ] JWE separate `alg`/`enc`, AEAD, no `zip`/legacy; reject duplicate headers, `crit`, `jku`/`x5u`, detached, `x5c`.
- [ ] JWK policy/binding, fetch trust/SSRF, cache/rotation, tenant pinning, parser fuzz.

## Related references

- Read `../security/crypto-tls-fips.md` for PQC/FIPS/ML-DSA.
- Read `authorization-and-rotation.md` for key rotation and tenant isolation.

## Sources

- [RFC 7515](https://www.rfc-editor.org/rfc/rfc7515)
- [RFC 7516](https://www.rfc-editor.org/rfc/rfc7516)
- [RFC 7517](https://www.rfc-editor.org/rfc/rfc7517)
- [RFC 7518](https://www.rfc-editor.org/rfc/rfc7518)
- [RFC 7519](https://www.rfc-editor.org/rfc/rfc7519)
- [RFC 7797](https://www.rfc-editor.org/rfc/rfc7797)
- [RFC 8037](https://www.rfc-editor.org/rfc/rfc8037)
- [RFC 8725](https://www.rfc-editor.org/rfc/rfc8725)
- [RFC 9964](https://www.rfc-editor.org/rfc/rfc9964)
- [OWASP JWT](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html)
- [Go 1.27](https://go.dev/doc/go1.27)
