# Echo v5 responses and errors

## Read this when

Writing responses or mapping failures: response helpers, HEAD/no-body,
response hooks/commit state, streaming/SSE/JSONP, `HTTPError`/status resolution,
central `HTTPErrorHandler`, RFC 9457 Problem Details, cancellation, or timeouts.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0 on 2026-12-25;
module declares `go 1.25.0`).

## Hard rules

- Write once. Check committed state with `echo.UnwrapResponse(c.Response())`;
  after the first final `WriteHeader` the response cannot be replaced.
- Return errors to one `HTTPErrorHandler`; handlers/middleware do not write
  error bodies. Status comes from `echo.StatusCode(err)`/`HTTPStatusCoder`,
  never a `*echo.HTTPError` type assertion for 404/405.
- HEAD, 204, and 304 have no body: use `c.NoContent`; custom error handlers
  must branch on HEAD. A recorder may retain a HEAD body even though a real
  server drops it, so write none.
- Hide 5xx detail from clients; log the cause once with request ID/path.
- A canceled request is 499, a deadline is 504, and deliberate unavailability
  is 503. `ContextTimeout` maps `DeadlineExceeded` to 503 by default; override
  its `ErrorHandler` when 504 is the contract.
- Hooks never write directly; they run around commit/write and clear on
  `Reset`. Register them per request, never on a shared context.

## Response helpers

- `c.JSON` encodes JSON; `JSONBlob` writes pre-encoded bytes; `JSONPretty`/
  `XMLPretty` indent; `String`/`HTML`/`XML` are text helpers; `Stream` copies a
  reader; `Blob` sends arbitrary bytes/content type.
- `File`/`FileFS` use `http.ServeContent` (Range, conditionals, sniffing);
  `Attachment`/`Inline` set `Content-Disposition` and escape filenames.
- `NoContent` writes status only; `Redirect` accepts only 300–308 (else
  `ErrInvalidRedirectCode`). Stream large payloads; `JSON` buffers. Use
  `echo.UnwrapResponse` for `*Response` (Committed is not directly accessible).

## HEAD, no-body, and hooks

- `AutoHandleHEAD` is off by default; HEAD on a GET-only route returns 405
  unless explicitly registered or enabled (see `routing.md`). With it enabled,
  GET handlers run fully and only the body is suppressed.
- `Response.Before(fn)` runs once before the first final `WriteHeader`; 1xx
  informational codes (except 101) do not commit or run hooks. `After(fn)` runs
  after each `Write`; `NoContent` writes no bytes so `After` may never run.
- Since v5.5.0, `Flush` from a `Before` callback no longer reruns `Before`
  callbacks; the flush runs once after the header write. Since v5.4.7, `Flush`
  commits an uncommitted response and passes informational 1xx (except 101)
  through without committing. `Before` is for headers; central error handling
  owns status/accounting. Hooks clear on `Reset`; never use package globals.

## Streaming, SSE, and JSONP

- `Context.Stream(code, contentType, r)` copies with `io.Copy`; it does not
  flush per chunk. Since v5.5.0 it sends status with the first write, so a read
  error before the first chunk reaches `HTTPErrorHandler`; if the reader flushes
  `c.Response()` before its first chunk, the response becomes 200 instead of the
  passed status.
- For SSE, set `text/event-stream`, `Cache-Control: no-cache`, and 200 first,
  then loop and flush with `http.NewResponseController(c.Response())`. Stop on
  `c.Request().Context().Done()`, send heartbeats, and treat a write error as
  terminal (the response is committed):

```go
// Partial: events is the application's event channel.
c.Response().Header().Set(echo.HeaderContentType, "text/event-stream")
c.Response().Header().Set(echo.HeaderCacheControl, "no-cache")
c.Response().WriteHeader(http.StatusOK)
rc := http.NewResponseController(c.Response())
for {
	select {
	case <-c.Request().Context().Done():
		return nil
	case event, ok := <-events:
		if !ok {
			return nil
		}
		if _, err := fmt.Fprintf(c.Response(), "data: %s\n\n", event); err != nil {
			return nil
		}
		if err := rc.Flush(); err != nil {
			return err
		}
	}
}
```

- Do not put global `ContextTimeout` over long streams; use per-route
  timeout/skipper or handler deadlines. Leave server `WriteTimeout` unset or
  long enough (`operations.md`).
- JSONP: callbacks must be empty, a JS identifier, or dotted identifiers;
  invalid returns 400 wrapping `ErrInvalidJSONPCallback`. JSONP adds `nosniff`
  and wraps the writer for custom `JSONSerializer` (use `echo.UnwrapResponse`);
  never use it for authenticated/private data—use JSON + CORS.

## Errors and the central handler

