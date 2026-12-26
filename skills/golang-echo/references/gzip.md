# Echo v5 Gzip and decompression middleware

## Read this when

Configuring response compression (`middleware.Gzip`) or request body decompression (`middleware.Decompress`) with Echo
v5.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0, published 2026-12-12; module declares `go 1.25.0`).

## Hard rules

- Register Gzip near the inner edge (after Recover/logging/security/auth) so it wraps handler responses; do not compress
  before auth/security rejects.
- Use `Gzip()`/`GzipWithConfig`; set explicit `Level`, `MinLength`, and `Skipper` when defaults do not fit. Skip
  metrics/health, pre-compressed assets, and long-lived streams where buffering/CPU is undesirable.
- Do not double-compress: Echo passes responses with any coding other than `identity` through untouched (`identity` is
  compressed). Set `Content-Encoding` manually only when the body is encoded in that format.
- `Decompress` is for request bodies; it bounds decompressed size (100 MB / 104,857,600 bytes default) to mitigate zip
  bombs. Set a tighter `MaxDecompressedSize` and keep `BodyLimit` in front of binding.
- Server timeouts and `ContextTimeout` interact with compression and long-lived responses; test production behavior
  rather than assuming defaults.

## Response compression

```go
// Partial: e is the router.
e.Use(middleware.Gzip())

e.Use(middleware.GzipWithConfig(middleware.GzipConfig{
	Level:     5,    // default -1 (gzip.DefaultCompression)
	MinLength: 1024, // default 0; avoid compressing tiny bodies
	Skipper: func(c *echo.Context) bool {
		return c.Path() == "/metrics" // skip metrics/health/long-lived streams
	},
}))
```

- `GzipConfig` defaults: `Skipper: DefaultSkipper`, `Level: -1`, `MinLength: 0`.
- In v5.5.0 source, valid `Level` is `-2..9`; `Level: 0` is normalized to `-1`, and negative `MinLength` normalizes to
  `0`. Invalid config fails `ToMiddleware`; `GzipWithConfig` panics through the constructor wrapper.
- `Gzip` adds `Vary: Accept-Encoding` on every non-skipped response before the client check and honors `Accept-Encoding`
  quality values (`gzip;q=0` disables gzip; `x-gzip` is accepted; v5.4.7). Responses with a non-identity
  `Content-Encoding` pass through.
- `MinLength` buffers short bodies until the threshold is crossed and sends them uncompressed; compressing small
  responses can increase bytes and wastes CPU on both sides. Choose a threshold based on payload sizes rather than
  copying a number blindly.
- Responses with a non-identity `Content-Encoding` set by a handler/reverse proxy are assumed encoded and pass through;
  set the header only when the body is encoded accordingly.
- Use `Skipper` for `/metrics`, health checks, pre-compressed assets (`.zip`, `.br`, images), and long-lived streams
  where buffering/CPU is undesirable. Verify compressed vs uncompressed responses, `Vary`, skipper behavior, and
  pre-encoded passthrough in tests.

## Request decompression

```go
// Partial: e is the router; tighten the limit to your API contract.
e.Use(middleware.DecompressWithConfig(middleware.DecompressConfig{
	MaxDecompressedSize: 1 << 20, // 1 MiB decompressed cap
}))
```

- `Decompress` reads `Content-Encoding: gzip` (and `x-gzip` since v5.5.0) request bodies and replaces the body with a
  decompressed reader; non-gzip requests pass through. An empty body is ignored (`io.EOF` from `Reset`).
- Default `MaxDecompressedSize` is 100 MB (104,857,600 bytes; `-1` disables); exceeding it returns 413. Set a tighter
  cap for your API and keep `BodyLimit` before `Decompress` and binding: `BodyLimit` bounds raw compressed bytes, while
  `MaxDecompressedSize` bounds the expanded body.
- Malformed compressed bodies surface as raw `gzip`/`flate`/`io` errors: an invalid header fails in `Decompress` before
  the handler (default 500); a corrupt stream fails on body reads (JSON binding wraps read errors as 400, while raw
  handler errors default to 500). Map these errors to 400 in the central `HTTPErrorHandler` when handlers read bodies
  directly; keep genuine server errors 500.
