# Echo v5 JSON response envelope

## Read this when

Defining or reviewing JSON success and error shapes, request metadata,
page/offset list pagination, or the single writer that emits `data`, `meta`, and
`error`.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0 on 2026-12-25;
module declares `go 1.25.0`).

## Hard rules

- One envelope for every JSON body: success `{"data": ..., "meta": {...}}`,
  errors `{"error": {...}, "meta": {...}}` with no `data`. Pick this envelope or
  RFC 9457 Problem Details per API, never both (`responses-and-errors.md`).
- HTTP status is authoritative: no `success` boolean or duplicated status.
  `meta` has `request_id`, plus `pagination` only on list responses.
- 204, 304, HEAD, files, streams, and HTML templates stay outside the envelope.
  A 201 puts the created resource in `data` and sets `Location`.
- One writer: handlers call a responder or return an error; the central
  `HTTPErrorHandler` emits client-safe `message`/`details` and the error
  envelope. Never call `c.JSON` directly or write error bodies in middleware.
- Pagination is page/offset: `page` (default 1), `per_page` (default 20, max
  100). Missing or empty values take defaults; malformed or out-of-range values
  return 400, never silently clamped. Bound `page`/offset before SQL; use it for
  bounded lists, not unbounded feeds.
- `total_pages` is ceiling division (`0` when `total_items` is `0`); a page
  past the end is 200 `data: []` with real totals. Empty lists are `[]`, never
  `null`. JSON names stay stable and additive.
- Hide 5xx causes, log them once with request ID, and never return internal
  error text.

## Shapes

Single resource (200/201):

```json
{"data": {"id": "r_123", "name": "Sample"}, "meta": {"request_id": "01J..."}}
```

List (`?page=2&per_page=20`):

```json
{
  "data": [{"id": "r_123", "name": "Sample"}],
  "meta": {
    "request_id": "01J...",
    "pagination": {"page": 2, "per_page": 20, "total_items": 145, "total_pages": 8}
  }
}
```

Error (422; omit `details` when there are no field errors):

```json
{
  "error": {
    "code": "validation_failed",
    "message": "Request validation failed.",
    "details": [{"field": "name", "code": "required", "message": "Name is required."}]
  },
  "meta": {"request_id": "01J..."}
}
```

- `error.code` is a stable snake_case code derived from status or error kind
  (`bad_request`, `not_found`, `validation_failed`, `rate_limited`,
  `internal_error`); `message` is safe text; `details` lists safe field errors
  (`field`, `code`, `message`). Use `validation_failed` for validation failures
  whether the contract uses 400 or 422.
- `meta.request_id` comes from the response header set by RequestID middleware
  before handlers run (`middleware.md`); it is omitted without that middleware.
  `pagination` is omitted on single-resource responses.

## Go types and writers

```go
// Partial: shared response types used by handlers and the error handler.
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
// Partial: requestMeta reads the request ID header set by RequestID middleware.
func requestMeta(c *echo.Context) Meta {
	return Meta{RequestID: c.Response().Header().Get(echo.HeaderXRequestID)}
}

func respondData[T any](c *echo.Context, code int, data T) error {
	return c.JSON(code, Envelope[T]{Data: data, Meta: requestMeta(c)})
}

func respondList[T any](c *echo.Context, items []T, q PageQuery, totalItems int) error {
	if items == nil {
		items = []T{}
	}
	meta := requestMeta(c)
	meta.Pagination = &Pagination{
		Page: q.Page, PerPage: q.PerPage,
		TotalItems: totalItems, TotalPages: totalPages(totalItems, q.PerPage),
	}
	return c.JSON(http.StatusOK, Envelope[[]T]{Data: items, Meta: meta})
}
```

- Separate success and error types omit `data` on errors instead of encoding
  `"data": null`. A create handler sets `Location` before
  `respondData(c, http.StatusCreated, resource)`; DELETE returns
  `c.NoContent(http.StatusNoContent)` with no body.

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

// Partial: c is the handler context; return err to HTTPErrorHandler.
func parsePageQuery(c *echo.Context) (PageQuery, error) {
	page, err := echo.QueryParamOr(c, "page", defaultPage)
	if err != nil {
		return PageQuery{}, echo.NewHTTPError(http.StatusBadRequest, "invalid page").Wrap(err)
	}
	perPage, err := echo.QueryParamOr(c, "per_page", defaultPerPage)
	if err != nil {
		return PageQuery{}, echo.NewHTTPError(http.StatusBadRequest, "invalid per_page").Wrap(err)
	}
	if page < 1 || page > maxPage {
		return PageQuery{}, echo.NewHTTPError(http.StatusBadRequest, "invalid page")
	}
	if perPage < 1 || perPage > maxPerPage {
		return PageQuery{}, echo.NewHTTPError(http.StatusBadRequest, "invalid per_page")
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

- Parse before querying; invalid values return a 400 error envelope.
  `echo.QueryParamOr` treats missing or empty parameters as defaults. Do not
  bind pagination into a DTO whose zero values become page 0 or unlimited rows.
- Compute `offset := (q.Page - 1) * q.PerPage` with a bounded `maxPage` (shown
  as 10,000; tune per API) or offset cap to prevent overflow and deep scans. Parameterize `LIMIT`/`OFFSET`
  and share filters between count and page queries. If `total_items` is
  expensive or data changes rapidly, page/offset is the wrong contract.

## Error envelope writer

```go
// Partial: called by the central HTTPErrorHandler after the Committed guard,
// header cleanup, and 5xx logging (responses-and-errors.md).
func writeErrorEnvelope(c *echo.Context, status int, err error) {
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
```

- `safeMessage` returns `http.StatusText` for 5xx (never wrapped causes) and
  safe `HTTPError.Message` for 4xx. `validationDetails` maps
  `validator.ValidationErrors` to safe `[]FieldDetail` (`requests.md`);
  `errorCode` maps statuses to the stable codes; never use Go error text.
- Keep the handler's `Committed` guard and HEAD branch.

## Bad to good

| Do not write | Write |
| --- | --- |
| `c.JSON(200, resource)` | `respondData(c, http.StatusOK, resource)` |
| Bare array or `null` for an empty list | `data: []` with `total_pages: 0` |
| Unbounded `page`/`per_page` in SQL or silent clamping | Defaults, 400 on invalid values, bounded offset |
| Handler-written error JSON or mixed Problem Details | One central writer emitting `error` + `meta` |
| `err.Error()` in a 500 body | Generic `internal_error`; cause logged once |

## Checklist

- [ ] Success uses `data` + `meta`; errors use `error` + `meta` without `data`;
      HTTP status is authoritative; 5xx detail is hidden and logged once.
- [ ] One success responder and one central error writer; handlers never call
      `c.JSON`; `Committed`/HEAD guards remain.
- [ ] `meta.request_id` matches the response header; `pagination` is list-only.
- [ ] Tests cover defaults, `page=2`, `per_page=100`, invalid/over-limit values
      (400 error envelope), empty results (`data: []`, `total_pages: 0`),
      past-end pages (200 empty), ceiling totals, and 201 `Location`.
- [ ] 204/HEAD/304/files/streams/templates stay outside the envelope.

## Sources

- [Echo v5 response guide](https://echo.labstack.com/guide/response/)
- [Echo v5 error handling guide](https://echo.labstack.com/guide/error-handling/)
- [Echo v5.5.0 source binder_generic.go](https://github.com/labstack/echo/blob/v5.5.0/binder_generic.go)
- [Echo v5.5.0 RequestID middleware](https://github.com/labstack/echo/blob/v5.5.0/middleware/request_id.go)
- [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457)
