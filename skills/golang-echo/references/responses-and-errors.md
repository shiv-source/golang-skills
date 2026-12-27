# Echo v5 responses and errors

## Read this when

Responses/errors: helpers, HEAD/no-body, hooks, streaming/JSONP, status resolution, central `HTTPErrorHandler`, RFC
9457, cancellation, timeouts.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0, published 2026-12-12; module declares `go 1.25.0`).

## Hard rules

- Write once. Check committed state with `echo.UnwrapResponse(c.Response())`; after the first final `WriteHeader` it
  cannot be replaced.
- Return errors to one `HTTPErrorHandler`; handlers/middleware do not write error bodies. Status comes from
  `echo.StatusCode(err)`/`HTTPStatusCoder`, never a `*echo.HTTPError` assertion for 404/405.
- HEAD, 204, and 304 have no body: use `c.NoContent`; custom error handlers must branch on HEAD and write none.
- Hide 5xx detail from clients; log the cause once with request ID/path.
- A canceled request is 499, a deadline 504, deliberate unavailability 503. `ContextTimeout` maps `DeadlineExceeded` to
  503 by default; override its `ErrorHandler` when 504 is the contract.
- Hooks never write directly; they run around commit/write and clear on `Reset`. Register per request, never on a shared
  context.

## Response helpers

- `c.JSON` encodes JSON; `JSONBlob`/`HTMLBlob`/`XMLBlob` write pre-encoded bytes; `JSONPretty`/`XMLPretty` indent;
  `String`/`HTML` send plain-text/HTML; `XML` encodes XML; `Blob` sends bytes/content type; `Stream` copies a reader.
- `File`/`FileFS` use `http.ServeContent`; `Attachment`/`Inline` set `Content-Disposition` and escape filenames.
- `NoContent` writes status only; `Redirect` accepts 300–308 (else `ErrInvalidRedirectCode`); `JSON` buffers; stream
  large payloads. Use `echo.UnwrapResponse` for `*Response` (`Committed` field).

## HEAD, no-body, and hooks

- `AutoHandleHEAD` is off by default; HEAD on a GET-only route returns 405 unless explicitly registered or enabled (see
  `routing.md`). With it enabled, GET handlers run fully; the body is suppressed, inferred `Content-Type` is preserved,
  and `Content-Length` is set from the GET body when unset.
- `Response.Before(fn)` runs once before the first final `WriteHeader`; 1xx informational codes (except 101) do not
  commit or run hooks. `After(fn)` runs after each `Write`; `NoContent` writes no bytes so `After` may never run.
- Since v5.5.0, `Flush` from a `Before` callback no longer reruns `Before`; it runs once after the header write. Since
  v5.4.7, `Flush` commits an uncommitted response, and `WriteHeader` passes informational 1xx (except 101) through
  without committing. `Before` is for headers; central error handling owns status/accounting. Hooks clear on `Reset`;
  never use package globals.

## Streaming and JSONP

- `Context.Stream(code, contentType, r)` copies with `io.Copy`; it does not flush per chunk. Since v5.5.0 it sends
  status with the first write, so a read error before the first chunk reaches `HTTPErrorHandler` and restores or deletes
  the previous `Content-Type`; if the reader flushes `c.Response()` before its first chunk, the response becomes 200
  instead of the passed status.
- For long-lived streams, write status/content type first, stop on cancellation, flush via
  `http.NewResponseController(c.Response())`, and treat write errors as terminal. Avoid global `ContextTimeout`; use
  per-route timeout/skipper and adequate server `WriteTimeout` (`operations.md`).
- JSONP: callbacks must be empty, a JS identifier, or dotted identifiers; invalid returns 400 wrapping
  `ErrInvalidJSONPCallback`. JSONP adds `nosniff` and wraps the writer for custom `JSONSerializer` (use
  `echo.UnwrapResponse`). Since v5.5.0, status/headers/prefix wait for the serializer's first write or flush so early
  errors reach `HTTPErrorHandler`. Never use JSONP for authenticated/private data—use JSON + CORS.

## Errors and the central handler

```go
func newSimpleErrorHandler(logger *slog.Logger) echo.HTTPErrorHandler {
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
		if code < http.StatusInternalServerError {
			if he, ok := errors.AsType[*echo.HTTPError](err); ok && he.Message != "" {
				msg = he.Message
			}
		}
		_ = c.JSON(code, map[string]string{"error": msg})
	}
}
```

