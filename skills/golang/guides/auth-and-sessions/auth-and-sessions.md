# Authentication and Sessions

## Read this when

Reviewing login, registration, password storage, OAuth2/OIDC, JWT/JOSE, sessions, CSRF/CORS, authorization, or
key/secret rotation. Crypto/TLS primitives: `../security/crypto-tls-fips.md`.

**Version:** Go 1.27.x. `http.CrossOriginProtection` is Go 1.25+; `crypto/rand`, `crypto/subtle`, and `crypto/hkdf` are
standard-library building blocks. Verify versions on pkg.go.dev.

## Hard rules

- Use a maintained library for password hashing, JWT/JWS/JWE, OAuth2/OIDC, and session storage; never hand-roll crypto,
  token parsing, or KDFs.
- Hash passwords with tuned `argon2id`/`bcrypt` and a unique salt; never store/log plaintext passwords, raw tokens, or
  raw session IDs. Store sessions keyed by a hash of the opaque ID; the cookie carries only that ID.
- Validate JWT algorithms, signature, `iss`, `aud`, `exp`, `nbf`, and clock skew; fetch issuer JWKS with rotation
  handling.
- Use opaque random session IDs (>=128 bits), cookie flags `Secure`, `HttpOnly`, `SameSite`, and `__Host-` where
  possible; rotate on login/privilege change and enforce idle/absolute timeouts and server-side revocation.
- Use CSRF tokens for cookie-auth mutations; `CrossOriginProtection` is additional Origin/Fetch-metadata defense, not a
  CSRF replacement.
- Authorize every object server-side, deny by default, check ownership/tenant, and never trust roles or user IDs from
  the client.
- Load secrets from env/secret manager; never log tokens, cookies, auth headers, or PII. Keep client errors generic and
  never reveal account existence.

## Route this topic

| Task or need                                                                   | Read                                                           |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Login/registration, password hashing, reset/verification, rate limits          | [login-and-passwords.md](login-and-passwords.md)               |
| Sessions/cookies, CSRF/CORS, rotation, timeouts, revocation, Bad/Good          | [sessions-and-csrf.md](sessions-and-csrf.md)                   |
| JWT/JWS/JWE, claims/skew, signing, JWKS fetch/rotation, key policy             | [jwt-jose.md](jwt-jose.md)                                     |
| OAuth2 code/PKCE/state, DPoP/mTLS, refresh rotation, revocation, storage/audit | [oauth2.md](oauth2.md)                                         |
| OIDC login (start here), discovery, ID token/nonce, back-channel logout        | [oidc.md](oidc.md)                                             |
| Authorization, tenants/policy, API keys, key rotation, auth test matrix        | [authorization-and-rotation.md](authorization-and-rotation.md) |

Load the hub plus one leaf; add a second only for a cross-layer review.

## Related references

- Read `../security/security.md` for trust boundaries, crypto/TLS, and supply-chain rules.
- Read `../http-services/http-services.md` for middleware, headers, and server-side protections.

## Sources

- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [RFC 7519: JSON Web Token](https://www.rfc-editor.org/rfc/rfc7519)
- [RFC 6749: OAuth 2.0](https://www.rfc-editor.org/rfc/rfc6749)
- [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html)
- [`crypto/rand`](https://pkg.go.dev/crypto/rand), [`crypto/subtle`](https://pkg.go.dev/crypto/subtle)
- [`golang.org/x/crypto/bcrypt`](https://pkg.go.dev/golang.org/x/crypto/bcrypt)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
