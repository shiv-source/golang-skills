# JWK and JWKS

## Read this when

Parsing JWK/JWKS, enforcing key policy, setting `Max*` bounds, or wiring rotation and revocation hooks.

**Version:** Go 1.27.x; go-jose v4.1.9 (latest tagged v4; verified 2026-12-26). Requires `golang` skill.

## Hard rules

- Never unmarshal a single untrusted JWK (`UnmarshalJSON` warns unsafe and accepts private material); parse a bounded
  `jose.JSONWebKeySet` and enforce key policy.
- Set `MaxRSAModulusBits` (4096; JWK parsing and x5c verification via `Header.Certificates`), `MaxSignatures` (32), and
  `MaxRecipients` (32) before parsing; never raise without review.
- Reject duplicate or missing `kid`, private/symmetric material where a public key is required, mismatched `use`/`alg`,
  and unverified `x5c`; never fetch `jku`/`x5u`.
- Fetch trust/SSRF, rotation, and audit/metrics policy belong to `golang`; never log secret material (`<redacted>`).

## JWK and JWKS parsing

- Parse bounded JWKS (`jose.JSONWebKeySet`): cap bytes/entries, reject duplicate `kid`; never unmarshal a single
  untrusted JWK (`UnmarshalJSON` warns unsafe and accepts private material). Passing a set to
  `Verify`/`Claims`/`Decrypt` requires non-empty `kid` and picks first match (`ErrJWKSKidNotFound`); enforce uniqueness
  first.
- Key policy: fetched keys require `Valid()`/`IsPublic()`, unique `kid`, `use` empty or matching (`sig`/`enc`), `alg`
  empty or bound; `JSONWebKey` has no `key_ops` field and the library ignores it (RFC 7517 §4.3), so pre-scan raw JSON
  or reject sets using it; RSA ≥2048 (app policy) and ≤`MaxRSAModulusBits` in JWK parsing and x5c verification via
  `Header.Certificates` (not raw keys); EC P-256/P-384/P-521 matching `alg`; Ed25519; ML-DSA AKP (`alg`+`pub`, never
  JWE); HMAC ≥ hash size; AES key length = `enc`; verify `x5c`, never fetch `x5u` (RFC 7517 §4.6–4.7, §9.1).
- Rotation/revocation: atomic validated snapshot; TTL or unknown-`kid` refresh with single-flight/cooldown; overlap
  old/new keys in rollover; revoke by removal + cache clear; metrics for unknown `kid`/refresh; fetch trust/SSRF, issuer
  pinning, tenant isolation follow `golang`.

## Tests and fuzzing

Test malformed/invalid-curve JWK, RSA bounds, private/symmetric keys, duplicate/unknown `kid`, `use`/`alg`/`key_ops`
mismatch, `x5c` verification, and rotation overlap; fuzz JWKS validation with size guards.

## Bad to good

```go
// Partial: imports jose, encoding/json, errors, crypto/ecdsa, crypto/elliptic; raw and kid are app-supplied.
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
// Partial: imports jose, encoding/json, errors, crypto/ecdsa, crypto/elliptic; raw and kid are app-supplied.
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

- [ ] JWK policy: unique `kid`, `Valid`/`IsPublic`, `use`/`alg`/`key_ops`, RSA/EC/Ed25519/ML-DSA/HMAC/AES bounds.
- [ ] Globals before parsing; bounded snapshot, rollover, cooldown/revocation; tests/fuzz.

## Related references

- Read `jws-and-jwt.md` for JWS/JWT signing, claims validation, and nested signed-token checks.
- Read `jwe.md` for JWE encryption/decryption and recipient bounds.

## Sources

- [go-jose v4.1.9 source](https://github.com/go-jose/go-jose/tree/v4.1.9)
- [go-jose package documentation](https://pkg.go.dev/github.com/go-jose/go-jose/v4@v4.1.9)
- [go-jose jwt package documentation](https://pkg.go.dev/github.com/go-jose/go-jose/v4/jwt@v4.1.9)
- [go-jose releases](https://github.com/go-jose/go-jose/releases)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [RFC 7517](https://www.rfc-editor.org/rfc/rfc7517.html), [RFC 7518](https://www.rfc-editor.org/rfc/rfc7518.html),
  [RFC 8037](https://www.rfc-editor.org/rfc/rfc8037.html), [RFC 8725](https://www.rfc-editor.org/rfc/rfc8725.html),
  [RFC 9964](https://www.rfc-editor.org/rfc/rfc9964.html)
- [OWASP JSON Web Token Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html)