- `newSimpleErrorHandler` writes a minimal `{"error": msg}` body. APIs using the standard JSON envelope use
  `newErrorHandler` from `response-envelope.md`.
- `echo.NewHTTPError(code, safeMessage).Wrap(cause)` preserves causes for logs and `errors.Is`; `echo.StatusCode`
  resolves wrapped `HTTPStatusCoder` errors (0 means none).
- 404/405 are immutable sentinels implementing `HTTPStatusCoder`, not `*HTTPError`; asserting `*echo.HTTPError` makes
  them 500. The 405 path sets `Allow`.
- `DefaultHTTPErrorHandler(false)` hides wrapped/raw causes, clears representation headers, and handles HEAD, but
  returns explicit `HTTPError.Message` (`BindingError` marshals as `{field,message}`). It logs no cause (except rare
  write failures). Keep messages safe; replace 5xx text in custom handlers. Other errors are 500; 502/503 are upstream
  or deliberate; log 5xx once.
- RFC 9457: `ProblemDetailsHTTPErrorHandler(false)` sends `application/problem+json`; use
  `*echo.ProblemError`/`ProblemErrorer`. `false` hides wrapped/raw causes but uses `HTTPError.Message` as `Detail`; keep
  messages safe. It does not log the error cause; wrap it. 404/405 sentinels use status text for `Title` with empty
  `Detail`. Pick one envelope per API.

## Cancellation and timeouts

- Define `const statusClientClosedRequest = 499` (not in `net/http`) for a client that left. `ContextTimeout(d)` applies
  a deadline; its default `ErrorHandler` rewrites `DeadlineExceeded` to 503. Override to preserve 504:

```go
// Partial: e is the router.
e.Use(middleware.ContextTimeoutWithConfig(middleware.ContextTimeoutConfig{
	Timeout:      5 * time.Second,
	ErrorHandler: func(c *echo.Context, err error) error { return err },
}))
```

- Map `context.Canceled` to 499 and `context.DeadlineExceeded` to 504 (wrap the cause, e.g.
  `NewHTTPError(504, "request timed out").Wrap(err)`); map only the request's own cancellation. 503 is deliberate
  unavailability. Pass `c.Request().Context()` downstream; do not register `ContextTimeout` globally on long-lived
  streams.

## Bad to good

```go
// Partial: Handler/svc; respondData/toResourceResponse app-owned.
// Bad: writes an error body and returns the error for a second response.
func (h *ResourceHandler) Show(c *echo.Context) error {
	resource, err := h.svc.Find(c.Request().Context(), c.Param("id"))
	if err != nil {
		_ = c.JSON(http.StatusNotFound, map[string]string{"error": err.Error()})
		return err // central handler writes again
	}
	return c.JSON(http.StatusOK, resource)
}
```

```go
// Partial: Handler/svc; respondData/toResourceResponse app-owned.
// Good: return the error; the central handler commits once with a safe message.
func (h *ResourceHandler) Show(c *echo.Context) error {
	resource, err := h.svc.Find(c.Request().Context(), c.Param("id"))
	if err != nil {
		return err // mapped by HTTPErrorHandler
	}
	return respondData(c, http.StatusOK, toResourceResponse(resource))
}
```

## Checklist

- [ ] One write per response; late errors are logged, not re-sent.
- [ ] HEAD, 204, and 304 paths write no body and are tested.
- [ ] 404/405 resolve via `StatusCode`; 5xx detail hidden and logged once.
- [ ] Custom handler clears representation headers and handles HEAD.
- [ ] 499/504/503 mapping is documented; `ContextTimeout` ErrorHandler matches; long-lived streams have a safe timeout
      policy.
- [ ] One error envelope per API; Problem Details or JSON, not both.

## Related references

- Read `response-envelope.md` for the JSON API envelope and pagination.
- Read `operations.md` for stream `WriteTimeout` semantics.

## Sources

- [Echo v5 response guide](https://echo.labstack.com/guide/response/)
- [Echo v5 error handling guide](https://echo.labstack.com/guide/error-handling/)
- [Context Timeout middleware](https://echo.labstack.com/middleware/context-timeout/)
- [Problem details handler](https://pkg.go.dev/github.com/labstack/echo/v5#ProblemDetailsHTTPErrorHandler)
- [Echo v5.5.0 echo.go source](https://github.com/labstack/echo/blob/v5.5.0/echo.go),
  [context.go](https://github.com/labstack/echo/blob/v5.5.0/context.go),
  [server.go](https://github.com/labstack/echo/blob/v5.5.0/server.go)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
