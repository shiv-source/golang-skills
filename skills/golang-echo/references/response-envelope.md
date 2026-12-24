# Echo v5 JSON response envelope

## Read this when

Defining or reviewing JSON success/error shapes, request metadata, page/offset
pagination, or the single writer for `data`, `meta`, and `error`.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0 on 2026-12-25;
module declares `go 1.25.0`).

## Hard rules

- One JSON envelope: success `{"data": ..., "meta": {...}}`, errors
  `{"error": {...}, "meta": {...}}` with no `data`; choose this or RFC 9457
  Problem Details, never both (`responses-and-errors.md`).
- HTTP status is authoritative (no `success` bool/duplicated status). `meta` has
  `request_id` + list-only `pagination`; 204/304/HEAD/files/streams/HTML stay
  outside; 201 returns `data` + `Location`.
- One writer: responders for success, central `HTTPErrorHandler` for errors; no
  direct `c.JSON` or error bodies in middleware.
- Page/offset: `page` default 1, `per_page` default 20 max 100; missing/empty use
  defaults, invalid return 400 (never clamp); bound offset before SQL.
- `total_pages` ceiling division (`0` empty); past-end 200 `data: []` with real
  totals; empty lists `[]`; hide 5xx causes, log once with request ID.

## Shapes

Single (200/201):

```json
{"data": {"id": "r_123", "name": "Sample"}, "meta": {"request_id": "01J..."}}
```

List (`?page=2&per_page=20`):

```json
{"data": [{"id": "r_123", "name": "Sample"}],
 "meta": {"request_id": "01J...", "pagination": {
   "page": 2, "per_page": 20, "total_items": 145, "total_pages": 8}}}
```

Error (422; `details` optional):

```json
{"error": {"code": "validation_failed", "message": "Request validation failed.",
  "details": [{"field": "name", "code": "required", "message": "Name is required."}]},
 "meta": {"request_id": "01J..."}}
```

- `error.code` is stable snake_case; `message` is safe; `details` lists safe
  field errors (`validation_failed` for 400/422). `meta.request_id` copies the
  RequestID response header (`middleware.md`); `pagination` is list-only.

## Go types and writers

```go
// Partial: shared types.
type Envelope[T any] struct {
	Data T    `json:"data"`
	Meta Meta `json:"meta"`
}

type Meta struct {
	RequestID  string      `json:"request_id,omitempty"`
	Pagination *Pagination `json:"pagination,omitempty"`
}

type Pagination struct {
	Page       int `json:"page"`
	PerPage    int `json:"per_page"`
	TotalItems int `json:"total_items"`
	TotalPages int `json:"total_pages"`
}

type ErrorEnvelope struct {
	Error ErrorBody `json:"error"`
	Meta  Meta      `json:"meta"`
}

type ErrorBody struct {
	Code    string        `json:"code"`
	Message string        `json:"message"`
	Details []FieldDetail `json:"details,omitempty"`
}

type FieldDetail struct {
	Field   string `json:"field"`
	Code    string `json:"code"`
	Message string `json:"message"`
}
```

```go
// Partial.
func requestMeta(c *echo.Context) Meta {
	return Meta{RequestID: c.Response().Header().Get(echo.HeaderXRequestID)}
}

func respondData[T any](c *echo.Context, code int, data T) error {
	return c.JSON(code, Envelope[T]{Data: data, Meta: requestMeta(c)})
}

func respondList[T any](c *echo.Context, items []T, q PageQuery, total int) error {
	if items == nil {
		items = []T{}
	}
	meta := requestMeta(c)
	meta.Pagination = &Pagination{
		Page: q.Page, PerPage: q.PerPage,
		TotalItems: total, TotalPages: totalPages(total, q.PerPage),
	}
	return c.JSON(http.StatusOK, Envelope[[]T]{Data: items, Meta: meta})
}
```

- Separate types omit `data` on errors. Set `Location` before
  `respondData(c, http.StatusCreated, resource)`; DELETE uses `NoContent`.

## Page/offset pagination

```go
const (
	defaultPage, defaultPerPage = 1, 20
	maxPerPage, maxPage         = 100, 10_000
)

type PageQuery struct {
	Page    int
	PerPage int
}

// Partial.
func parsePageQuery(c *echo.Context) (PageQuery, error) {
	page, err := echo.QueryParamOr(c, "page", defaultPage)
	if err != nil || page < 1 || page > maxPage {
		return PageQuery{}, echo.NewHTTPError(http.StatusBadRequest, "invalid page").Wrap(err)
	}
	perPage, err := echo.QueryParamOr(c, "per_page", defaultPerPage)
	if err != nil || perPage < 1 || perPage > maxPerPage {
		return PageQuery{}, echo.NewHTTPError(http.StatusBadRequest, "invalid per_page").Wrap(err)
	}
	return PageQuery{Page: page, PerPage: perPage}, nil
}

func totalPages(totalItems, perPage int) int {
	if totalItems <= 0 {
		return 0
	}
	return 1 + (totalItems-1)/perPage
}
```

