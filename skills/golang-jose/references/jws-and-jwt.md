# JWS, JWT, and token signing

## Read this when

Signing/verifying JWS/JWT, choosing signing algorithms, validating claims, handling JOSE headers or detached payloads,
building DPoP/logout/PAR primitives, or fuzzing token parsers.

**Version:** Go 1.27.x; go-jose v4.1.9 (latest tagged v4; verified 2026-12-26). Requires `golang` skill.

## Hard rules

- Explicit parsers + non-empty allowlists: `jose.ParseSignedCompact`/`ParseSignedJSON`; `jwt.ParseSigned` compact-only;
  never deprecated root `jose.ParseSigned`.
- Parsing never verifies: call `Verify`/`DetachedVerify`/`VerifyMulti` or `Claims(key)` before trust; no `Unsafe*` for
  authorization; fail closed (401).
- Allowlist per issuer/key (never header-selected `alg`); never `none` or HMAC+asymmetric mixing; RSA ≥2048 policy.
  OWASP: ES384 preferred; PS256–PS512 fallback; ML-DSA per RFC 9964 (check verifier and token-size limits); HMAC-SHA-2
  with shared secret only; avoid ES256/RS256–RS512/EdDSA/Ed25519 (EdDSA RFC 8037).
- `Validate` uses 1m leeway and skips zero `Expected`/absent claims: require `iss`/`aud`/`exp` (+ profiled `nbf`/`iat`),
  exact `iss`, our audience, `ValidateWithLeeway` 30–60s.
- Reject unexpected detached/`b64=false`, unknown or unprotected `crit`, duplicate protected/unprotected headers
  (go-jose keeps protected first), `jku`/`x5u` (never fetch), unverified `x5c`, and `typ`/`cty` confusion.
- ML-DSA uses `jose.NewSigner` + `jwt.Signed`; set `MaxSignatures` (32) before parsing; never log secrets
  (`<redacted>`); protocol flows stay in `golang`.

## Signing and verifying JWS

Sign via `jose.NewSigner`/`NewMultiSigner` with `SigningKey{Algorithm, Key}` and `SignerOptions`
(`WithType`/`WithHeader`/`WithContentType`/`WithBase64`); parse with `ParseSignedCompact`/`ParseSignedJSON`
(`MaxSignatures`); `Verify`/`VerifyMulti` verify; serialize via `CompactSerialize`/`DetachedCompactSerialize`/
`FullSerialize`.

## JWT claims and nested tokens

`jwt.ParseSigned(token, allowlist)` enforces the allowlist; `Claims(key, &claims)` verifies before decoding; never
choose a key from unverified claims. `Expiry`/`NotBefore`/`IssuedAt` pointers are skipped when absent: require `Issuer`,
`Audience`, `Expiry` (+ profiled `NotBefore`/`IssuedAt`) before `ValidateWithLeeway`; exact `iss`; required audience;
reject untrusted extra audiences. Use 30–60s leeway. Reject cross-JWT confusion (RFC 8725 §2.8, §3.12); nested
signed-then-encrypted tokens validate both layers (`cty=JWT`; `jwt.SignedAndEncrypted` requires JWT content type; see
`jwe.md`).

## Headers, detached payloads, and confusion

`Signature.Protected`/`Unprotected` expose `Algorithm`, `KeyID`, `JSONWebKey`, `Nonce`, and `ExtraHeaders` (`typ`,
`cty`, `crit`, `b64`, `jku`, `x5u`, `zip`); verify `x5c` with `Header.Certificates(x509.VerifyOptions{Roots: roots})`.
`Verify` and `DetachedVerify` reject unsupported `crit` (`ErrUnsupportedCriticalHeader`); unprotected `crit` fails.
`b64` (RFC 7797 §3, §6) must be protected and in `crit`; `WithBase64(false)` sets both, but go-jose does not enforce
`b64` membership in `crit` itself—applications must reject a missing entry. Reject unexpected `b64`/detached;
`ParseDetached` plus `DetachedVerify` handle expected detached input. Inspect both headers and reject duplicate
protected/unprotected names (RFC 7515 §7.2.1); go-jose merges protected first. Never fetch `jku`/`x5u`; embedded `jwk`
needs key/thumbprint binding (DPoP).

## ML-DSA signing

`jose.MLDSA44`/`MLDSA65`/`MLDSA87` (RFC 9964, FIPS 204, Go 1.27+ `crypto/mldsa`) yield 2420/3309/4627-byte signatures:
check verifier support and token size limits. AKP JWKs require `alg` + `pub` (32-byte seed `priv`); Go <1.27 AKP parsing
returns `ErrUnsupportedKeyType`; no ML-DSA for JWE. `jwt` package docs/tests do not cover ML-DSA in v4.1.9: use
`jose.NewSigner` + `jwt.Signed(jose.Signer)` and a `[]jose.SignatureAlgorithm` allowlist.

```go
func signMLDSA(claims jwt.Claims, key *mldsa.PrivateKey) (string, error) {
	signer, err := jose.NewSigner(jose.SigningKey{Algorithm: jose.MLDSA44, Key: key}, nil)
	if err != nil {
		return "", fmt.Errorf("new ML-DSA signer: %w", err)
	}
	return jwt.Signed(signer).Claims(claims).Serialize()
}
```

## OAuth and OIDC JOSE primitives

Protocol flows live in the `golang` skill.

