# Responses, errors, and templates: Echo v4 to v5.5

## Read this when

Applying or reviewing Echo `echo-v4-to-v5` changes for HTTP errors and status resolution, central error handlers,
response helpers and commit state, streaming/JSONP, Problem Details, and renderers/templates. Read with `coverage.md`,
`index.md`, and the shared workflow.

**Version:** Hop `echo-v4-to-v5`; source Echo v4.16.6 (source-only, retrieved 2026-12-26) → destination Go 1.27.x + Echo
**v5.5.0** (published 2026-12-12; module `go 1.25.0`; retrieved 2026-12-26). Re-verify the latest stable v5.5.x; exclude
pre-releases. Standalone.

## Hard rules

- Go 1.27.x is a precondition; never combine Go migration with this hop. Echo v4 is source-only (inventory pin v4.16.6);
  destination is Echo v5.5.0.
- Write one error contract: return errors to one central `HTTPErrorHandler`; resolve status through
  `echo.StatusCode`/`HTTPStatusCoder`, never by type-asserting `*echo.HTTPError` for router 404/405 sentinels.
- Write once: check committed state with `echo.UnwrapResponse(c.Response())`; clear stale representation headers in
  custom error handlers; handle HEAD without a body.
- Echo v4 code appears only in `Before`/removal data. Current v5.5.0 API depth is in `golang-echo`; Go rules are in
  `golang`; link by name, do not copy.

## Errors and the central handler

- **HTTPError surface.** v4 variadic `NewHTTPError(code int, message ...interface{})`, `SetInternal`, and `WithInternal`
  are removed. v5 uses `HTTPError{Code int, Message string}`, `NewHTTPError(code int, message string)`,
  `Wrap(err) error`, `StatusCode()`, and `Unwrap()`. Grep old constructors/methods and update callers.
- **Status sentinels.** v4 `ErrNotFound` and similar values were `*HTTPError`; v5 sends unexported sentinels
  implementing `HTTPStatusCoder` (not `*HTTPError`). Use `echo.StatusCode(err)` (returns 0 when none);
  `ErrStatusRequestEntityTooLarge`, `ErrUnsupportedMediaType`, and other sentinels remain. Replace `*echo.HTTPError`
  assertions in handlers/tests.
- **Handler signature and factory.** v4 `HTTPErrorHandler func(err error, c Context)` becomes
  `func(c *echo.Context, err error)`; the v4 `(*Echo).DefaultHTTPErrorHandler` method is removed in favor of top-level
  `DefaultHTTPErrorHandler(exposeError bool)`. `ErrValidatorNotRegistered` is added. Update custom handlers and tests.
- **Commit state and headers.** `c.Response()` returns `http.ResponseWriter`; obtain `*echo.Response`/`Committed` with
  `echo.UnwrapResponse`. v5.4.7 adds 1xx (except 101) pass-through, `Flush` commit behavior, and representation-header
  cleanup in built-in handlers; custom handlers must clear `Content-Encoding`/`Content-Length`/`Content-Disposition`
  themselves. v5.5.0 prevents `Before` re-entry when `Flush` runs from a `Before` callback. Test 1xx, flush, HEAD, and
  error-header behavior.

## Responses, JSON, streaming, and Problem Details

- **Helpers and files.** v4.16.6 `File` already resolves through `Echo.Filesystem` and `Attachment`/`Inline` escape
  filenames; v5 exposes public `Context.FileFS(file, fs.FS)`. Keep streaming for large payloads; `JSON` buffers before
  writing. `Response` hooks clear on `Context.Reset`; register per request.
- **JSON and streaming completion.** v5.0.1 stops sending status before JSON serialization completes; v5.1.1 avoids
  response unwrapping. v5.5.0 `Context.Stream` writes status on first write so pre-chunk read errors reach the error
  handler, restores/deletes `Content-Type` on pre-write error, and turns a reader that flushes `c.Response()` into 200;
  custom `JSONSerializer` receives a wrapped writer during JSONP (use `echo.UnwrapResponse`).
- **JSONP.** v4.16.0+ and v5.4.0 validate callbacks (empty, JS identifier, or dotted identifiers), add `nosniff`, and
  return 400 wrapping `ErrInvalidJSONPCallback`; never use JSONP for authenticated/private data. Test invalid callbacks,
  headers, and custom-serializer behavior.