- Parse first; missing/empty use defaults. Bound
  `offset := (q.Page - 1) * q.PerPage` via `maxPage` (10,000 shown; tune) to
  prevent overflow/deep scans; parameterize `LIMIT`/`OFFSET` and share filters.
  Expensive counts or fast-changing data need another contract.

## Error handler and helpers

```go
// Partial: central envelope HTTPErrorHandler.
func newErrorHandler(logger *slog.Logger) echo.HTTPErrorHandler {
	return func(c *echo.Context, err error) {
		if resp, _ := echo.UnwrapResponse(c.Response()); resp != nil && resp.Committed {
			return
		}
		if _, ok := errors.AsType[validator.ValidationErrors](err); ok {
			err = echo.NewHTTPError(http.StatusUnprocessableEntity, "validation failed").Wrap(err)
		}
		status := echo.StatusCode(err)
		if status == 0 {
			status = http.StatusInternalServerError
		}
		h := c.Response().Header()
		h.Del(echo.HeaderContentEncoding)
		h.Del(echo.HeaderContentLength)
		h.Del(echo.HeaderContentDisposition)
		if status >= http.StatusInternalServerError {
			logger.Error("request failed", "status", status, "error", err,
				"path", c.Request().URL.Path,
				"request_id", c.Response().Header().Get(echo.HeaderXRequestID))
		}
		if c.Request().Method == http.MethodHead {
			_ = c.NoContent(status)
			return
		}
		body := ErrorBody{Code: errorCode(status), Message: safeMessage(status, err)}
		if details := validationDetails(err); len(details) > 0 {
			body.Code = "validation_failed"
			body.Details = details
		}
		_ = c.JSON(status, ErrorEnvelope{Error: body, Meta: requestMeta(c)})
	}
}

var errorCodeByStatus = map[int]string{
	http.StatusBadRequest: "bad_request", http.StatusUnauthorized: "unauthenticated",
	http.StatusForbidden: "forbidden", http.StatusNotFound: "not_found",
	http.StatusMethodNotAllowed: "method_not_allowed", http.StatusConflict: "conflict",
	http.StatusRequestEntityTooLarge: "payload_too_large",
	http.StatusUnprocessableEntity:   "validation_failed",
	http.StatusTooManyRequests:       "rate_limited",
}

func errorCode(status int) string {
	if code, ok := errorCodeByStatus[status]; ok {
		return code
	}
	if status >= http.StatusInternalServerError {
		return "internal_error"
	}
	return "request_failed"
}

func safeMessage(status int, err error) string {
	if status >= http.StatusInternalServerError {
		return http.StatusText(status)
	}
	if he, ok := errors.AsType[*echo.HTTPError](err); ok && he.Message != "" {
		return he.Message
	}
	return http.StatusText(status)
}

func validationDetails(err error) []FieldDetail {
	failures, ok := errors.AsType[validator.ValidationErrors](err)
	if !ok {
		return nil
	}
	details := make([]FieldDetail, 0, len(failures))
	for _, f := range failures {
		details = append(details, FieldDetail{
			Field: f.Field(), Code: f.Tag(), Message: "invalid value",
		})
	}
	return details
}
```

- `safeMessage` hides 5xx and uses `http.StatusText` for 404/405 sentinels;
  `validationDetails` maps validator errors via JSON-tag names (`requests.md`).

## Bad to good

```go
// Bad: raw JSON, bare array, unvalidated pagination.
func (h *ResourceHandler) List(c *echo.Context) error {
	items, _ := h.svc.List(c.Request().Context(), 0, 0)
	return c.JSON(http.StatusOK, items)
}
```

```go
// Good: validated page query, one responder, [] for empty lists.
func (h *ResourceHandler) List(c *echo.Context) error {
	q, err := parsePageQuery(c)
	if err != nil {
		return err
	}
	items, total, err := h.svc.List(c.Request().Context(), q.Page, q.PerPage)
	if err != nil {
		return err
	}
	return respondList(c, items, q, total)
}
```

## Checklist

- [ ] Success = `data` + `meta`; errors = `error` + `meta` without `data`;
      status authoritative; 5xx hidden/logged once.
- [ ] One responder + central error writer; no direct `c.JSON`; `Committed`/HEAD
      guards; `meta.request_id` matches header; `pagination` list-only.
- [ ] Tests cover defaults, `page=2`, `per_page=100`, invalid (400), empty
      (`data: []`, `total_pages: 0`), past-end 200 empty, totals, 201 `Location`.
- [ ] 204/HEAD/304/files/streams/templates stay outside.

## Related references

- Read `requests.md` for validation and JSON field names.
- Read `responses-and-errors.md` for low-level response and error rules.

## Sources

- [Echo v5 response guide](https://echo.labstack.com/guide/response/)
- [Echo v5 error handling guide](https://echo.labstack.com/guide/error-handling/)
- [Echo v5.5.0 source binder_generic.go](https://github.com/labstack/echo/blob/v5.5.0/binder_generic.go)
- [Echo v5.5.0 RequestID middleware](https://github.com/labstack/echo/blob/v5.5.0/middleware/request_id.go)
