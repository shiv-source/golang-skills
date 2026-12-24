# Authentication and Sessions

## Read this when

Adding or reviewing login, registration, password storage, OAuth2/OIDC, JWT
validation, session cookies, CSRF/CORS behavior, authorization, or key/secret
rotation.

**Version:** Go 1.27.x. `http.CrossOriginProtection` is Go 1.25+; `crypto/rand`,
`crypto/subtle`, and `crypto/hkdf` are standard-library building blocks.
Verify versions on pkg.go.dev before adding.

## Hard rules

- Use a maintained library for password hashing, JWT/JWS/JWE, OAuth2/OIDC, and
  session storage; never hand-roll crypto, token parsing, or password KDFs.
- Hash passwords with `argon2id` or `bcrypt`; tune cost and store parameters/salt
  with the hash. Never store or log plaintext passwords, raw tokens, or raw
  session IDs; store session IDs hashed server-side, never as cookie values.
- Validate a JWT's algorithm allowlist (never trust `alg` from the token),
  signature, `iss`, `aud`, `exp`, `nbf`, and clock skew. Fetch keys from the
  issuer's JWKS and cache them with rotation handling.
- Use opaque random session IDs (>=128 bits), not user data in cookies; set
  `Secure`, `HttpOnly`, `SameSite=Lax`/`Strict`, and `__Host-` where possible.
- Rotate the session ID on login/privilege change; enforce idle/absolute
  timeouts; revoke server-side state on logout.
- Use CSRF tokens for cookie-authenticated state-changing requests; reject
  missing or mismatched tokens before the handler runs. `CrossOriginProtection`
  is additional Origin/Fetch-metadata defense, not a CSRF-token replacement.
- CORS with credentials returns an exact allowlisted origin, never `*`; CORS is
  not authentication or CSRF protection.
- Authorize on the server for every object: deny by default, check ownership and
  tenant, and never trust a role or user ID supplied by the client.
- Load secrets from env/secret manager; rotate at source; never log tokens,
  cookies, auth headers, or PII. Keep client errors generic.
- Errors must not reveal account existence or secret fragments.

## Login and registration

- Normalize identifiers deliberately (email case/whitespace, Unicode) and
  document it. Rate-limit login/reset by account/IP; bound bodies.
- Store password hashes with KDF parameters and a unique salt. `bcrypt` has a
  72-byte input limit (`ErrPasswordTooLong`); reject longer passwords or
  pre-hash with a deliberate scheme.
- Compare password hashes in constant time. `bcrypt.CompareHashAndPassword`
  and high-level argon2id libraries compare internally; with `argon2.IDKey`
  directly, derive using the stored salt/parameters and compare via
  `crypto/subtle.ConstantTimeCompare`.
- Return the same response/timing for unknown user vs wrong password; never log
  the password. Verification/reset tokens are single-use, short-lived, random,
  stored hashed.

## Sessions and cookies

```go
type Session struct {
	ID        string // raw cookie value; never persist/log
	UserID    string
	ExpiresAt time.Time
	CSRFToken string
}

func newSession(userID string, now time.Time) Session {
	return Session{
		ID:        rand.Text(),
		UserID:    userID,
		ExpiresAt: now.Add(24 * time.Hour),
		CSRFToken: rand.Text(),
	}
}
```

- Store only the opaque ID in the cookie and user data server-side; session
  records are keyed by a hash of the ID (for example SHA-256), never the raw
  value. For stateless tokens, use a vetted OIDC/JWT library with short expiry
  and refresh rotation.
- Set cookie flags `Secure`, `HttpOnly`, `SameSite=Lax`/`Strict`, `Path: "/"`,
  and `__Host-` when no domain is set. Enforce idle and absolute timeouts
  server-side; client expiry alone is not security.
- Regenerate the session ID on login, privilege change, and logout; invalidate
  the old ID atomically. Use a race-safe store and short grace window if rotating
  per request. Never store JWTs, API keys, or PII in cookies or `localStorage`.

## JWT, OIDC, and OAuth2

- OIDC: validate the ID token with the provider's JWKS, issuer, audience, nonce,
  and allowed algorithms; use the library verifier, never decode-before-verify.
