# Echo v5 requests

## Read this when

Handling inbound data: binding path, query, and body into DTOs, validation, JSON
decoding, form/multipart uploads, body limits, and 400/413/415. Response
writing is `responses-and-errors.md`; input policy is
`../go-baseline.md#trust-boundaries-and-input`.

**Version:** Go 1.27.x. Echo v5.4.7 (module `go 1.25.0`), verified from the tag
on 2026-11-26.

## Hard rules

- Bind once into a request DTO, separate from the domain struct.
- Bind order is path, query only for `GET`/`DELETE`/`HEAD`/`QUERY`, then body;
  later sources overwrite earlier ones. Headers are never bound by `Bind`.
- Return the bind error unchanged; it already carries 400, 413, or 415.
- An empty body (`ContentLength == 0`) leaves zero values; do not reject a zero
  value unless the DTO marks it required.
- Register one validator; only `ValidationErrors` become 400. Anything else,
  including a missing validator, is a 500.
- Bound every body with `middleware.BodyLimit` before binding, and set
  `FormParseMaxMemory` for multipart parsed through `MultipartForm` or
  `FormValues`.
- Never bind a business struct or one with fields the client must not set.
- Pass `c.Request().Context()` to validators and services.

## Binding order and APIs

`c.Bind(&dst)` calls `BindPathValues`, then query values, then `BindBody`:

```go
var req createOrderRequest
if err := c.Bind(&req); err != nil {
	return err // 400, 413, or 415
}
```

- Path values use the `param` tag. Query values use `query` and bind only for
  `GET`, `DELETE`, `HEAD`, and `QUERY`; for `POST`/`PUT`/`PATCH` a query
  parameter is ignored, so body and query cannot fight over a field.
- `BindBody` selects by the base media type before `;`: JSON, XML, form, or
  multipart. Headers are excluded; the single-source calls are
  `echo.BindPathValues`, `echo.BindQueryParams`, `echo.BindBody`, and
  `echo.BindHeaders` (tag `header`).
- Later sources overwrite earlier ones: a body field wins over a path or query
  value with the same destination, so do not reuse a name.

## DTOs and JSON decoding

```go
type createOrderRequest struct {
	Customer string   `json:"customer" validate:"required"`
	Items    []string `json:"items" validate:"required,min=1,dive,required"`
	DryRun   *bool    `json:"dry_run"`
}
```

- `json` and `xml` bind exported fields by name and honor tags; `query`, `param`,
  `form`, and `header` bind only tagged fields.
- A pointer (`*bool`, `*string`) distinguishes "absent" from the zero value.
  Time fields accept `format:"date"`, `format:"date-time"` (RFC3339), or a Go
  layout.
- The default serializer reads the whole body into memory and calls
  `json.Unmarshal`: unknown fields are ignored and trailing data is a 400. A
  custom `echo.JSONSerializer` can reject unknown fields; do not decode twice.
- JSON/XML bind the body; form/multipart bind fields and files; a file field is
  `*multipart.FileHeader` or `[]*multipart.FileHeader` with the `form` tag.

## Empty body and bind errors

| Input | Result |
| --- | --- |
| Empty body, `ContentLength == 0` | nil error; zero values; no 415 |
| Non-empty body, missing or unknown `Content-Type` | 415 |
| Malformed JSON/XML or a type mismatch | 400 |
| Body over `BodyLimit` | 413 |
| Unknown-length (`-1`) empty JSON body | 400 (empty body) |

- 415 follows the `ContentLength == 0` check: a bodyless `POST` with no
  `Content-Type` succeeds.
- `BodyLimit` returns `echo.ErrStatusRequestEntityTooLarge`; the bind path
  preserves a coder error, so returning `err` keeps 413 instead of turning it
  into 400.
- A `*echo.BindingError` embeds `*HTTPError`, carries the field name, and
  serializes the field and message. Keep the message client-safe; log the
  wrapped cause.

## Validation

```go
type validatorAdapter struct{ v *validator.Validate }

func (a validatorAdapter) Validate(i any) error { return a.v.Struct(i) }

func (a validatorAdapter) ValidateCtx(ctx context.Context, i any) error {
	return a.v.StructCtx(ctx, i)
}
```

- Set `e.Validator` once at startup; `c.Validate` returns
  `echo.ErrValidatorNotRegistered` when it is nil, which becomes a 500.
- `c.ValidateCtx` uses the request context when the validator implements
  `ValidateCtx(context.Context, any) error`; a handler always has a request.
- Validate after binding, including path and query DTOs.
- Map only `validator.ValidationErrors` to 400; return every other error:

```go
if err := c.ValidateCtx(&req); err != nil {
	var invalid validator.ValidationErrors
	if errors.As(err, &invalid) {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request").Wrap(err)
	}
	return err
}
```

- Never return raw validator errors; they expose field names.

## Body and upload limits

- `middleware.BodyLimit(limitBytes)` rejects a `Content-Length` over the limit
  before reading, then wraps the body so a chunked or lying request fails with
  413 once the limit is crossed.
- The default JSON serializer buffers the whole body, so `BodyLimit` is the only
  guard against unbounded memory. Register `BodyLimit` before the binder.
- `FormParseMaxMemory` is the multipart memory allowance; the default is 32 MB
  (`defaultMemory` in `context.go`). `Config.FormParseMaxMemory` overrides it
  only when greater than zero.
- Beyond that allowance the standard library spills multipart parts to temporary
  files. `c.MultipartForm` and `c.FormValues` pass the configured limit;
  `c.FormFile` delegates to `net/http`'s 32 MB default unless the form was
  already parsed, so call `c.MultipartForm()` (and `RemoveAll`) or use
  `BodyLimit` for a tighter bound. The HTTP server removes the files after the
  handler; direct `ServeHTTP` tests do not, so call `r.MultipartForm.RemoveAll()`
  when a test parses multipart itself.
- `FormParseMaxMemory` is not a per-file cap. Set `BodyLimit` for total size,
  then check `FileHeader.Size` before opening:

```go
// Partial: maxUploadBytes is a configured cap.
fh, err := c.FormFile("file")
if err != nil {
	return err
}
if fh.Size > maxUploadBytes {
	return echo.ErrStatusRequestEntityTooLarge
}
src, err := fh.Open() // stream; do not ReadAll the whole upload
```

## Bad to good

| Do not write | Write |
| --- | --- |
| `c.Bind(&order)` into the domain type | A request DTO plus an explicit copy |
| `if err := c.Bind(&req); err != nil { return echo.ErrBadRequest }` | `return err` |
| `json.NewDecoder(...).Decode(&req)` after `Bind` | One bind per request |
| `c.QueryParam("id")` parsed by hand into an int | A DTO field with a `query` tag |
| `validator.New()` inside the handler | One registered `e.Validator` |
| Any validation error mapped to 400 | Only `ValidationErrors`; others 500 |
| `BodyLimit` after the binder | `BodyLimit` before the binder |

## Checklist

- [ ] One DTO per request; the domain type is not bound.
- [ ] Bind error returned unchanged; 400/413/415 covered by tests.
- [ ] Empty body and pointer fields have defined behavior.
- [ ] One validator registered; only `ValidationErrors` become 400.
- [ ] `BodyLimit`, form memory, and per-file size are all set.

## Sources

- [Echo v5 binding](https://echo.labstack.com/guide/binding/)
- [Body Limit middleware](https://echo.labstack.com/middleware/body-limit/)
- [Echo repository, tag v5.4.7](https://github.com/labstack/echo/tree/v5.4.7)
