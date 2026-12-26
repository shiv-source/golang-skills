# JWE, JWK, and JWKS

## Read this when

Encrypting/decrypting JWE, choosing `alg`/`enc` allowlists, handling `zip`/recipients/CEK, parsing JWK/JWKS, applying
key policy, or wiring rotation/revocation hooks.

**Version:** Go 1.27.x; go-jose v4.1.9 (2026-12-26). Requires `golang` skill.

## Hard rules

- Explicit parsers + separate non-empty allowlists: `jose.ParseEncryptedCompact`/`ParseEncryptedJSON`; never deprecated
  root `jose.ParseEncrypted`; parsing never decrypts—call `Decrypt`/`DecryptMulti` before trust; fail closed (401).
- `alg`/`enc` are separate (RFC 7516/7518), never JWS preferences; allowlist AEAD `enc` and explicit `alg`; deny
  `RSA1_5`/`RSA-OAEP` SHA-1, PBES2, undocumented `ED25519`; bind one key to one `alg` (`use`/`key_ops`/`alg`/`kid`).
- Reject `zip` unless required (RFC 7516 §4.1.3, RFC 8725 §3.6, OWASP); if accepted, inspect protected `zip` and rely on
  `Decrypt` bounds (250kB/10x; `DecryptMulti` 3x). Bound token/header/recipient/CEK/JWKS sizes; CEK length must match
  `enc` (v4.1.6); validate both layers of nested signed-then-encrypted tokens.
- `jwt.ParseEncrypted`/`ParseSignedAndEncrypted` accept symmetric `alg` only (`A*KW`, `dir`, `A*GCMKW`); RSA-OAEP-256/
  ECDH-ES JWE JWTs use jose parsers + `Decrypt()` + JSON claim validation.
- Set `jose.MaxRSAModulusBits` (4096), `MaxSignatures` (32), `MaxRecipients` (32) before parsing; never raise without
  review; deny PBES2 (`DecryptMulti` CPU DoS; p2c default 600000, header p2c capped at 1,000,000). Never unmarshal
  untrusted JWKs directly; parse bounded `JSONWebKeySet` and apply key policy.
- Fetch trust/SSRF, issuer pinning, rotation/tenant runbooks, audit/metrics belong to `golang`; never log keys, CEKs,
  plaintext, or tokens (`<redacted>`).

## JWE encrypt and decrypt

Encrypt with `jose.NewEncrypter(enc, jose.Recipient{Algorithm, Key, KeyID}, opts)` or `NewMultiEncrypter`; `Encrypt`/
`EncryptWithAuthData` return a `JSONWebEncryption`; `CompactSerialize` emits one recipient, `FullSerialize` JSON
(`MaxRecipients`). Parse with `ParseEncryptedCompact`/`ParseEncryptedJSON`, then `Decrypt`/`DecryptMulti`.

```go
func encryptJWE(plaintext []byte, pub *rsa.PublicKey, keyID string) (string, error) {
	enc, err := jose.NewEncrypter(jose.A256GCM, jose.Recipient{Algorithm: jose.RSA_OAEP_256, Key: pub, KeyID: keyID}, nil)
	if err != nil {
		return "", err
	}
	obj, err := enc.Encrypt(plaintext)
	if err != nil {
		return "", err
	}
	return obj.CompactSerialize()
}
```

## JWE `alg`/`enc`, `zip`, and JWT split