- **DPoP proof (RFC 9449 §4.2):** `typ=dpop+jwt`; asymmetric allowlist (never `none`/symmetric); public `jwk` (no
  private key); `jti`/`htm`/`htu`/`iat` (+ `ath`/`nonce`); short proof window and `jti` replay (§11.1); `cnf.jkt`
  (§6.1). Build with `jose.NewSigner` (`WithType("dpop+jwt")`, `jwk` header) and `jwt.Signed`. Servers SHOULD
  sender-constrain access tokens (RFC 9700 §2.2.1, §4.10 intro); public-client refresh tokens MUST be sender-constrained
  or rotated with replay detection (RFC 9700 §2.2.2, §4.14.2).
- **Logout token (OIDC Back-Channel Logout 1.0 §2.4, §2.6):** signed JWT with `iss`/`aud`/`iat`/`exp`/`jti`/`events`
  plus `sub` or `sid`; no `nonce`; never `none`; validate like an ID token; optionally reject replayed `jti`.
- **PAR request object (RFC 9126 §2.2, §3, §4, §7.3/§7.5; RFC 9101 §4, §6.2–6.3):** verify with the client's registered
  asymmetric keys (allowlist, never `none`); check `iss`/`aud` (AS issuer), `exp`, `client_id`, `response_type`,
  `redirect_uri`, `scope`, `state`, `nonce`, and PKCE S256 (RFC 9700); `request_uri` is single-use and client-bound;
  build with `jwt.Signed(clientSigner).Claims(request)`.

## Tests and fuzzing

Test malformed tokens, wrong/mixed/`none` algorithms, HMAC-asymmetric confusion, tampering, absent claims/skew,
duplicate headers, `crit`, `b64=false`/detached, `jku`/`x5u`/`x5c`, type/nested confusion, DPoP/logout/PAR claims,
oversized/ML-DSA tokens; fuzz `ParseSignedCompact`/`ParseSignedJSON`/`jwt.ParseSigned` with a 64KiB guard.

## Bad to good

```go
// Partial: key, now, wantIssuer, wantAudience are app-supplied.
// Bad: mixed allowlist, unverified claims, no aud/exp check, default 1m leeway.
func verifyJWT(token string, key *ecdsa.PublicKey, now time.Time, wantIssuer, wantAudience string) (jwt.Claims, error) {
	parsed, err := jwt.ParseSigned(token, []jose.SignatureAlgorithm{jose.ES256, jose.RS256})
	if err != nil {
		return jwt.Claims{}, err
	}
	var claims jwt.Claims
	if err := parsed.UnsafeClaimsWithoutVerification(&claims); err != nil {
		return jwt.Claims{}, err
	}
	if err := claims.Validate(jwt.Expected{Issuer: wantIssuer}); err != nil {
		return jwt.Claims{}, err
	}
	return claims, nil
}
```

```go
// Partial: key, now, wantIssuer, wantAudience are app-supplied.
// Good: ES384 allowlist, verified Claims, presence/issuer/audience, 45s leeway.
func verifyJWT(token string, key *ecdsa.PublicKey, now time.Time, wantIssuer, wantAudience string) (jwt.Claims, error) {
	parsed, err := jwt.ParseSigned(token, []jose.SignatureAlgorithm{jose.ES384})
	if err != nil {
		return jwt.Claims{}, err
	}
	var claims jwt.Claims
	if err := parsed.Claims(key, &claims); err != nil {
		return jwt.Claims{}, err
	}
	if claims.Issuer == "" || claims.Issuer != wantIssuer || len(claims.Audience) != 1 ||
		claims.Audience[0] != wantAudience || claims.Expiry == nil || claims.NotBefore == nil || claims.IssuedAt == nil {
		return jwt.Claims{}, errors.New("invalid issuer, audience, or time claims")
	}
	if err := claims.ValidateWithLeeway(jwt.Expected{Issuer: wantIssuer, AnyAudience: jwt.Audience{wantAudience}, Time: now}, 45*time.Second); err != nil {
		return jwt.Claims{}, err
	}
	return claims, nil
}
```

## Checklist

- [ ] Explicit parser; non-empty allowlist; no deprecated root parser.
- [ ] Verified signature before payload/claim trust; no `Unsafe*` for auth.
- [ ] OWASP signing choice; no `none`; no HMAC/asymmetric mix.
- [ ] Explicit claim presence, exact issuer, required audience, 30–60s leeway; `typ`/`cty` checked.
- [ ] Headers fail closed; DPoP/logout/PAR validated; bounded/fuzzed.

## Related references

- Read `jwe.md` for JWE/nested-token encryption.
- Read `jwk-and-jwks.md` for JWK/JWKS policy and rotation.

## Sources

- [go-jose v4.1.9 source](https://github.com/go-jose/go-jose/tree/v4.1.9)
- [go-jose jwt package documentation](https://pkg.go.dev/github.com/go-jose/go-jose/v4/jwt@v4.1.9)
- [go-jose releases](https://github.com/go-jose/go-jose/releases)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [RFC 7515](https://www.rfc-editor.org/rfc/rfc7515.html), [RFC 7519](https://www.rfc-editor.org/rfc/rfc7519.html),
  [RFC 7797](https://www.rfc-editor.org/rfc/rfc7797.html), [RFC 8037](https://www.rfc-editor.org/rfc/rfc8037.html),
  [RFC 8725](https://www.rfc-editor.org/rfc/rfc8725.html), [RFC 9964](https://www.rfc-editor.org/rfc/rfc9964.html)
- [RFC 9126](https://www.rfc-editor.org/rfc/rfc9126.html), [RFC 9449](https://www.rfc-editor.org/rfc/rfc9449.html),
  [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html)
- [OIDC Back-Channel Logout 1.0](https://openid.net/specs/openid-connect-backchannel-1_0.html)
- [OWASP JSON Web Token Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html)