- Cache JWKS with a bounded refresh interval; refresh on unknown `kid` out-of-band
  or rate-limited so an attacker cannot force mass fetches.
- OAuth2: authorization code with PKCE for user agents; validate `state`/nonce;
  no client secrets in public clients. Store tokens encrypted at rest, minimize
  scopes, and validate audience/scope per endpoint.
- Accept only configured signing algorithms; reject `none`, symmetric algorithms
  unless explicit, and missing required claims. Allow 30–60s clock skew; reject
  expired or not-yet-valid tokens.

## Authorization

- Enforce authorization in the domain/use-case layer, not only handlers or
  middleware. Every object lookup checks tenant and ownership; never trust
  path/body IDs without a scope check.
- Map roles/permissions/policy checks centrally, not scattered
  `if role == "admin"` checks. Default deny when policy, tenant, or role is
  missing.
- Do not leak existence: return `404`/generic `403` per the API contract; log
  the denied principal without secrets.
- API keys/machine tokens carry scopes, expiry, and rotation; store hashes, not
  plaintext, and support revocation.
- Include tenant ID in every query key for multi-tenant systems and test
  cross-tenant access.

## Rotation and verification

```bash
go vet ./...
go test -race ./...
go test -fuzz=FuzzTokenParser -fuzztime=30s ./pkg
govulncheck ./...
```

- Rotate signing keys with overlapping JWKS validity; retire old keys after token
  lifetime. Rotate session/encryption keys with a key ID in the blob and a
  session migration plan.
- Test expired tokens, wrong audience/issuer/algorithm, missing claims, tampered
  signatures, revoked sessions, CSRF failure, cross-tenant access, cookie flags.
- Keep dependencies patched; run `govulncheck` and review auth advisories.

## Bad to good

```go
// Bad: trusting alg/claims, session data in cookie, missing flags, no rotation.
func login(w http.ResponseWriter, r *http.Request) {
	claims := decodeUnverified(r.FormValue("token"))
	if claims["exp"] != nil {
		http.SetCookie(w, &http.Cookie{
			Name: "session", Value: claims["sub"].(string),
		})
	}
}
```

```go
// Good: verified token claims, bounded POST body, opaque session ID, server state.
func login(w http.ResponseWriter, r *http.Request, sessions *sessions.Store) {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<14)
	if err := r.ParseForm(); err != nil {
		http.Error(w, "invalid credentials", http.StatusBadRequest)
		return
	}
	token := r.PostForm.Get("token")
	if token == "" {
		http.Error(w, "invalid credentials", http.StatusUnauthorized)
		return
	}
	// verify token with allowlisted alg, issuer, audience, exp, and JWKS
	claims, err := verifier.Verify(r.Context(), token)
	if err != nil {
		http.Error(w, "invalid credentials", http.StatusUnauthorized)
		return
	}
	session, err := sessions.Create(r.Context(), claims.Subject)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	http.SetCookie(w, &http.Cookie{
		Name:     "__Host-session",
		Value:    session.ID,
		Path:     "/",
		Secure:   true,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int(sessionTTL.Seconds()),
	})
}
```

## Checklist

- [ ] Password hashing uses `argon2id`/`bcrypt` with tuned parameters; no plaintext.
- [ ] JWT/OIDC verification checks algorithm, signature, issuer, audience, expiry,
      nonce as applicable; JWKS rotation is safe.
- [ ] Session IDs are opaque, stored hashed server-side, rotated on
      login/privilege change; cookies are `Secure`, `HttpOnly`, and `SameSite`;
      idle/absolute timeouts enforced.
- [ ] CSRF protected for cookie-auth mutations; CORS allowlists exact origins.
- [ ] Authorization is server-side per object/tenant and denies by default.
- [ ] Generic auth errors, no secrets/PII in logs; rate limits and bounded bodies.
- [ ] Key rotation, revocation, logout, and security tests covered.

## Related references

- Read `security.md` for trust boundaries, crypto/TLS, and supply-chain rules.
- Read `http-services.md` for middleware, headers, and server-side protections.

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