- go-jose supports `enc` `A128CBC-HS256`/`A192CBC-HS384`/`A256CBC-HS512`/`A128GCM`/`A192GCM`/`A256GCM`, and `alg`
  `RSA1_5`, `RSA-OAEP`, `RSA-OAEP-256`, `A128KW`/`A192KW`/`A256KW`, `dir`,
  `ECDH-ES`/`ECDH-ES+A128KW`/`ECDH-ES+A192KW`/`ECDH-ES+A256KW`, `A128GCMKW`/`A192GCMKW`/`A256GCMKW`,
  `PBES2-HS256+A128KW`/`PBES2-HS384+A192KW`/`PBES2-HS512+A256KW`, undocumented `ED25519`. Recommended: `enc`
  `A256GCM`/`A128GCM` (AEAD, key length per RFC 7516 §4.1.2, RFC 7518 §5.1); `alg` `RSA-OAEP-256` (RSA 2048–4096),
  `A256KW`/`A128KW`, `ECDH-ES`/`ECDH-ES+A128KW`/`ECDH-ES+A256KW` on P-256/P-384/P-521/X25519 (RFC 8037), or `dir` with
  key length = `enc` (RFC 7518 §4.5). Deny `RSA1_5`/`RSA-OAEP` (SHA-1), PBES2, `ED25519`; no OWASP signing preferences
  here.
- `jwt.ParseEncrypted`/`ParseSignedAndEncrypted` are compact-only, non-deprecated, and accept symmetric `alg` (`A*KW`,
  `dir`, `A*GCMKW`); asymmetric `ED25519`/`RSA*`/`ECDH-ES*` and PBES2 are rejected. For RSA-OAEP-256/ECDH-ES JWE JWTs
  use jose parsers + `Decrypt`, decode JSON claims, then validate as in `jws-and-jwt.md`; `jwt.SignedAndEncrypted` needs
  `EncrypterOptions.WithContentType("JWT")` and both layers validated.

## JWK and JWKS parsing

- Parse bounded JWKS into `jose.JSONWebKeySet`; cap bytes/entries, reject duplicate `kid`, and never unmarshal a single
  untrusted JWK (`UnmarshalJSON` accepts private material). Passing a `JSONWebKeySet` to `Verify`/`Claims`/`Decrypt`
  requires a non-empty `kid` and picks the first match (`ErrJWKSKidNotFound`); enforce uniqueness first.
- Key policy: fetched keys require `Valid()`/`IsPublic()`, unique `kid`, `use` empty or matching (`sig`/`enc`), `alg`
  empty or bound; `key_ops` (RFC 7517 §4.3) unavailable in v4.1.9—pre-scan raw JSON or reject sets using it; RSA
  2048..`MaxRSAModulusBits`; EC P-256/P-384/P-521 matching `alg`; Ed25519; ML-DSA AKP (`alg`+`pub`, never JWE); HMAC >=
  hash size; AES key length = `enc`; verify `x5c`, never fetch `x5u` (RFC 7517 §4.6–4.7, §9.1).
- Rotation/revocation hooks: atomic validated snapshot; TTL or unknown-`kid` refresh with single-flight/cooldown;
  overlap old/new keys during rollover; revoke by removal and cache clear; unknown-`kid`/refresh metrics; fetch
  trust/SSRF, issuer pinning, tenant isolation follow `golang`.

## Tests and fuzzing

Test wrong/mixed `alg`/`enc`, legacy algs/PBES2/`ED25519`, CEK mismatch, recipient/nesting/size limits, `zip`/oversize
input, tampered ciphertext, malformed/invalid-curve JWK, RSA bounds, private/symmetric keys, duplicate/unknown `kid`,
`use`/`alg`/`key_ops` mismatch, and rotation overlap; fuzz JWE parsers and JWKS validation with size guards.

## Bad to good

```go
// Bad: legacy RSA1_5 + CBC-HS allowed, no zip/size/key policy.
func decryptJWE(token string, key *rsa.PrivateKey) ([]byte, error) {
	obj, err := jose.ParseEncryptedCompact(token, []jose.KeyAlgorithm{jose.RSA1_5, jose.RSA_OAEP_256}, []jose.ContentEncryption{jose.A256CBC_HS512, jose.A256GCM})
	if err != nil {
		return nil, err
	}
	return obj.Decrypt(key)
}
```

