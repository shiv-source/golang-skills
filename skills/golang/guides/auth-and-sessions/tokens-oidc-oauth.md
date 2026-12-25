# Tokens, OIDC, and OAuth2

## Read this when

Validating JWTs/JWS/JWE, caching JWKS, verifying OIDC ID tokens, implementing
OAuth2 authorization code with PKCE, handling token expiry/clock skew, or
storing access/refresh tokens.

**Version:** Go 1.27.x. Use maintained JWT/JOSE/OIDC/OAuth2 libraries; verify
their current release and supported Go version on pkg.go.dev.

## Hard rules

- Never decode a token before verifying it. Use the library's verifier and
  configure an explicit algorithm allowlist; never trust `alg` from the token.
- Validate signature, `iss`, `aud`, `exp`, `nbf`, and allowed clock skew; reject
  missing required claims. Reject `none` and unexpected symmetric algorithms.
- Fetch keys from the issuer's JWKS and cache them with rotation handling;
  refresh on unknown `kid` out-of-band or rate-limited so attackers cannot force
  mass fetches.
- OIDC: validate issuer, audience, nonce, expiry, and allowed algorithms with
  the provider's verifier; use the nonce you generated for the authorization
  request.
- OAuth2 user agents use authorization code with PKCE; validate `state` and
  nonce; never embed client secrets in public clients.
- Store tokens encrypted at rest, minimize scopes, and validate audience/scope
  per endpoint. Never log tokens, assertions, verifier codes, or auth headers.
- Rotate refresh tokens and signing keys with overlap; retire old keys after
  token lifetime and revoke on logout/compromise.

## JWT and JWS validation

```go
token, err := verifier.Verify(r.Context(), raw)
if err != nil {
	// Log the verifier error without the token; return generic 401.
	return err
}
if token.Subject == "" {
	return errors.New("missing subject")
}
```

- Configure accepted algorithms explicitly (for example RS256 or EdDSA) and
  reject everything else; do not accept `alg` negotiation from untrusted input.
- Pin the expected issuer and audience; do not accept any issuer with a valid
  public key. For audience lists, require your client ID to be present.
- Allow 30–60 seconds of clock skew, not minutes; reject expired or
  not-yet-valid tokens. Do not use `exp` as the only revocation mechanism.
- JWKS cache: bounded size, refresh interval, single-flight refresh, and a
  cooldown on unknown `kid`; verify the new key before replacing the cache.
- Keep tokens out of URLs, query strings, logs, error messages, and traces.
  Redact `Authorization` headers centrally (`../security/security.md`).
- Tests cover wrong algorithm/`none`, wrong issuer/audience, expired/`nbf`
  future, missing claims, tampered signature, unknown/rotated `kid`, and clock
  skew boundaries.

## OIDC and OAuth2 flows

- OIDC authorization requests use a random `state`, `nonce`, and PKCE verifier;
  bind them to the short-lived login transaction (cookie or server-side store).
- Validate the ID token with the provider's JWKS, expected issuer, client ID as
  audience, nonce, and allowed algorithms. Do not use the access token as an ID
  token.
- OAuth2 authorization code exchange happens server-side for confidential
  clients; public clients use PKCE without a client secret. Validate `state` on
  callback and reject missing/mismatched values.
- Store access and refresh tokens encrypted at rest, separate from session
  cookies; minimize scopes and request only what each endpoint needs.
- Validate audience and scope per downstream endpoint, not just at login.
  Refresh with rotation and a bounded lifetime; revoke on logout or compromise.
- Validate redirect URIs exactly against an allowlist; never accept wildcard or
  attacker-supplied redirects. Use TLS and current certificate verification.
- Keep authorization-server metadata (issuer, endpoints, JWKS URI) pinned or
  fetched from a trusted issuer; do not accept arbitrary discovery URLs per
  request.

## Token lifecycle and tests

- Short-lived access tokens, rotating refresh tokens, and server-side revocation
  or session version checks for high-risk actions.
- Do not put tokens in browser `localStorage`; prefer server-side sessions or
  secure, `HttpOnly`, `Secure`, `SameSite` cookies per the session guide.
- Test expired/revoked tokens, wrong audience/issuer/algorithm, missing claims,
  tampered signatures, rotated JWKS, callback state mismatch, PKCE mismatch, and
  redirect URI rejection.
- Run `go vet ./...`, `go test -race ./...`, and a fuzz target on any token
  parser wrapper; keep dependencies patched and review auth advisories.

## Checklist

- [ ] JWT/JWS/JWE verification uses an explicit algorithm allowlist, signature,
      `iss`, `aud`, `exp`, `nbf`, and bounded clock skew; no
      decode-before-verify.
- [ ] JWKS is cached with rotation handling and rate-limited refresh on unknown
      `kid`.
- [ ] OIDC validates nonce, issuer, audience, expiry, and algorithm; OAuth2 uses
      PKCE/state and exact redirect URI allowlists.
- [ ] Tokens are encrypted at rest, scoped minimally, validated per endpoint,
      and never logged or placed in URLs.
- [ ] Refresh rotation, revocation, logout, and compromised-key behavior are
      defined and tested.
- [ ] Tests cover malformed, expired, tampered, wrong-alg, wrong-audience, and
      rotated-key tokens.

## Related references

- Read `../security/security.md` for crypto/TLS, secret handling, and trust
  boundaries.
- Read `../http-services/http-services.md` for middleware, headers, and
  cross-origin protections around token endpoints.

## Sources

- [RFC 7519: JSON Web Token](https://www.rfc-editor.org/rfc/rfc7519)
- [RFC 6749: OAuth 2.0](https://www.rfc-editor.org/rfc/rfc6749)
- [RFC 7636: PKCE](https://www.rfc-editor.org/rfc/rfc7636)
- [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html)
- [RFC 7515: JSON Web Signature](https://www.rfc-editor.org/rfc/rfc7515)
- [RFC 7517: JSON Web Key](https://www.rfc-editor.org/rfc/rfc7517)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
