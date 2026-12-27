# Requests and binding: Echo v4 to v5.5

## Read this when

Applying or reviewing Echo `echo-v4-to-v5` changes for binders, generic and fluent parameter binders, `BindingError`,
binding behavior, `BodyLimit`/multipart limits, uploads, and validation. Read with `coverage.md`, `index.md`, and the
shared workflow.

**Version:** Hop `echo-v4-to-v5`; source Echo v4.16.6 (source-only, retrieved 2026-12-26) → destination Go 1.27.x + Echo
**v5.5.0** (published 2026-12-12; module `go 1.25.0`; retrieved 2026-12-26). Re-verify the latest stable v5.5.x; exclude
pre-releases. Standalone.

## Hard rules

- Go 1.27.x is a precondition; never combine Go migration with this hop. Echo v4 is source-only (inventory pin v4.16.6);
  destination is Echo v5.5.0.
- Bind once into a request DTO separate from domain/DB entities; return bind errors unchanged (400/413/415) and do not
  decode the body twice.
- Keep `BodyLimit` before binding, set `FormParseMaxMemory` when needed, bound uploads, and keep path-unescaping options
  off. Echo v5.5.0 binding hardening is the destination behavior; never reintroduce v4 panic/skip semantics.
- Current v5.5.0 binding depth is in `golang-echo`; Go-level rules are in `golang`; link by name, do not copy.

## Binder interface and errors

- `Binder.Bind` changes from `Bind(i interface{}, c Context) error` to `Bind(c *Context, target any) error`; update
  `DefaultBinder` calls and any custom binder. `NewBindingError` arguments/fields changed to produce `BindingError` with
  `Field`, embedded `*HTTPError`, and `Values`; v5.2.0 conversion errors include the field name (#2629/#3005), and
  `BindingError` marshals to structured JSON (#2771/#3004, `field`/`message`). Update error-shape tests.
- v5 removes the v4 `DefaultBinder` methods `BindBody`, `BindHeaders`, `BindPathParams`, and `BindQueryParams` and
  exposes top-level `echo.BindBody`, `echo.BindHeaders`, `echo.BindPathValues`, and `echo.BindQueryParams`. Default
  `c.Bind` order remains path → query (only `GET`/`DELETE`/`HEAD`/`QUERY`) → body; each step can override earlier bound
  values, so avoid reusing names across sources.
- v5.4.5 fixes `BindHeaders` panic on nil/empty header value slices. Test nil/empty headers, invalid values, type
  mismatch, over-limit bodies, and unsupported media types; expected client errors remain 400/413/415.

## Generic and fluent binders

- Package-level generic names changed: v4 `FormParam[T]`/`FormParamOr[T]`/`FormParams[T]`/`FormParamsOr[T]` become v5
  `FormValue[T]`/`FormValueOr[T]`/`FormValues[T]`/`FormValuesOr[T]`; `QueryParam*` and `PathParam*` helpers move to
  `*Context` parameters. **v4.16.6 `Context` has no `FormParam` method** — it already has `FormValue`/`FormParams`; only
  the package generic renamed.
- `PathParamsBinder` becomes `PathValuesBinder`; `QueryParamsBinder` and `FormFieldBinder` accept `*Context`. Check all
  fluent chains (`Int64s`, `Bool`, `BindError`, `BindErrors`, `FailFast`, `BindWithDelimiter`, `Must*`) and parameter
  parsing options such as `time.Time` layouts.
- Grep migration targets: `FormParam`, `FormParamOr`, `FormParams`, `PathParamsBinder`, `BindPathParams`, `BindBody`,
  `BindHeaders`, `BindQueryParams`, and any v4 binder values passed as `echo.Context`. Compile the rewritten binders and
  add table tests for missing, empty, repeated, and invalid values.

## Binding hardening and multipart limits

- **v5.4.7/v5.5.0 behavior:** media types match case-insensitively (`Application/JSON`); tagged nil embedded scalar
  pointers are allocated; unsupported map value types return 400 instead of skip/panic; named string map types no longer
  panic. Test embedded pointers, mixed-case media types, unsupported maps, and named string maps.
- **Multipart limits (optional adoption):** `Config.FormParseMaxMemory` defaults to `32 << 20` (32 MB) and
  `FormValues`/`MultipartForm` honor it; `FormFile` uses `http.Request.FormFile` (32 MB default unless already parsed).
  Configure only when uploads need a different threshold; keep per-file caps and streaming checks at the handler.
- Return 400 for malformed binding/type errors, 413 for body limits, and 415 for unsupported media types; never flatten
  bind errors. If `FormParseMaxMemory` is adopted, record the decision in the checkpoint.

## Validation

- `Validator.Validate(i any) error` remains the interface. v5 `Context.ValidateCtx` calls
  `ValidateCtx(context.Context, any) error` when the registered validator implements it, otherwise `Validate`. Missing
  validation returns `ErrValidatorNotRegistered` (500); implement a context-aware adapter if validation needs request
  cancellation/deadlines.
- Ready-validator adapters (for example go-playground/validator) remain application-owned. Choose 400 or 422 for
  validation failures per the API contract, map validation errors once in the central handler, and keep validation
  errors separate from infrastructure failures.
- Update handler tests for both `Validate` and `ValidateCtx` paths, missing validator behavior, and field-name mapping.

## Before and after

Before: v4 source-only (never recommend). After: destination Go 1.27.x + Echo v5.5.0.

```go
// Partial: echo import is supplied.
// Before (v4 source-only; do not use): Context value; generic FormParam.
func limit(c echo.Context) (int, error) {
	return echo.FormParam[int](c, "limit")
}
```

```go
// Partial: echo import is supplied.
// After (Go 1.27.x + Echo v5.5.0): *echo.Context; generic FormValue.
func limit(c *echo.Context) (int, error) {
	return echo.FormValue[int](c, "limit")
}
```

## Checklist

- [ ] Custom binders and `NewBindingError` call sites use v5 pointer `*Context` signatures and `BindingError` fields.
- [ ] Default Bind order, single-source bind helpers, nil/empty `BindHeaders`, and source-precedence tests pass.
- [ ] `FormParam*` → `FormValue*`, `PathParamsBinder` → `PathValuesBinder`, removed `DefaultBinder` methods → top-level
      bind helpers, and pointer `*Context` fluent binders compile; no v4 generic names remain outside `Before`/removal
      data.
- [ ] Binding hardening cases (media case, embedded pointers, map types, named strings) and 400/413/415 paths tested.
- [ ] Optional `FormParseMaxMemory`, multipart/upload limits, and validator adapter (`Validate`/`ValidateCtx`/missing
      validator) decisions and tests recorded.

## Related references

- Read `coverage.md` for the REQ rows 14–20, classes, and verification methods.
- Read `index.md` for the hop boundary and the other Echo migration leaves.

## Sources

- [Echo v4.16.6 release](https://github.com/labstack/echo/releases/tag/v4.16.6),
  [source](https://github.com/labstack/echo/tree/v4.16.6)
- [Echo v5.5.0 release](https://github.com/labstack/echo/releases/tag/v5.5.0),
  [source](https://github.com/labstack/echo/tree/v5.5.0),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md),
  [API changes](https://raw.githubusercontent.com/labstack/echo/v5.5.0/API_CHANGES_V5.md)
- [Echo v5 package](https://pkg.go.dev/github.com/labstack/echo/v5@v5.5.0)
- Pins retrieved 2026-12-26; re-verify before executing.