- **Problem Details (optional).** v5 adds `ProblemDetailsHTTPErrorHandler(exposeError bool)`, `ProblemError`, and
  `ProblemErrorer` (`application/problem+json`). Adopt only when the API contract wants RFC 9457; keep one error
  envelope per API and verify response details against v5.5.0 source/docs.
- **Status helpers (optional).** v5.0.4 adds `echo.StatusCode` and `ResolveResponseStatus`; `StatusCode` resolves
  `HTTPStatusCoder` and returns 0 when none. Adopt in logging/middleware/error mapping; unit-test mapping.

## Renderers and templates

- **Renderer interface.** v4 `Renderer.Render(io.Writer, string, interface{}, Context) error` becomes
  `Render(c *Context, w io.Writer, templateName string, data any) error`; `TemplateRenderer` follows the same interface.
  `c.Render` buffers output and returns `ErrRendererNotRegistered` when no renderer is registered. Update custom
  renderers, template helpers, and handler tests.
- **Template safety.** Use `html/template` for HTML, precompile at startup, keep names allowlisted, and return render
  errors to the central handler. With the Go 1.27.x target, pass `c.Request().Context()` through handlers and tests as
  appropriate; do not copy core template guidance here beyond the migration boundary.

## Before and after

Before: v4 source-only (never recommend). After: destination Go 1.27.x + Echo v5.5.0.

```go
// Partial: echo, http, and app wiring are supplied.
// Before (v4 source-only; do not use): error-first handler and variadic NewHTTPError.
func configure(e *echo.Echo) {
	e.HTTPErrorHandler = func(err error, c echo.Context) {
		_ = c.JSON(http.StatusInternalServerError, map[string]string{
			"error": echo.NewHTTPError(http.StatusNotFound, "not found").Error(),
		})
	}
}
```

```go
// Partial: echo, http, and app wiring are supplied.
// After (Go 1.27.x + Echo v5.5.0): context-first handler; StatusCode resolves sentinels.
func configure(e *echo.Echo) {
	e.HTTPErrorHandler = func(c *echo.Context, err error) {
		if resp, uErr := echo.UnwrapResponse(c.Response()); uErr == nil && resp.Committed {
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
		_ = c.JSON(code, map[string]string{"error": http.StatusText(code)})
	}
}
```

## Checklist

- [ ] `HTTPError` constructor/fields/`Wrap`/`StatusCode`/`Unwrap` updated; `SetInternal`/`WithInternal`/variadic
      `NewHTTPError` removed; no `*HTTPError` assertions for sentinels.
- [ ] Error handler signature/order and `DefaultHTTPErrorHandler(exposeError)` updated; HEAD/committed/header-clear
      behavior tested; v5.4.7/v5.5.0 flush/1xx behavior reviewed.
- [ ] JSON/stream/JSONP/Serializer behavior tested; JSONP callback validation/private-data audit done; Problem Details
      and `StatusCode`/`ResolveResponseStatus` optional decisions recorded with source verification.
- [ ] `Renderer.Render` signature updated; templates compile/test; renderer errors and missing-renderer behavior tested.
- [ ] `FileFS`/file escaping optional adoption reviewed; `Response` hooks per-request; no v4 response APIs in active
      code.

## Related references

- Read `coverage.md` for the RESP rows 21–32, classes, and verification methods.
- Read `index.md` for the hop boundary and the other Echo migration leaves.

## Sources

- [Echo v4.16.6 release](https://github.com/labstack/echo/releases/tag/v4.16.6),
  [source](https://github.com/labstack/echo/tree/v4.16.6),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v4.16.6/CHANGELOG.md)
- [Echo v5.5.0 release](https://github.com/labstack/echo/releases/tag/v5.5.0),
  [source](https://github.com/labstack/echo/tree/v5.5.0),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md),
  [API changes](https://raw.githubusercontent.com/labstack/echo/v5.5.0/API_CHANGES_V5.md)
- [Echo v5 package](https://pkg.go.dev/github.com/labstack/echo/v5@v5.5.0),
  [security advisories](https://api.github.com/repos/labstack/echo/security-advisories)
- Pins retrieved 2026-12-26; re-verify before executing.
