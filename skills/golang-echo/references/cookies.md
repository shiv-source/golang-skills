# Echo v5 cookies

## Read this when

Creating, reading, listing, securing, or deleting HTTP cookies with Echo's `Context` helpers and `http.Cookie`.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0, published 2026-12-12; module declares `go 1.25.0`).

## Hard rules

- Use `http.Cookie` with `c.SetCookie`, `c.Cookie`, and `c.Cookies`; Echo delegates to the standard library cookie
  implementation.
- Set `Secure`, `HttpOnly`, `SameSite`, `Path`, and expiry explicitly. Defaults are unsafe or surprising for
  session/CSRF cookies; never rely on them.
- Never store secrets, tokens, or personal data in unsigned/plaintext cookies. Cookie values are client-controlled
  input; sign/encrypt or use a server-side session ID/store when integrity or confidentiality is required.
- Treat `http.ErrNoCookie` as expected missing client state (401/403 or a public response), not a 500.
- Never log cookie names/values or include them in error messages. Keep cookie values small and validate their
  format/length before lookup.
- CSRF cookies/tokens complement authentication; they do not replace it. Align `middleware.CSRF` cookie flags and token
  lookup with the client flow.

## Set a cookie

```go
func writeSessionCookie(c *echo.Context) error {
	c.SetCookie(&http.Cookie{
		Name:     "session_id",
		Value:    "<redacted>", // server-issued/verified opaque ID
		Path:     "/",
		MaxAge:   3600,
		Secure:   true,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	})
	return c.NoContent(http.StatusNoContent)
}
```

- `c.SetCookie(cookie)` writes a `Set-Cookie` response header via `http.SetCookie`; call it before writing response
  body.
- Set `Path: "/"` deliberately (or a narrower path); leave `Domain` empty (host-only) unless subdomain sharing is
  required.
- `Secure: true` restricts transport to HTTPS; `HttpOnly: true` blocks JavaScript access (use for session/CSRF cookies);
  `SameSite` values:
  - `Lax` — normal navigation/default choice for many sites
  - `Strict` — strongest same-site restriction; breaks some cross-site flows
  - `None` — requires `Secure`; only for deliberate cross-site use
- `MaxAge` sets relative lifetime; `Expires` sets absolute time. `MaxAge < 0` deletes the cookie; session cookies omit
  both. RFC 6265 says user agents SHOULD allow at least 4096 bytes per cookie (name + value + attributes); keep values
  small.
- Cookie prefixes add browser-enforced constraints: `__Secure-` requires `Secure`; `__Host-` requires `Secure`,
  `Path: "/"`, and no `Domain`. Use only with HTTPS deployment.

## Read cookies

```go
func readSessionCookie(c *echo.Context) error {
	cookie, err := c.Cookie("session_id")
	if err != nil {
		if errors.Is(err, http.ErrNoCookie) {
			return echo.NewHTTPError(http.StatusUnauthorized, "missing session")
		}
		return err
	}
	if cookie.Value == "" {
		return echo.NewHTTPError(http.StatusUnauthorized, "invalid session")
	}
	// Verify signature/lookup server-side; never log cookie.Value.
	return c.NoContent(http.StatusOK)
}
```

- `c.Cookie(name)` parses one request cookie and returns `http.ErrNoCookie` when it is absent. Map that to the route's
  expected outcome.
- `c.Cookies()` returns all request cookies (request cookies contain name/value pairs, not response attributes). Use it
  only for explicit bounded processing; never log the slice or echo raw values.
- Validate cookie values as untrusted input: verify signatures, look up server-side session IDs, reject unknown/expired
  IDs, and bound lengths.
- Do not expose cookie parsing internals in client error messages. A missing or invalid cookie is usually 401/403,
  not 500.

## Delete and test cookies

```go
// Partial: c is the request context; delete the cookie with an expired value.
func clearSessionCookie(c *echo.Context) {
	c.SetCookie(&http.Cookie{
		Name:     "session_id",
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		Expires:  time.Unix(1, 0),
		Secure:   true,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	})
}
```

