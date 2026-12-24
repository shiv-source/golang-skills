# Echo v5 requests and validation

## Read this when

Handling inbound data: binding path/query/headers/body into DTOs, validation,
JSON/XML/form/multipart decoding, generic or fluent binders, body limits, and
file uploads.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0 on 2026-12-25;
module declares `go 1.25.0`).

## Hard rules

- Bind once into a request DTO separate from domain/DB structs. Never bind a
  business entity or map sensitive fields later; use an explicit mapping.
- `c.Bind` order is path, query, then body; headers are never included. Use
  single-source binders or `echo.BindHeaders` explicitly when a source must be
  isolated.
- Return bind errors unchanged: they carry 400 (malformed/type), 413 (limit),
  or 415 (media type). Do not flatten them to 400 or decode the body again.
- Register one validator at startup; a missing validator is a 500. Map only
  validation failures as validation errors; decide the API contract: 400 (Echo
  examples) or 422 (semantic validation convention) and apply it consistently.
- Put `middleware.BodyLimit` before binding, set `FormParseMaxMemory` for
  multipart, bound per-file size, and stream uploads.
- Pass `c.Request().Context()` to validators, services, and downstream calls.

## Binding order and APIs

`c.Bind(&dst)` calls `BindPathValues`, then query values for methods with
bodyless semantics (`GET`, `DELETE`, `HEAD`, `QUERY`), then `BindBody`:

```go
var req createOrderRequest
if err := c.Bind(&req); err != nil {
	return err // preserves 400, 413, or 415
}
```

- Path values use `param`, query uses `query`, form uses `form`, headers use
  `header`; those sources require explicit tags. JSON/XML honor `json`/`xml`
  tags and fall back to exported field names.
- Later sources overwrite earlier ones: a body field wins over a path or query
  field with the same destination. Do not reuse names across sources.
- Headers are excluded from `c.Bind`. The single-source functions are
  `echo.BindPathValues`, `echo.BindQueryParams`, `echo.BindBody`, and
  `echo.BindHeaders`.
- In Echo v5.5.0 `BindBody` matches media types case-insensitively (for
  example `Application/JSON` binds as JSON instead of 415). Nil embedded scalar
  pointers such as `*Identifier` with tags are allocated during binding; map
  values support only `string`, `[]string`, or `any` and other map types return
  a 400 bind error.
- Repeated query/param/form/header values bind to slice fields. A pointer DTO
  field (`*bool`, `*string`) distinguishes absent from zero.
- `BindUnmarshaler.UnmarshalParam(src string) error` customizes scalar binding;
  TextUnmarshaler/JSON unmarshalers are supported. A custom `Binder` implements
  `Bind(c *echo.Context, target any) error`; set `e.Binder` once at startup.

## DTOs, JSON, and mass assignment

```go
type createOrderRequest struct {
	Customer string   `json:"customer" validate:"required"`
	Items    []string `json:"items" validate:"required,min=1,dive,required"`
	DryRun   *bool    `json:"dry_run"`
}
```

- Keep input/output DTOs separate; expose only allowed fields, never passwords,
  tokens, or internal flags.
- Empty body (`ContentLength == 0`) leaves zero values and nil error; non-empty
  missing/unknown `Content-Type` is 415; malformed JSON/XML or type mismatch is
  400; over limit is 413. Unknown-length (`-1`) empty JSON body is 400.
- Default JSON serializer buffers and calls `json.Unmarshal`: unknown fields are
  ignored, trailing data is 400. A custom `echo.JSONSerializer` can reject
  unknown fields; never decode the body twice. Multipart binds fields and
  `*multipart.FileHeader`/`[]*multipart.FileHeader` with `form` tags.

## Validation contract

```go
type validatorAdapter struct{ v *validator.Validate }

func (a validatorAdapter) Validate(i any) error { return a.v.Struct(i) }

func (a validatorAdapter) ValidateCtx(ctx context.Context, i any) error {
	return a.v.StructCtx(ctx, i)
}
```

- Register once: `e.Validator = validatorAdapter{v: validator.New()}`.
  `c.ValidateCtx(&req)` uses the request context when the adapter implements
  `ValidateCtx(context.Context, any) error`; otherwise use `c.Validate`.
- Decide and document validation status: 400 is the default in Echo examples;
  422 is valid when the API contract distinguishes syntactic binding (400)
  from semantic validation. Both must map field errors to a stable client-safe
  shape in one place, never raw validator text.
