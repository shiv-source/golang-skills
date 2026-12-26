# OIDC Login, ID Tokens, and Logout

## Read this when

OIDC login, ID token/`nonce` validation, discovery pinning, or back-channel logout.

**Version:** Go 1.27.x, current patch go1.27.5 (2026-12-08)+. Maintained OIDC/JWT libraries. OAuth2: `oauth2.md`.

## Hard rules

- OIDC login: `oauth2.md` mechanics; use a random `nonce` bound to the login transaction, verified in the ID token; ID
  tokens per OIDC Core §3.1.3.7 (`iss`/`aud`/`nonce`/`exp`/`alg`).
- Pin discovery metadata to the trusted HTTPS issuer; exact issuer equality (OIDC Discovery 1.0 §4.3/§7.2); validate
  logout tokens like ID tokens, never `none`; `golang-jose` skill for go-jose APIs.

## Discovery and login transaction

- Login uses `oauth2.md` code/PKCE/`state`/redirect and RFC 9207 `iss` mix-up; add random `nonce` bound to the login
  transaction, checked in ID token, never reused.
- Issuer: HTTPS, equals discovery URL and ID-token `iss` (OIDC Discovery 1.0 §4.3/§7.2); pin discovery at startup; no
  per-request discovery/JWKS URLs; tenant pinning: `authorization-and-rotation.md`; OIDC Core §16.

## ID token validation

- Verify signature with issuer JWKS/allowed `alg` first; `jwt-jose.md` rules (no `none`/confusion, 30–60s leeway).
- OIDC Core §3.1.3.7: exact `iss`; `aud` contains client ID (reject extras; `azp`); matching `nonce`; valid
  `exp`/`iat`/`nbf`; access token is not an ID token.

## Back-channel logout

- OIDC Back-Channel Logout 1.0 token: `iss`/`aud`/`iat`/`exp`/`jti`/`events`, `sub`/`sid`, no `nonce`, signed, never
  `none`; validate like ID tokens, check `events`.
- POST logout token (200/204 ok, 400 fail), `Cache-Control: no-store`; JOSE: `jwt-jose.md`/`golang-jose` skill.

## Tests

- Tests: issuer equality/per-request URLs/tenant mismatch; ID token `iss`/`aud` (extras,
  `azp`)/`nonce`/`exp`/`nbf`/`iat`/skew/`alg`/`none`/confusion/access-token-as-ID-token; logout
  claims/`nonce`/`none`/issuer/audience/signature/replay; `go vet`, `go test -race`, `govulncheck`.

## Checklist

- [ ] OAuth2 code/PKCE/`state`/redirect + random `nonce` bound to login transaction (`oauth2.md`).
- [ ] Discovery pinned; exact issuer equality; no per-request discovery/JWKS URLs.
- [ ] ID token `iss`/`aud`/`azp`/`nonce`/`exp`/`alg`; logout claims/no `nonce`/signed/replay.

## Related references

- Read `oauth2.md` for OAuth2 authorization-request mechanics.
- Read `jwt-jose.md` for JWT/JOSE validation and JWKS/key policy.

## Sources

- [OIDC Core §16](https://openid.net/specs/openid-connect-core-1_0.html)
- [OIDC Discovery](https://openid.net/specs/openid-connect-discovery-1_0.html)
- [OIDC Back-Channel Logout](https://openid.net/specs/openid-connect-backchannel-1_0.html)
- [RFC 9207](https://www.rfc-editor.org/rfc/rfc9207)
- [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700)
- [Go 1.27](https://go.dev/doc/go1.27)
