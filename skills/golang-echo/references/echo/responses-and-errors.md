# Echo v5 responses and errors

## Read this when

Writing responses or mapping failures: helpers, HEAD/204/304, hooks,
streaming/SSE, `HTTPError`, cancellation, or problem details. Taxonomy is
`../go-baseline.md#errors`.

**Version:** Go 1.27.x. Echo v5.4.7 (module `go 1.25.0`), verified from the tag
on 2026-11-26.

## Hard rules

- Write once. After the first final `WriteHeader` the status is committed; check
  `Committed` before writing an error.
- Return errors; one `HTTPErrorHandler` owns the mapping.
- Status comes from `echo.StatusCode(err)`, default 500; never type-assert
  `*echo.HTTPError` for 404/405.
- HEAD, 204, and 304 have no body: use `c.NoContent`, and add a HEAD branch to a
  custom error handler.
- Hide 5xx detail from the client; log the cause once with the request ID.
- A canceled request is 499, a deadline 504; do not let `ContextTimeout` rewrite
  504 to 503.
- `Before` runs before the first commit; `After` after each `Write`; neither may
  write.

## Response helpers

- `c.JSON` sets `Content-Type`, encodes, and commits; `c.JSONBlob` writes bytes;
  `c.String`/`c.HTML`/`c.XML` are text helpers.
- `c.Blob` sends bytes; `c.Stream` copies a reader after writing the header.
- `c.File` and `c.FileFS` use `http.ServeContent` (Range, conditional
  requests, type sniffing); `Attachment` and `Inline` set `Content-Disposition`
  and escape the filename.
- `c.NoContent` writes only the status; `c.Redirect` accepts only 300–308 and
  otherwise returns `ErrInvalidRedirectCode`, which the default handler maps to
  500.
- Stream large payloads; `JSON` buffers, and a committed header cannot be
  repaired.

## HEAD and no-body responses

- `AutoHandleHEAD` is off by default: HEAD on a GET-only route returns 405 with
  `Allow`. Register `e.HEAD` explicitly where needed.
- With `AutoHandleHEAD` on, the GET handler runs in full and only the body is
  suppressed; headers and `Content-Length` are preserved. Side effects, quota,
  and cost also run, so enable it only for safe, cheap GETs.
- `Any` is not wrapped for HEAD; HEAD on an `Any` route runs that handler.
- Use `NoContent` for HEAD, 204, and 304. A recorder keeps a HEAD body even
  though a real server drops it, so the handler must write none.
- A 304 follows an ETag or modification-time check and carries no body.

## Hooks and the committed check

- `Response.Before` callbacks run once, inside the first final `WriteHeader`; 1xx
  statuses do not commit and do not run them.
- `Response.After` runs after every `Write`; `NoContent` writes no bytes, so it
  may never run. Use `Before` for headers and the error handler for metrics.
- Hooks clear on `Reset`; register them per request, never on a shared context.

## Streaming and SSE

- `c.Stream` copies with `io.Copy` and does not flush per chunk; SSE writes the
  header, loops, and flushes with `http.NewResponseController`.
- A global `ContextTimeout` cancels a long stream; use a per-route timeout, and
  leave the server write timeout unset (`operations.md#startup-and-startconfig`).
- Stop on `c.Request().Context()`, send heartbeats, and treat a write error as
  terminal: the response is committed. Set `text/event-stream`,
  `Cache-Control: no-cache`, and `200` first.

```go
// Partial: events is the application's event channel.
rc := http.NewResponseController(c.Response())
for {
	select {
	case <-c.Request().Context().Done():
		return nil
	case event := <-events:
		if _, err := fmt.Fprintf(c.Response(), "data: %s\n\n", event); err != nil {
			return nil
		}
		if err := rc.Flush(); err != nil {
			return err
		}
	}
}
```

## Errors and status mapping