- Deletion requires matching `Path`/`Domain` attributes; otherwise browsers retain the original cookie.
- Test creation by asserting `Set-Cookie` attributes (`Secure`, `HttpOnly`, `SameSite`, `Path`, `MaxAge`/`Expires`),
  then send the cookie on a subsequent request and read it with `c.Cookie`/`c.Cookies`. Test missing cookies
  (`http.ErrNoCookie`), invalid values, and expired/deleted cookies.
- In tests, use `httptest.NewRequest` with a `Cookie` header or `req.AddCookie(&http.Cookie{...})`; assert
  `rec.Result().Cookies()` rather than parsing raw headers manually.
- CSRF cookie defaults are name `_csrf`, MaxAge 86400, Secure/HTTPOnly false, SameSiteDefaultMode, and empty
  Path/Domain; `SameSiteNoneMode` forces `Secure`. For CSRF-protected forms, test that `middleware.CSRF` sets/reads the
  cookie with the configured flags and that the token lookup source matches the client. Never log CSRF tokens.

## Bad to good

```go
// Partial: net/http and echo imports are assumed; sessions is app-owned.
// Bad: client-controlled value and insecure/default cookie attributes.
func setSessionCookie(c *echo.Context) error {
	c.SetCookie(&http.Cookie{
		Name: "session_id", Value: c.QueryParam("id"), Path: "/", MaxAge: 86400,
	})
	return c.NoContent(http.StatusOK)
}
```

```go
// Partial: sessions is app-owned and issues server-side opaque IDs.
// Good: server-issued opaque ID with explicit, safe attributes.
func setSessionCookie(c *echo.Context) error {
	id, err := sessions.Issue(c.Request().Context())
	if err != nil {
		return err
	}
	c.SetCookie(&http.Cookie{
		Name: "session_id", Value: id, Path: "/", MaxAge: 3600,
		Secure: true, HttpOnly: true, SameSite: http.SameSiteLaxMode,
	})
	return c.NoContent(http.StatusNoContent)
}
```

| Do not write                                      | Write                                                    |
| ------------------------------------------------- | -------------------------------------------------------- |
| Cookie without `Secure`/`HttpOnly`/`SameSite`     | Explicit flags matched to HTTPS and client flow          |
| Session/token stored in unsigned plaintext cookie | Signed/encrypted session store or server-side session ID |
| `fmt.Println(cookie.Value)` or logging cookies    | No cookie logging; test assertions only                  |
| Treating every `c.Cookie` error as 500            | Handle `http.ErrNoCookie` as expected auth/state outcome |
| Empty `Path`/wrong `Domain` when deleting         | Match original cookie `Path`/`Domain`/attributes         |
| Cookie value trusted without validation           | Verify signature/server lookup; reject unknown values    |
| Using CSRF cookie as authentication proof         | CSRF complements auth; authenticate independently        |

## Checklist

- [ ] Cookies set with explicit `Path`, expiry, `Secure`, `HttpOnly`, `SameSite`; deletion/session behavior defined.
- [ ] Cookie values validated/verified as untrusted; no secrets or cookie values logged.
- [ ] Missing cookies (`http.ErrNoCookie`) handled as expected client state.
- [ ] Creation, read/list, deletion, and attributes are tested via `httptest`.
- [ ] CSRF cookie flags and token lookup align with client flow.

## Related references

- Read `middleware-security.md` for CSRF cookie flags and `SameSite` behavior.

## Sources

- [Echo v5 cookies guide](https://echo.labstack.com/guide/cookies/)
- [Echo v5.5.0 source context.go](https://github.com/labstack/echo/blob/v5.5.0/context.go)
- [Go net/http Cookie package](https://pkg.go.dev/net/http#Cookie)
- [RFC 6265 cookie limits](https://www.rfc-editor.org/rfc/rfc6265#section-6.1)
- [MDN Set-Cookie cookie prefixes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie#cookie_prefixes)
- [Echo v5 CSRF middleware](https://echo.labstack.com/middleware/csrf/)
