# OAuth2 and Token Lifecycle

## Read this when

OAuth2 code/PKCE, `state`/redirects, DPoP/mTLS, refresh rotation, revocation/introspection, token storage.

**Version:** Go 1.27.x, current patch go1.27.5 (2026-12-08)+. Maintained OAuth2/OIDC/JWT libraries (verify releases).

## Hard rules

- Code + PKCE S256 (RFC 7636; RFC 9700 §2.1.1), random `state` for the short-lived login transaction, exact redirect
  allowlist, server-side exchange for confidential clients; public clients hold no secret.
- Sender-constrain tokens (DPoP/mTLS); public-client refresh MUST be sender-constrained or rotated with reuse detection;
  fail closed (generic 401, `../security/security.md`).

## Authorization code, PKCE, and state

- Code + PKCE S256 (RFC 7636; RFC 9700 §2.1.1); random `state` per short-lived login transaction; exact redirect
  allowlist (RFC 6749); server-side exchange for confidential clients (RFC 6749 §4.1.3).
- Mix-up: multiple authorization servers require RFC 9207 `iss` (simple-string match, abort on mismatch) or distinct
  redirect URIs (RFC 9700 §4.4.2, §4.4.2.1–2). RFC 8707 `resource`; RFC 9126 PAR.

## Sender-constrained tokens and refresh lifecycle

- DPoP (RFC 9449) or mTLS (RFC 8705) per RFC 9700 §2.2.1/§4.10 SHOULD; public-client refresh MUST be sender-constrained
  or rotated (§2.2.2), replay detection/revocation (§4.14.2).
- Short-lived access tokens; least-privilege scopes (§2.3); RFC 7009 revocation (client auth); RFC 7662 introspection
  (`active`, `iss`/`aud`/`exp`); revoke on logout/reset/compromise.

## Token storage, audit, and operations

- Encrypt tokens at rest; no `localStorage`; prefer server sessions or `HttpOnly`/`Secure`/`SameSite` cookies
  (`sessions-and-csrf.md`); validate audience/scope per endpoint; never log tokens/assertions/verifiers/secrets/auth
  headers or put them in URLs/errors/traces (RFC 9700 §4.3.2/§4.9.3); redact `Authorization` centrally
  (`../security/security.md`).
- Audit time, tenant, `iss`/`aud`, `jti`/`kid`, result, no secrets (engineering).
- Bound token/header/payload/JWKS/HTTP sizes/timeouts and concurrency; fail closed (generic 401); alert on auth failures
  by reason, JWKS refresh/cooldown, unknown-`kid`, fetch errors, refresh reuse (`../http-services/http-services.md`,
  `../http-operations/http-operations.md`, `../observability/observability.md`); runbooks
  `authorization-and-rotation.md`.

## Tests

- Tests: `state` mismatch, redirect/PKCE errors, RFC 9207 `iss` mix-up, PAR/resource, refresh reuse,
  revocation/introspection, DPoP/mTLS binding, storage/redaction/audit. Parser/OIDC tests: `jwt-jose.md`/`oidc.md`. Run
  `go vet`, `go test -race`, `govulncheck`.

## Checklist

- [ ] Code + PKCE S256, `state`, redirects, server-side exchange, no public-client secret.
- [ ] DPoP/mTLS, refresh reuse, `iss` mix-up, resources, PAR, revocation/introspection.
- [ ] Encrypted at rest, minimal scopes, never logged; audit no secrets; bounds/401/metrics.

## Related references

- Read `jwt-jose.md` for JWT/JOSE validation and JWKS/key policy.
- Read `oidc.md` for OIDC login, ID tokens, `nonce`, and logout.

## Sources

- [RFC 6749](https://www.rfc-editor.org/rfc/rfc6749)
- [RFC 7009](https://www.rfc-editor.org/rfc/rfc7009)
- [RFC 7636](https://www.rfc-editor.org/rfc/rfc7636)
- [RFC 7662](https://www.rfc-editor.org/rfc/rfc7662)
- [RFC 8705](https://www.rfc-editor.org/rfc/rfc8705)
- [RFC 8707](https://www.rfc-editor.org/rfc/rfc8707)
- [RFC 8725](https://www.rfc-editor.org/rfc/rfc8725)
- [RFC 9126](https://www.rfc-editor.org/rfc/rfc9126)
- [RFC 9207](https://www.rfc-editor.org/rfc/rfc9207)
- [RFC 9449](https://www.rfc-editor.org/rfc/rfc9449)
- [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700)
- [OWASP OAuth2](https://cheatsheetseries.owasp.org/cheatsheets/OAuth2_Cheat_Sheet.html)
- [Go 1.27](https://go.dev/doc/go1.27)
