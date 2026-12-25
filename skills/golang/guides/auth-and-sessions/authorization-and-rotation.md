# Authorization, Keys, and Rotation

## Read this when

Enforcing authorization or tenant isolation, designing roles/policies, issuing
API keys or machine tokens, rotating signing/session/encryption keys, or
building an auth verification matrix.

**Version:** Go 1.27.x. Use maintained auth/policy libraries where needed;
standard-library `crypto/rand`, `crypto/subtle`, and `crypto/hkdf` are building
blocks. Verify dependency versions on pkg.go.dev.

## Hard rules

- Enforce authorization in the domain/use-case layer, not only handlers or
  middleware. Every object lookup checks tenant and ownership; never trust
  path/body IDs without a scope check.
- Map roles/permissions/policy checks centrally, not scattered
  `if role == "admin"` checks. Default deny when policy, tenant, or role is
  missing.
- Do not leak resource existence: return `404`/generic `403` per the API
  contract; log the denied principal without secrets.
- API keys and machine tokens carry scopes, expiry, and rotation; store hashes,
  not plaintext, and support revocation.
- Include tenant ID in every query key for multi-tenant systems and test
  cross-tenant access.
- Rotate signing keys with overlapping JWKS validity; retire old keys after
  token lifetime. Rotate session/encryption keys with a key ID in the blob and a
  session migration plan.
- Never authorize from client-supplied roles, user IDs, tenant IDs, or unsigned
  tokens; derive the principal server-side from a verified credential.

## Authorization model

- Authenticate first, then authorize each operation against the authenticated
  principal and the target object; never authorize only by route or UI state.
- Keep policy checks close to the domain action so every caller (HTTP, CLI,
  worker, admin) gets the same decision. Middleware may reject unauthenticated
  traffic, but object-level checks belong with the operation.
- Model roles, permissions, and resource scopes explicitly; avoid stringly typed
  checks scattered across files. Treat missing policy, missing tenant, or
  ambiguous ownership as deny.
- For list endpoints, filter by tenant/ownership in the query, not after
  fetching. For mutations, include the tenant/owner predicate in the write and
  verify affected rows.
- Do not let an administrator or support path bypass tenant isolation silently;
  make privileged access auditable and tested.
- Multi-tenancy: choose and document the isolation model (tenant column + RLS,
  schema per tenant, or pool per tenant); derive tenant from the verified
  credential, never the request body/query. Scope caches, queues, cursors, and
  metrics by tenant, enforce per-tenant quotas, and make offboarding delete or
  export data with an auditable workflow.
- Error responses follow the API contract (`404` vs generic `403`) without
  disclosing whether another tenant's object exists.

## API keys and machine tokens

- Generate with at least 128 bits of CSPRNG entropy (`crypto/rand.Text` or
  equivalent); show the secret once and store only a hash plus a lookup prefix.
- Bind each key to a principal, tenant, scopes, expiry, and rotation policy;
  support immediate revocation and audit the last-used metadata without logging
  the secret.
- Validate keys with constant-time comparison of hashes; never accept a key from
  a query string.
- Rotate with overlap: issue the replacement, allow a bounded window, then
  revoke the old key. Never reuse a revoked key identifier.
- Do not use a single global admin key; scope keys to the smallest set of
  operations and tenants.

## Rotation and revocation

```bash
go vet ./...
go test -race ./...
go test -fuzz=FuzzTokenParser -fuzztime=30s ./pkg
govulncheck ./...
```

- Rotate signing keys with overlapping JWKS validity; publish the new public key
  first, sign new tokens with it, and retire the old key only after the maximum
  token lifetime. Keep a key ID in tokens and logs (not the key material).
- Rotate session/encryption keys with a key ID in the blob and a migration plan
  for existing sessions; old keys remain only as long as needed to read and
  re-encrypt live records.
- Revoke on logout, password reset, privilege change, compromise, and key
  retirement. Record a session version or revocation list so stateless tokens
  can be invalidated for high-risk actions.
- Keep an inventory of keys/secrets with owner, creation date, rotation date,
  and retirement date; store secrets in env/secret manager, never in the repo.
- Break-glass emergency rotation must be documented and tested, including
  invalidating old keys and sessions without a full outage.

## Verification matrix

- Test expired tokens, wrong audience/issuer/algorithm, missing claims, tampered
  signatures, revoked sessions, CSRF failure, cross-tenant access, and cookie
  flags.
- Test role/permission changes take effect for new and existing sessions; test
  object ownership checks on read, list, update, and delete.
- Test API key expiry, scope denial, hashing lookup, and revocation; test key
  rotation leaves old tokens valid only until retirement.
- Keep dependencies patched; run `govulncheck ./...` and review auth advisories.

## Checklist

- [ ] Authorization is server-side per object/tenant, deny-by-default, and
      centralized; list/write queries include the tenant/owner predicate.
- [ ] Client-supplied identities/roles are never trusted; principal comes from a
      verified credential.
- [ ] API keys have scopes, expiry, hashed storage, revocation, and overlap
      rotation.
- [ ] Signing/session/encryption keys rotate with overlap, key IDs, migration,
      and documented retirement.
- [ ] Revocation covers logout, password reset, privilege change, compromise,
      and retirement.
- [ ] Tests cover cross-tenant access, role/permission changes, key rotation,
      expiry, and revocation.

## Related references

- Read `../security/security.md` for trust boundaries, secret handling, and
  supply-chain verification.
- Read `../database/database.md` for tenant-scoped queries, transactions, and
  session state.

## Sources

- [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [RFC 7519: JSON Web Token](https://www.rfc-editor.org/rfc/rfc7519)
- [OWASP JSON Web Token Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html)
- [`crypto/rand`](https://pkg.go.dev/crypto/rand),
  [`crypto/subtle`](https://pkg.go.dev/crypto/subtle)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