```go
func newErrorHandler() echo.HTTPErrorHandler {
	return func(c *echo.Context, err error) {
		resp, uErr := echo.UnwrapResponse(c.Response())
		if uErr == nil && resp.Committed {
			return
		}
		code := echo.StatusCode(err)
		if code == 0 {
			code = 500
		}
		if code >= 500 {
			c.Logger().Error("request failed", "status", code, "error", err)
		}
		if c.Request().Method == http.MethodHead {
			_ = c.NoContent(code)
			return
		}
		msg := http.StatusText(code)
		var he *echo.HTTPError
		if errors.As(err, &he) && he.Message != "" {
			msg = he.Message
		}
		_ = c.JSON(code, map[string]string{"error": msg})
	}
}
```

- `echo.NewHTTPError(code, message)` takes a client-safe string; `.Wrap(cause)`
  keeps the cause for logs and `errors.Is`.
- `echo.StatusCode` uses `errors.As` on `HTTPStatusCoder`, sees wrapped errors,
  and returns 0 when none is attached. Use `errors.As` on `*HTTPError` for
  `Message`.
- 404/405 are sentinels implementing `HTTPStatusCoder`, not `*HTTPError`; a type
  assertion makes them 500. The 405 path sets `Allow`.
- `DefaultHTTPErrorHandler(false)` hides 5xx detail and has a HEAD branch, but it
  does not log; wrap it.
- Unknown errors are 500; 502/503 are upstream or deliberate; other statuses
  keep their meaning.

## Cancellation and timeouts

- `499` is not in `net/http`; define `const statusClientClosedRequest = 499`.
  It marks a client that left, not a server fault.
- `ContextTimeout` rewrites `context.DeadlineExceeded` to 503 by default, so a
  handler-built 504 carrying that cause becomes 503. Override its `ErrorHandler`
  to return the error unchanged.
- Then map `context.Canceled` to 499 and `context.DeadlineExceeded` to 504,
  wrapping the cause, for example
  `echo.NewHTTPError(http.StatusGatewayTimeout, "request timed out").Wrap(err)`.
- Map only the request's cancellation; a 503 means deliberate unavailability,
  not one slow request.

## Problem details

- `echo.ProblemDetailsHTTPErrorHandler(false)` is the v5 RFC 9457 handler:
  `application/problem+json`, with empty `Type`, `Title`, and `Status` defaulted
  to `about:blank`, the status text, and 500.
- Return `*echo.ProblemError` (`Type`, `Title`, `Status`, `Detail`, `Instance`)
  or implement `ProblemErrorer` for a domain type; 404/405 sentinels become a
  problem with the status text.
- The built-in handler does not log, so wrap it: log 5xx, then delegate. Do not
  add a second response write.
- Pick one envelope per API; do not mix problem details with a custom
  `{"error": ...}` shape. `exposeError` adds the cause to the body, so leave it
  false in production.

## Bad to good

| Do not write | Write |
| --- | --- |
| `c.JSON(200, v)` then another write in middleware | One commit, guarded by `Committed` |
| `err.(*echo.HTTPError)` for status | `echo.StatusCode(err)` or `errors.As` |
| `echo.NewHTTPError(500, err.Error())` | A safe message plus `.Wrap(err)` |
| `http.Error` after a partial JSON write | Return the error; the handler checks `Committed` |
| `c.JSON(204, v)` | `c.NoContent(http.StatusNoContent)` |
| A deadline mapped to 500 | 504, with `ContextTimeout` overridden |

## Checklist

- [ ] One write per response; late errors are logged, not re-sent.
- [ ] HEAD, 204, and 304 paths write no body and are tested.
- [ ] 404/405 go through `StatusCode`; 5xx detail is hidden and logged.
- [ ] `ContextTimeout` preserves 499/504; 503 is deliberate.

## Sources

- [Echo v5 response](https://echo.labstack.com/guide/response/)
- [Error handling](https://echo.labstack.com/guide/error-handling/)
- [Problem details handler](https://pkg.go.dev/github.com/labstack/echo/v5#ProblemDetailsHTTPErrorHandler)
