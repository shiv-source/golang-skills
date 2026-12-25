# Sessions, Cookies, and CSRF

## Read this when

Adding or reviewing session storage, opaque session IDs, session cookies,
cookie flags/prefixes, rotation, timeouts, revocation, CSRF protection, CORS
with credentials, or cookie-auth mutation safety.

**Version:** Go 1.27.x. `http.CrossOriginProtection` is Go 1.25+; `crypto/rand.Text`
is Go 1.24+. Verify third-party session-store versions on pkg.go.dev.

## Hard rules

- Use opaque random session IDs (>=128 bits) and store only the ID in the
  cookie; keep user/session data server-side keyed by a hash of the ID.
- Set `Secure`, `HttpOnly`, `SameSite=Lax`/`Strict`, `Path: "/"`, and `__Host-`
  when no domain is set. Never store JWTs, API keys, or PII in cookies or
  `localStorage`.
- Rotate the session ID on login, privilege change, and logout; invalidate the
  old ID atomically. Use a race-safe store and limit any rotation grace window.
- Enforce idle and absolute timeouts server-side; client expiry alone is not
  security. Revoke server-side state on logout.
- Use CSRF tokens for cookie-auth state-changing requests and reject
  missing/mismatched tokens before the handler. `CrossOriginProtection` is
  additional Origin/Fetch-metadata defense, not a CSRF replacement.
- CORS with credentials returns an exact allowlisted origin, never `*`; CORS is
  not authentication or CSRF protection.
- Keep session secrets out of logs, errors, traces, and URLs; rotate and redact
  at the source.

## Session records and cookies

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
  and `__Host-` when no domain is set.
- On rotation, create the new record first, swap the cookie, then revoke the old
  ID; keep a short, explicit grace window only when concurrent requests require
  it.
- Use `MaxAge`/`Expires` deliberately and shorter server-side idle/absolute
  limits; a stale client cookie must not authenticate after server expiry.
- Clear the cookie with the same `Path`/`Domain` and `MaxAge < 0` on logout;
  revoke the server record as well.

## CSRF and cross-origin requests

- Cookie-auth state-changing requests carry a per-session CSRF token (signed or
  stored server-side), compared with constant-time equality. Reject before
  mutating state.
- Protect login/logout and privilege changes as well as data mutations; require
  re-authentication for sensitive changes when the risk model calls for it.
- `http.CrossOriginProtection` rejects unsafe browser requests using Fetch
  metadata and Origin/Host comparison; use it as layered defense and keep CSRF
  tokens or an equivalent strategy for cookie-auth mutations. It always allows
  safe methods (`GET`, `HEAD`, `OPTIONS`) and allows requests lacking
  `Sec-Fetch-Site`/`Origin`, so never put a state change in a safe method.
- CORS with credentials: exact allowlisted origin, `Access-Control-Allow-Credentials:
  true`, and only required methods/headers. A wildcard origin or wildcard
  request headers with credentials is invalid.
- `SameSite` reduces but does not eliminate CSRF risk (older clients, subdomain
  attacks); do not rely on it alone.
- Treat origin/host headers from untrusted proxies as untrusted unless the proxy
  is configured and trusted; see `../http-services/middleware.md`.

## Rotation and verification

```bash
go vet ./...
go test -race ./...
go test -fuzz=FuzzCookieParser -fuzztime=30s ./pkg
```

- Test expired tokens, session rotation on privilege change, revoked sessions,
  CSRF failure, cross-origin preflight/credential behavior, cookie flags, and
  concurrent rotation races.
- Test logout clears both cookie and server state; test replay of an old cookie
  after logout/rotation.
- Keep dependencies patched; run `govulncheck ./...` and review session/auth
  advisories.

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

- [ ] Session IDs are opaque, >=128 bits, stored hashed server-side, and rotated
      on login/privilege change/logout with atomic old-ID invalidation.
- [ ] Cookie flags are `Secure`, `HttpOnly`, `SameSite`, `Path: "/"`, and
      `__Host-` where possible; client expiry is not the only timeout.
- [ ] Idle/absolute timeouts and server-side revocation are enforced and tested.
- [ ] Cookie-auth mutations require CSRF tokens; `CrossOriginProtection` is
      layered, not treated as a replacement.
- [ ] CORS with credentials uses exact allowlisted origins, never `*`.
- [ ] Old cookies fail after logout/rotation; no session secrets appear in logs,
      errors, traces, or URLs.

## Related references

- Read `../security/security.md` for trust boundaries, crypto, and secret handling.
- Read `../http-services/middleware.md` for cross-origin protection, headers, and
  request-ID/logging middleware.

## Sources

- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [`net/http.Cookie`](https://pkg.go.dev/net/http#Cookie), [`http.CrossOriginProtection`](https://pkg.go.dev/net/http#CrossOriginProtection)
- [Go 1.25 release notes: `CrossOriginProtection`](https://go.dev/doc/go1.25)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