- Return every non-validation error unchanged; only `validator.ValidationErrors`
  (or the project's validation error type) maps as validation failure. A
  missing validator is `echo.ErrValidatorNotRegistered` (500).
- Put validation mapping in the central `HTTPErrorHandler` (see
  `responses-and-errors.md`), not per handler. Example classification:

```go
if err := c.ValidateCtx(&req); err != nil {
	var invalid validator.ValidationErrors
	if errors.As(err, &invalid) {
		return echo.NewHTTPError(http.StatusUnprocessableEntity, "validation failed").Wrap(err)
	}
	return err
}
```

Use 400 instead of 422 in that line when the repository's contract uses 400.

## Generic and fluent binders

```go
id, err := echo.PathParam[int64](c, "id")
if err != nil {
	return echo.NewHTTPError(http.StatusBadRequest, "invalid id")
}
active, err := echo.QueryParam[bool](c, "active") // 400 on conversion failure
```

- Generics support bool, string, numbers, `time.Duration`, `time.Time`,
  slices, and custom unmarshalers; conversion failures map client-safely.
- For single-source multi-field parsing use `QueryParamsBinder(c)`,
  `PathValuesBinder(c)`, or `FormFieldBinder(c)`:

```go
var opts struct {
	IDs    []int64
	Active bool
}
err := echo.QueryParamsBinder(c).
	Int64s("id", &opts.IDs).
	Bool("active", &opts.Active).
	BindError() // BindErrors() for all; FailFast(false) to continue
```

- Optional methods (`Int64`, `String`, ...) leave missing values untouched;
  `Must*` methods error when absent; plural methods collect repeated values;
  `BindWithDelimiter` splits one value.

## Limits and uploads

- `middleware.BodyLimit(limitBytes)` rejects an oversized `Content-Length`
  before reading and wraps the body so chunked/lying requests fail with 413
  when crossed. It takes bytes in v5, and must run before binding. The default
  JSON serializer buffers the whole body, so this is the main memory guard.
- `FormParseMaxMemory` is the multipart memory allowance (default 32 MB in
  `context.go`; `Config.FormParseMaxMemory` overrides when greater than zero).
  Beyond it, net/http spills parts to temporary files; it is not a per-file
  cap.
- `c.MultipartForm()`/`FormValues()` pass the configured memory limit;
  `FormFile` uses net/http's default unless already parsed. Parse once and call
  `r.MultipartForm.RemoveAll()` when tests parse directly (the server cleans up
  after handlers). Check `FileHeader.Size` and stream with `fh.Open()`; never
  `ReadAll` an upload:

```go
// Partial: maxUploadBytes is a configured cap.
fh, err := c.FormFile("file")
if err != nil {
	return err
}
if fh.Size > maxUploadBytes {
	return echo.ErrStatusRequestEntityTooLarge
}
src, err := fh.Open() // defer Close; stream from src
```

- Return a 413 for per-file overage consistent with `BodyLimit`; validate
  content type/extension separately and never trust filenames for storage paths.

## Bad to good

| Do not write | Write |
| --- | --- |
| `c.Bind(&order)` into a DB/domain model | Request DTO + explicit field mapping |
| `if err := c.Bind(&req); err != nil { return echo.ErrBadRequest }` | `return err` to preserve 400/413/415 |
| `json.NewDecoder(r.Body).Decode(&req)` after `Bind` | One bind per request |
| `c.QueryParam("id")` + manual `strconv` everywhere | Typed DTO or `echo.QueryParam[T]` |
| `validator.New()` per request | One `e.Validator` registered at startup |
| Mapping every validation error to 400 without a contract | Document 400 or 422; only validation failures use it |
| `BodyLimit` after binding or unbounded uploads | `BodyLimit` before bind; memory + per-file caps; stream |
| `ReadAll(fh)` / trusting the upload filename | Stream `fh.Open()`; generate safe storage names |

## Checklist

- [ ] One DTO per request; input/domain/output separated; mass assignment
      prevented.
- [ ] Bind errors returned unchanged; 400/413/415 covered by tests.
- [ ] Empty body, pointer fields, repeated values, and map/embedded cases
      are defined.
- [ ] One validator registered; 400 vs 422 contract documented and tested.
- [ ] `BodyLimit`, `FormParseMaxMemory`, per-file cap, and cleanup/streaming
      are set and tested.

## Sources

- [Echo v5 binding guide](https://echo.labstack.com/guide/binding/)
- [Echo v5 request guide](https://echo.labstack.com/guide/request/)
- [Echo v5 body limit middleware](https://echo.labstack.com/middleware/body-limit/)
- [Echo v5.5.0 source bind.go/binder.go](https://github.com/labstack/echo/tree/v5.5.0)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
