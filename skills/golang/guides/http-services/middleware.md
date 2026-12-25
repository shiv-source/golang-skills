# HTTP Services: Middleware

## Read this when

Ordering `net/http` middleware, adding request IDs, enabling
`CrossOriginProtection`, handling CORS/CSRF boundaries, or logging requests
without leaking secrets.

**Version:** Go 1.27.x. `http.CrossOriginProtection` is Go 1.25+;
`http.Server.MaxHeaderValueCount` is Go 1.27.

## Hard rules

- A middleware is `func(http.Handler) http.Handler`; call `next` once and return
  its result. Middleware order is explicit and tested.
- Recovery is outermost; request ID and logging follow; cross-origin/auth checks
  and body limits run before the handler. Auth belongs on protected groups.
- `http.CrossOriginProtection` is Fetch-metadata/Origin protection, not a CSRF
  token replacement for non-browser clients or state-changing GETs.
- Accept `X-Request-ID` only from a reviewed trusted proxy after length/charset
  validation; otherwise generate a fresh crypto-random ID. Never use the ID in
  SQL, HTML, metrics labels, or shell commands.
- Do not log request bodies, cookies, or authorization headers; log allowlisted
  fields with `slog` and the request context.

## Cross-origin protection

```go
protection := http.NewCrossOriginProtection()
if err := protection.AddTrustedOrigin("https://app.example.com"); err != nil {
	return err
}
handler = protection.Handler(handler)
```

- Add every trusted browser origin explicitly; do not treat CORS allowlists as
  CSRF protection or allow `*` with credentials.
- Keep state-changing operations POST/PUT/PATCH/DELETE with CSRF tokens when
  cookie-authenticated; Origin/Fetch-metadata checks are defense in depth.
- Validate CORS, CSRF, session, and authorization policy in
  `../auth-and-sessions/auth-and-sessions.md`.

## Request IDs

```go
import (
	"context"
	"net/http"
	"regexp"
	"uuid"
)

type requestIDKey struct{}

var requestIDPattern = regexp.MustCompile(`^[A-Za-z0-9._-]{1,128}$`)

func withRequestID(trustProxy bool, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := uuid.New().String()
		if c := r.Header.Get("X-Request-ID"); trustProxy && requestIDPattern.MatchString(c) {
			id = c
		}
		ctx := context.WithValue(r.Context(), requestIDKey{}, id)
		w.Header().Set("X-Request-ID", id)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}
```

| Edge condition                         | Action                                                           |
| -------------------------------------- | ---------------------------------------------------------------- |
| Direct/untrusted client                | Generate a fresh ID; ignore client value.                        |
| Trusted proxy with valid incoming ID   | Reuse after length/charset check.                                |
| Trusted proxy with invalid incoming ID | Generate a fresh ID.                                             |
| Downstream call                        | Propagate in context/headers, never in logs as unvalidated text. |

`trustProxy` must come from reviewed configuration, never a request header.

## Middleware order

- Order: recovery outermost, then request ID, request logging, cross-origin
  protection/auth, body limit, handler. Keep ordering decisions in one helper.
- Use `http.NewResponseController` for `Flush`/`Hijack`/write deadlines; check
  errors instead of asserting `http.Flusher`.
- Keep handlers free of cross-cutting config reads; inject dependencies and
  loggers through closures or a typed application struct.
- Never write a second response body after `next`; translate errors in one
  central error handler.

## Logging and redaction

- Log method, path (without query secrets), status, duration, request ID, and
  trace ID; use allowlisted fields, not whole requests.
- Redact tokens, cookies, authorization headers, and PII; see
  `../security/security.md` and `../observability/observability.md`.
- Attach the logger/context once at entry and pass it down; use `slog` with the
  request context rather than package globals.

## Checklist

- [ ] Middleware order documented and tested.
- [ ] Request IDs validated only behind trusted proxies; generated otherwise.
- [ ] Cross-origin protection configured; CSRF tokens cover cookie-auth writes.
- [ ] No bodies, cookies, auth headers, or secrets logged.
- [ ] ResponseController errors checked; no second response body.

## Verify

```bash
go vet ./...
go test -race ./...
```

## Related references

- Read `http-services.md` for the hub to routing, request, and testing leaves.
- Read `../auth-and-sessions/auth-and-sessions.md` for CSRF/CORS/session rules.

## Sources

- [`net/http`](https://pkg.go.dev/net/http)
- [`http.CrossOriginProtection`](https://pkg.go.dev/net/http#CrossOriginProtection)
- [Go 1.25 release notes: `CrossOriginProtection`](https://go.dev/doc/go1.25)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