```go
func newErrorHandler(logger *slog.Logger) echo.HTTPErrorHandler {
	return func(c *echo.Context, err error) {
		resp, uErr := echo.UnwrapResponse(c.Response())
		if uErr == nil && resp.Committed {
			return
		}
		code := echo.StatusCode(err)
		if code == 0 {
			code = http.StatusInternalServerError
		}
		h := c.Response().Header()
		h.Del(echo.HeaderContentEncoding)
		h.Del(echo.HeaderContentLength)
		h.Del(echo.HeaderContentDisposition)
		if code >= http.StatusInternalServerError {
			logger.Error("request failed", "status", code, "error", err,
				"path", c.Request().URL.Path,
				"request_id", c.Response().Header().Get(echo.HeaderXRequestID))
		}
		if c.Request().Method == http.MethodHead {
			_ = c.NoContent(code)
			return
		}
		msg := http.StatusText(code)
		if he, ok := errors.AsType[*echo.HTTPError](err); ok && he.Message != "" {
			msg = he.Message
		}
		_ = c.JSON(code, map[string]string{"error": msg})
	}
}
```

- `echo.NewHTTPError(code, safeMessage).Wrap(cause)` preserves causes for logs
  and `errors.Is`. `echo.StatusCode` resolves wrapped `HTTPStatusCoder` errors;
  0 means none.
- 404/405 from the router are immutable sentinels implementing
  `HTTPStatusCoder`, not `*HTTPError`; a v4-style type assertion makes them 500.
  The 405 path sets `Allow`.
- `DefaultHTTPErrorHandler(false)` hides 5xx detail, clears
  `Content-Encoding`/`Content-Length`/`Content-Disposition`, and handles HEAD,
  but does not log; wrap or replace it. Custom handlers must clear stale
  representation headers themselves.
- Unknown errors are 500; 502/503 are upstream/deliberate; other statuses keep
  their meaning. Log 5xx causes once with request ID/path; return safe messages.
- RFC 9457: `ProblemDetailsHTTPErrorHandler(false)` sends
  `application/problem+json`; use `*echo.ProblemError` or `ProblemErrorer`.
  404/405 sentinels become status-text problems. It does not log; wrap it.
  Pick one envelope per API; do not mix Problem Details with `{"error": ...}`.

## Cancellation and timeouts

- Define `const statusClientClosedRequest = 499` (not in `net/http`) for a
  client that left. `ContextTimeout(d)` applies a deadline; its default
  `ErrorHandler` rewrites `DeadlineExceeded` to 503. Override to preserve 504:

```go
// Partial: e is the router.
e.Use(middleware.ContextTimeoutWithConfig(middleware.ContextTimeoutConfig{
	Timeout: 5 * time.Second,
	ErrorHandler: func(c *echo.Context, err error) error { return err },
}))
```

- Map `context.Canceled` to 499 and `context.DeadlineExceeded` to 504 (wrap the
  cause, e.g. `NewHTTPError(504, "request timed out").Wrap(err)`). Map only the
  request's own cancellation; 503 means deliberate unavailability.
- `ContextTimeout` bounds auth/handler work; do not register it globally on
  SSE/long-lived streams. Pass `c.Request().Context()` downstream.

## Bad to good

| Do not write | Write |
| --- | --- |
| `c.JSON(200, v)` then another write in middleware | One commit, guarded by `Committed` |
| `err.(*echo.HTTPError)` for status | `echo.StatusCode(err)` or `errors.AsType` |
| `echo.NewHTTPError(500, err.Error())` | Client-safe message + `.Wrap(err)` |
| `http.Error` after a partial JSON write | Return error; handler checks `Committed` |
| Custom error handler without clearing old encoding/length/disposition | Clear representation headers, then write |
| Deadline 500 or ContextTimeout silently 503 | Override ErrorHandler; map 499/504 |

## Checklist

- [ ] One write per response; late errors are logged, not re-sent.
- [ ] HEAD, 204, and 304 paths write no body and are tested.
- [ ] 404/405 resolve via `StatusCode`; 5xx detail hidden and logged once.
- [ ] Custom handler clears representation headers and handles HEAD.
- [ ] 499/504/503 mapping is documented; `ContextTimeout` ErrorHandler matches;
      SSE has a safe timeout policy.
- [ ] One error envelope per API; Problem Details or JSON, not both.

## Sources

- [Echo v5 response guide](https://echo.labstack.com/guide/response/)
- [Echo v5 error handling guide](https://echo.labstack.com/guide/error-handling/)
- [Context Timeout middleware](https://echo.labstack.com/middleware/context-timeout/)
- [Problem details handler](https://pkg.go.dev/github.com/labstack/echo/v5#ProblemDetailsHTTPErrorHandler)
- [Echo v5.5.0 source echo.go/context.go/server.go](https://github.com/labstack/echo/tree/v5.5.0)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
