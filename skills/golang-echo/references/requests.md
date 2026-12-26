# Echo v5 requests and validation

## Read this when

Handling inbound data: binding path/query/headers/body into DTOs, validation, JSON/XML/form/multipart decoding, generic
or fluent binders, body limits, and file uploads.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0, published 2026-12-12; module declares `go 1.25.0`).

## Hard rules

- Bind once into a request DTO separate from domain/DB structs; never bind a business entity or map sensitive fields
  later.
- `c.Bind` order is path, query, then body; headers only via `echo.BindHeaders` or a single-source binder.
- Return bind errors unchanged: 400 (malformed/type), 413 (limit), 415 (media type); never flatten or decode twice.
- Register one validator at startup; a missing validator is 500. Decide 400 (Echo examples) or 422 (semantic validation)
  for validation failures only.
- Put `middleware.BodyLimit` before binding, set `FormParseMaxMemory`, bound per-file size, and stream uploads. Pass
  `c.Request().Context()` downstream.

## Binding order and APIs

`c.Bind(&dst)` calls `BindPathValues`, then query values for methods with bodyless semantics (`GET`, `DELETE`, `HEAD`,
`QUERY`), then `BindBody`:

```go
// Partial: c is the handler context.
var req createResourceRequest
if err := c.Bind(&req); err != nil {
	return err // preserves 400, 413, or 415
}
```

- Path uses `param`, query `query`, form `form`, header `header` (explicit tags required); JSON/XML honor `json`/`xml`
  and fall back to exported field names.
- Each step can override earlier bound values: a body value can win over a path or query value with the same
  destination. Do not reuse names across sources.
- Headers are excluded from `c.Bind`. The single-source functions are `echo.BindPathValues`, `echo.BindQueryParams`,
  `echo.BindBody`, and `echo.BindHeaders`.
- In Echo v5.5.0 `BindBody` matches media types case-insensitively; nil embedded pointers are allocated during binding
  (embedded scalar pointers no longer panic); map destinations support only `string`, `[]string`, or `any` values
  (others return 400 on path/query/header/form binding).
- Repeated query/param/form/header values bind to slice fields. A pointer DTO field (`*bool`, `*string`) distinguishes
  absent from zero.
- Struct fields honor `BindUnmarshaler.UnmarshalParam(string) error` and `encoding.TextUnmarshaler`; generic
  `ParseValue`/`ValueBinder` also support `json.Unmarshaler`. A custom `Binder` implements
  `Bind(c *echo.Context, target any) error`; set `e.Binder` once at startup.

## DTOs, JSON, and mass assignment

```go
type createResourceRequest struct {
	Name   string   `json:"name" validate:"required"`
	Tags   []string `json:"tags" validate:"required,min=1,dive,required"`
	DryRun *bool    `json:"dry_run"`
}
```

- Keep input/output DTOs separate; expose only allowed fields, never secrets.
- Empty body (`ContentLength == 0`) leaves zero values and nil error; non-empty missing/unknown `Content-Type` is 415;
  malformed JSON/XML or type mismatch is 400; over limit is 413. Unknown-length (`-1`) empty JSON body is 400.
- Default JSON serializer buffers and calls `json.Unmarshal`: unknown fields are ignored, trailing data is 400. A custom
  `echo.JSONSerializer` can reject unknown fields; never decode twice. Multipart binds fields and file headers
  (`*multipart.FileHeader`, `[]multipart.FileHeader`, `[]*multipart.FileHeader`) with `form` tags.

## Validation contract

```go
type validatorAdapter struct{ v *validator.Validate }

func newValidator() *validator.Validate {
	v := validator.New()
	v.RegisterTagNameFunc(func(f reflect.StructField) string {
		name, _, _ := strings.Cut(f.Tag.Get("json"), ",")
		if name == "" || name == "-" {
			return f.Name
		}
		return name
	})
	return v
}

func (a validatorAdapter) Validate(i any) error { return a.v.Struct(i) }

func (a validatorAdapter) ValidateCtx(ctx context.Context, i any) error {
	return a.v.StructCtx(ctx, i)
}
```

- Register once: `e.Validator = validatorAdapter{v: newValidator()}`. `newValidator` maps JSON tags so field errors use
  API names, not Go names. `c.ValidateCtx(&req)` uses the request context when the adapter implements
  `ValidateCtx(context.Context, any) error`; otherwise it calls `Validate`.
- Choose 400 (Echo examples) or 422 (semantic validation) per contract; map field errors to a stable client-safe shape
  in one place (`response-envelope.md`).
- Return non-validation errors unchanged; only validation errors map as validation failures. Missing validator is
  `echo.ErrValidatorNotRegistered` (500). Map validation once in the central `HTTPErrorHandler`:

```go
// Partial: c is the handler context and req is the bound DTO.
if err := c.ValidateCtx(&req); err != nil {
	return err
}

// In the central HTTPErrorHandler, classify before writing the response:
if _, ok := errors.AsType[validator.ValidationErrors](err); ok {
	err = echo.NewHTTPError(http.StatusUnprocessableEntity, "validation failed").Wrap(err)
}
```

## Generic and fluent binders

```go
// Partial: c is the handler context.
id, err := echo.PathParam[int64](c, "id")
if err != nil {
	return echo.NewHTTPError(http.StatusBadRequest, "invalid id")
}
```

- Scalar generics support bool, string, numbers, `time.Duration`, `time.Time`, and custom unmarshalers; conversion
  errors map client-safely and binding failures are `*echo.BindingError` (map field details in the central handler).
  Repeated values use plural helpers (`QueryParams[T]`, `FormValues[T]`, `ParseValues[T]`), not slice-as-scalar `T`.
- For single-source multi-field parsing use `QueryParamsBinder(c)`, `PathValuesBinder(c)`, or `FormFieldBinder(c)`:

```go
// Partial: c is the handler context.
var opts struct {
	IDs    []int64
	Active bool
}
if err := echo.QueryParamsBinder(c).
	Int64s("id", &opts.IDs).
	Bool("active", &opts.Active).
	BindError(); err != nil { // BindErrors() for all; FailFast(false) continues
	return echo.NewHTTPError(http.StatusBadRequest, "invalid query")
}
```

- Optional methods leave missing values; `Must*` error when absent; plural methods collect repeats; `BindWithDelimiter`
  splits one value.

## Limits and uploads

- `middleware.BodyLimit(limitBytes)` rejects oversized `Content-Length` early and wraps reads so chunked/lying requests
  fail with 413 when crossed; it takes bytes in v5 and must run before binding (default JSON buffers the body).
- `FormParseMaxMemory` is the multipart memory allowance (default 32 MB; `Config.FormParseMaxMemory` overrides when >
  0); net/http spills parts beyond it to temporary files, so it is not a per-file cap.
- `c.MultipartForm()`/`FormValues()` pass the configured memory limit; `c.FormFile` calls net/http `Request.FormFile`,
  closes the opened file, and returns the header (32 MB default unless already parsed). Parse once and call
  `r.MultipartForm.RemoveAll()` in direct tests (the server cleans up after handlers). Check `FileHeader.Size` and
  stream with `fh.Open()`, never `ReadAll`:

```go
// Partial: c is the handler context and maxUploadBytes is a configured cap.
fh, err := c.FormFile("file")
if err != nil {
	return err
}
if fh.Size > maxUploadBytes {
	return echo.ErrStatusRequestEntityTooLarge
}
src, err := fh.Open()
if err != nil {
	return err
}
defer func() { _ = src.Close() }() // stream from src; do not ReadAll
```

- Return 413 for per-file overage; validate content type separately; never trust filenames for storage paths.

## Bad to good

```go
// Bad (partial): binds a domain model and validates with a new validator.
func (h *ResourceHandler) Create(c *echo.Context) error {
	var model Resource
	if err := c.Bind(&model); err != nil {
		return echo.ErrBadRequest
	}
	if err := validator.New().Struct(model); err != nil {
		return echo.ErrBadRequest
	}
	return h.svc.Save(c.Request().Context(), model)
}
```

```go
// Good (partial): bind a request DTO, validate via the registered validator.
func (h *ResourceHandler) Create(c *echo.Context) error {
	var req createResourceRequest
	if err := c.Bind(&req); err != nil {
		return err
	}
	if err := c.ValidateCtx(&req); err != nil {
		return err
	}
	return h.createResource(c, req)
}
```

## Checklist

- [ ] One DTO per request; input/domain/output separated; mass assignment prevented.
- [ ] Bind errors returned unchanged; 400/413/415 covered by tests.
- [ ] Empty body, pointer fields, repeated values, and map/embedded cases are defined.
- [ ] One validator registered; 400 vs 422 contract documented and tested.
- [ ] `BodyLimit`, `FormParseMaxMemory`, per-file cap, and cleanup/streaming are set and tested.

## Related references

- Read `response-envelope.md` for the validation error shape.

## Sources

- [Echo v5 binding guide](https://echo.labstack.com/guide/binding/)
- [Echo v5 request guide](https://echo.labstack.com/guide/request/)
- [Echo v5 body limit middleware](https://echo.labstack.com/middleware/body-limit/)
- [Echo v5.5.0 source bind.go/binder.go](https://github.com/labstack/echo/tree/v5.5.0)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