```go
// Good: RSA-OAEP-256 + A256GCM only, key size policy, zip rejected, plaintext capped at 1MiB.
func decryptJWE(token string, key *rsa.PrivateKey) ([]byte, error) {
	if key.N.BitLen() < 2048 || key.N.BitLen() > jose.MaxRSAModulusBits {
		return nil, errors.New("RSA key policy")
	}
	obj, err := jose.ParseEncryptedCompact(token, []jose.KeyAlgorithm{jose.RSA_OAEP_256}, []jose.ContentEncryption{jose.A256GCM})
	if err != nil {
		return nil, err
	}
	if _, ok := obj.Header.ExtraHeaders["zip"]; ok {
		return nil, errors.New("zip rejected")
	}
	plaintext, err := obj.Decrypt(key)
	if err != nil {
		return nil, err
	}
	if len(plaintext) > 1<<20 {
		return nil, errors.New("too large")
	}
	return plaintext, nil
}
```

```go
// Bad: first key only, ignores kid/use/alg/curve, allows private keys, no bounds.
func selectVerificationKey(raw []byte, kid string) (*ecdsa.PublicKey, error) {
	var set jose.JSONWebKeySet
	if err := json.Unmarshal(raw, &set); err != nil {
		return nil, err
	}
	if len(set.Keys) == 0 {
		return nil, errors.New("no keys")
	}
	key, ok := set.Keys[0].Key.(*ecdsa.PublicKey)
	if !ok {
		return nil, errors.New("not EC")
	}
	return key, nil
}
```

```go
// Good: bounded JWKS, unique kid match, Valid/IsPublic/use/alg checks, P-384 only.
func selectVerificationKey(raw []byte, kid string) (*ecdsa.PublicKey, error) {
	if len(raw) > 1<<20 {
		return nil, errors.New("too large")
	}
	var set jose.JSONWebKeySet
	if err := json.Unmarshal(raw, &set); err != nil {
		return nil, err
	}
	if len(set.Keys) == 0 || len(set.Keys) > 64 {
		return nil, errors.New("bad key count")
	}
	keys := set.Key(kid)
	if len(keys) != 1 {
		return nil, errors.New("need one key for kid")
	}
	key := &keys[0]
	if !key.Valid() || !key.IsPublic() || (key.Use != "" && key.Use != "sig") ||
		(key.Algorithm != "" && key.Algorithm != string(jose.ES384)) {
		return nil, errors.New("key policy")
	}
	pub, ok := key.Key.(*ecdsa.PublicKey)
	if !ok || pub.Curve != elliptic.P384() {
		return nil, errors.New("unsupported key")
	}
	return pub, nil
}
```

## Checklist

- [ ] Explicit parser, separate `alg`/`enc` allowlists, no deprecated root parser; `Decrypt` before trust with
      CEK/recipient/nesting/size bounds, `zip` rejected, no legacy/PBES2/`ED25519`.
- [ ] JWK policy: unique `kid`, `Valid`/`IsPublic`, `use`/`alg`/`key_ops`, RSA/EC/Ed25519/ML-DSA/HMAC/AES bounds.
- [ ] Globals before parsing; bounded snapshot, rollover, cooldown/revocation; symmetric-only `jwt.ParseEncrypted`;
      tests/fuzz.

## Related references

- Read `jws-and-jwt.md` for JWS/JWT signing, claims validation, OWASP signing choices, and nested signed-token checks.

## Sources

- [go-jose v4.1.9 source](https://github.com/go-jose/go-jose/tree/v4.1.9)
- [go-jose package documentation](https://pkg.go.dev/github.com/go-jose/go-jose/v4@v4.1.9)
- [go-jose jwt package documentation](https://pkg.go.dev/github.com/go-jose/go-jose/v4/jwt@v4.1.9)
- [go-jose releases](https://github.com/go-jose/go-jose/releases)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [RFC 7516](https://www.rfc-editor.org/rfc/rfc7516.html), [RFC 7517](https://www.rfc-editor.org/rfc/rfc7517.html),
  [RFC 7518](https://www.rfc-editor.org/rfc/rfc7518.html), [RFC 8037](https://www.rfc-editor.org/rfc/rfc8037.html),
  [RFC 8725](https://www.rfc-editor.org/rfc/rfc8725.html), [RFC 9964](https://www.rfc-editor.org/rfc/rfc9964.html)
- [OWASP JSON Web Token Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html)
