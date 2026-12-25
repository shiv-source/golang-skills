# Login and Passwords

## Read this when

Adding or reviewing registration, login, password hashing/storage, password
reset or email verification, account enumeration, or login rate limits.

**Version:** Go 1.27.x. Use a maintained password-hashing library (`argon2id` or
`bcrypt`) with the standard library's `crypto/rand` and `crypto/subtle` as
building blocks. Verify the library's current release on pkg.go.dev.

## Hard rules

- Use `argon2id` or `bcrypt` for password hashing; never write a custom KDF,
  salt scheme, or comparison. Store parameters and a unique per-password salt
  with the hash so cost can be tuned and migrated later.
- Never store, log, or return plaintext passwords. Keep password values out of
  request logs, errors, traces, analytics, and crash reports.
- Compare hashes in constant time. High-level libraries compare internally; with
  raw `argon2.IDKey`, derive using the stored salt/parameters and compare with
  `crypto/subtle.ConstantTimeCompare`.
- Normalize identifiers deliberately (email case/whitespace, Unicode) and
  document the rule. Never let normalization differ between registration, login,
  and password reset.
- Return the same response and comparable timing for unknown user and wrong
  password. Use generic errors such as "invalid credentials" and log the
  internal reason without secrets.
- Rate-limit login and reset by account and IP, bound request bodies, and make
  verification/reset tokens single-use, short-lived, random, and stored hashed.
- Reject or pre-hash bcrypt passwords longer than 72 bytes deliberately;
  `bcrypt.ErrPasswordTooLong` is not a generic server error.
- Require a second factor or step-up proof for privileged actions. Passkeys must
  validate RP ID/origin, a single-use challenge, and user verification; TOTP is
  symmetric shared-secret auth with clock-skew/replay rules. Store recovery
  codes hashed and single-use, rate-limit attempts, and do not treat SMS as the
  only second factor. Package APIs belong in future package skills.

## Registration and login contract

- Register the account and hash in one transaction; never create a login-capable
  record without a completed required verification step.
- Reject duplicate identifiers with a generic response if revealing membership
  would enable enumeration; send notification mail out of band.
- Parse credentials from a bounded body with a timeout and size limit
  (`http.MaxBytesReader` at the handler,
  `../http-services/requests-and-responses.md`).
- Rehash on successful login when stored parameters are below the current cost
  target; write the new hash atomically and keep the old session valid only as
  the rotation policy allows.
- Do not implement "remember me" by extending a server-side session forever;
  require re-authentication or a separate rotation policy.

## Password storage

```go
hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
if err != nil {
	return fmt.Errorf("hash password: %w", err)
}
// Store hash with its algorithm/parameters; compare on login.
err = bcrypt.CompareHashAndPassword(storedHash, []byte(password))
```

- Treat the stored hash as a credential: encrypt backups, restrict read access,
  and never include it in admin APIs or logs.
- `bcrypt` operates on at most 72 bytes; current `golang.org/x/crypto/bcrypt`
  `GenerateFromPassword` rejects passwords longer than 72 bytes with
  `ErrPasswordTooLong` instead of silently truncating them. Enforce the limit in
  validation instead of slicing the password.
- For `argon2id`, choose memory, iterations, and parallelism from a measured
  cost target on production hardware; store all parameters with the hash.
- A panic or error in a password library must not fall through to "login
  accepted"; fail closed with a generic internal error and log the cause without
  the password.

## Reset and verification tokens

- Generate reset/verification tokens with `crypto/rand.Text` (or equivalent
  cryptographically secure bytes), store only a hash server-side, and bind the
  token to purpose, account, and expiry.
- Mark a token used atomically before applying the change; concurrent reuse must
  fail for every request after the first.
- Password reset must revoke existing sessions or bump a session version so
  stolen cookies stop working; notify the account owner without including the
  token.
- Use the same enumeration-safe response for known and unknown reset emails, and
  rate-limit by account and IP. Do not put email addresses or tokens in logs.
- Tests cover unknown user vs wrong password shape/timing expectations, expired
  and replayed reset tokens, long passwords, normalization, duplicate
  registration, and rate-limit responses.

## Checklist

- [ ] Passwords use `argon2id`/`bcrypt` with tuned parameters and a unique
      per-password salt stored with the hash; no plaintext reaches storage,
      logs, or errors.
- [ ] Identifier normalization is identical across registration, login, and
      reset and is documented.
- [ ] Unknown-user and wrong-password responses are generic and comparable in
      timing; login/reset are rate-limited with bounded bodies.
- [ ] Reset/verification tokens are random, single-use, short-lived, stored
      hashed, and revoke sessions when required.
- [ ] bcrypt's 72-byte limit and rehash-on-login are handled deliberately.
- [ ] Tests cover enumeration, token replay/expiry, long passwords, duplicate
      registration, and rate limiting.

## Related references

- Read `../security/crypto-tls-fips.md` for crypto/rand, constant-time compare,
  KDF parameters, and secret handling.
- Read `../http-services/requests-and-responses.md` for bounded request decoding
  and generic error responses.

## Sources

- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [`crypto/rand`](https://pkg.go.dev/crypto/rand),
  [`crypto/subtle`](https://pkg.go.dev/crypto/subtle)
- [`golang.org/x/crypto/bcrypt`](https://pkg.go.dev/golang.org/x/crypto/bcrypt)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