- `DecompressConfig` also has `Skipper` and `GzipDecompressPool`; leave `GzipDecompressPool` at the default. The
  `Decompressor` interface has an unexported method, so only `DefaultGzipDecompressPool` is usable outside the package.
- If clients send compressed request bodies only on specific endpoints, apply Decompress at group/route scope rather
  than globally. Test gzip/x-gzip, malformed bytes, empty body, and over-limit decompressed payloads.

## Testing and operational checks

- Mock `Accept-Encoding` with `httptest.NewRequest`, decompress response bytes with `compress/gzip` in tests, and assert
  `Vary` includes `Accept-Encoding`.
- Test `gzip;q=0` (no compression), short body below `MinLength`, `Skipper` route, and handler-set `Content-Encoding`
  passthrough.
- For Decompress tests, gzip a request body, set `Content-Encoding: gzip`, and assert the handler receives plaintext;
  then assert over-limit returns 413 and malformed input maps to a client 400 rather than 500, hanging, or unbounded
  allocation.
- Verify order with middleware tests: Gzip should wrap the final handler response while CORS/security/auth/rate-limit
  rejections remain intact.

## Bad to good

```go
// Partial: e is *echo.Echo.
// Bad: global decompression with default 100 MB cap; malformed bodies leak as 500.
e.Use(middleware.Decompress())
e.GET("/items", listItems)
```

```go
// Partial: e is *echo.Echo; centralErrorHandler owns committed/logging/envelope.
// Good: BodyLimit before bounded per-route decompression; central handler maps gzip.
e.HTTPErrorHandler = func(c *echo.Context, err error) {
	_, corrupt := errors.AsType[flate.CorruptInputError](err)
	if corrupt || errors.Is(err, gzip.ErrHeader) || errors.Is(err, gzip.ErrChecksum) ||
		errors.Is(err, io.ErrUnexpectedEOF) {
		err = echo.NewHTTPError(http.StatusBadRequest, "invalid gzip body").Wrap(err)
	}
	centralErrorHandler(c, err)
}
api := e.Group("/api")
api.Use(middleware.BodyLimit(1 << 20))
api.Use(middleware.DecompressWithConfig(middleware.DecompressConfig{
	MaxDecompressedSize: 1 << 20,
}))
api.POST("/items", createItem)
```

| Do not write                                                   | Write                                                     |
| -------------------------------------------------------------- | --------------------------------------------------------- |
| `Gzip` before auth/logging or no skipper for metrics           | Gzip inner; explicit `Skipper` for metrics/static/streams |
| Compressing tiny responses                                     | Set `MinLength`; measure payload sizes                    |
| Setting `Content-Encoding` manually without encoding           | Let Gzip set encoding; set header only on encoded body    |
| Double-compressing pre-encoded responses                       | Pass through when `Content-Encoding` exists               |
| `Decompress` with default 100 MB cap                           | Tighter `MaxDecompressedSize` + `BodyLimit` before bind   |
| Global `Decompress` when only one endpoint accepts gzip bodies | Route/group-scoped `DecompressWithConfig`                 |
| Ignoring invalid gzip config/levels                            | Validate config at startup; test `ToMiddleware` errors    |

## Checklist

- [ ] Gzip placed near inner edge; `Level`/`MinLength`/`Skipper` intentional.
- [ ] `Vary: Accept-Encoding`, q-values, small bodies, skipper, and pre-encoded passthrough tested.
- [ ] No manual `Content-Encoding` unless body is actually encoded.
- [ ] `Decompress` limit configured; `BodyLimit` precedes `Decompress`/binding; malformed and oversized compressed
      requests tested.
- [ ] Interaction with long-lived streaming responses or static assets documented in deployment policy.

## Related references

- Read `requests.md` for `BodyLimit` and request-body limits.
- Read `responses-and-errors.md` for central error mapping and streams.

## Sources

- [Echo v5 Gzip middleware](https://echo.labstack.com/middleware/gzip/)
- [Echo v5 Decompress middleware](https://echo.labstack.com/middleware/decompress/)
- [Echo v5.5.0 source middleware/compress.go](https://github.com/labstack/echo/blob/v5.5.0/middleware/compress.go)
- [Echo v5.5.0 source middleware/decompress.go](https://github.com/labstack/echo/blob/v5.5.0/middleware/decompress.go)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
