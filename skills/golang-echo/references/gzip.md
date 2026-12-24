# Echo v5 Gzip and decompression middleware

## Read this when

Configuring response compression (`middleware.Gzip`) or request body
decompression (`middleware.Decompress`) with Echo v5.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0 on 2026-12-25;
module declares `go 1.25.0`).

## Hard rules

- Register Gzip near the inner edge (after Recover/logging/security/auth) so it
  wraps handler responses; do not compress before auth/security rejects.
- Use `Gzip()`/`GzipWithConfig`; set explicit `Level`, `MinLength`, and
  `Skipper` when defaults do not fit. Skip metrics/health, pre-compressed
  assets, and long-lived streams where buffering/CPU is undesirable.
- Do not double-compress: Echo passes responses that already have
  `Content-Encoding` through untouched. Set `Content-Encoding` manually only
  when the body is actually encoded in that format.
- `Decompress` is for request bodies; it bounds decompressed size (100 MB
  default) to mitigate zip bombs. Set a tighter `MaxDecompressedSize` and keep
  `BodyLimit` in front of binding.
- Server timeouts and `ContextTimeout` interact with compression and long-lived
  responses; test production behavior rather than assuming defaults.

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

- `GzipConfig` defaults: `Skipper: DefaultSkipper`, `Level: -1`,
  `MinLength: 0`.
- In v5.5.0 source, valid `Level` is `-2..9`; `Level: 0` is normalized to `-1`,
  and negative `MinLength` normalizes to `0`. Invalid config fails
  `ToMiddleware`; `GzipWithConfig` panics through the constructor wrapper.
- `Gzip` adds `Vary: Accept-Encoding` on every non-skipped response and honors
  `Accept-Encoding` quality values (`gzip;q=0` disables gzip; `x-gzip` is
  accepted). Existing `Content-Encoding` responses pass through untouched.
- `MinLength` buffers short bodies until the threshold is crossed and sends
  them uncompressed; compressing small responses can increase bytes and wastes
  CPU on both sides. Choose a threshold based on payload sizes rather than
  copying a number blindly.
- Responses with `Content-Encoding` set by a handler/reverse proxy are assumed
  already encoded and pass through; do not set `Content-Encoding` unless the
  body is encoded accordingly.
- Use `Skipper` for `/metrics`, health checks, pre-compressed assets (`.zip`,
  `.br`, images), and long-lived streams where buffering/CPU is undesirable.
  Verify compressed vs uncompressed responses, `Vary`, skipper behavior, and
  pre-encoded passthrough in tests.

## Request decompression

```go
// Partial: e is the router; tighten the limit to your API contract.
e.Use(middleware.DecompressWithConfig(middleware.DecompressConfig{
	MaxDecompressedSize: 1 << 20, // 1 MiB decompressed cap
}))
```

- `Decompress` reads `Content-Encoding: gzip` (and `x-gzip`) request bodies and
  replaces the body with a decompressed reader; non-gzip requests pass through.
- Default `MaxDecompressedSize` is 100 MB; exceeding it returns 413. Set a
  tighter cap for your API and keep `BodyLimit` in front of binding; reject
  malformed compressed bodies as client errors, never unbounded reads.
- `DecompressConfig` also has `Skipper` and `GzipDecompressPool` (custom
  `Decompressor`); use defaults unless profiling requires reuse tuning.
- If clients send compressed request bodies only on specific endpoints, apply
  Decompress at group/route scope rather than globally. Test gzip/x-gzip,
  malformed bytes, empty body, and over-limit decompressed payloads.

## Testing and operational checks

- Mock `Accept-Encoding` with `httptest.NewRequest`, decompress response bytes
  with `compress/gzip` in tests, and assert `Vary` includes
  `Accept-Encoding`.
- Test `gzip;q=0` (no compression), short body below `MinLength`, `Skipper`
  route, and handler-set `Content-Encoding` passthrough.
- For Decompress tests, gzip a request body, set `Content-Encoding: gzip`, and
  assert the handler receives plaintext; then assert over-limit/malformed input
  returns 413/400 rather than hanging or allocating unbounded memory.
- Verify order with middleware tests: Gzip should wrap the final handler
  response while CORS/security/auth/rate-limit rejections remain intact.

## Bad to good

| Do not write | Write |
| --- | --- |
| `Gzip` before auth/logging or no skipper for metrics | Gzip inner; explicit `Skipper` for metrics/static/streams |
| Compressing tiny responses | Set `MinLength`; measure payload sizes |
| Setting `Content-Encoding` manually without encoding | Let Gzip set encoding; set header only on encoded body |
| Double-compressing pre-encoded responses | Pass through when `Content-Encoding` exists |
| Unbounded `Decompress` | Tighter `MaxDecompressedSize` + `BodyLimit` before bind |
| Global `Decompress` when only one endpoint accepts gzip bodies | Route/group-scoped `DecompressWithConfig` |
| Ignoring invalid gzip config/levels | Validate config at startup; test `ToMiddleware` errors |

## Checklist

- [ ] Gzip placed near inner edge; `Level`/`MinLength`/`Skipper` intentional.
- [ ] `Vary: Accept-Encoding`, q-values, small bodies, skipper, and pre-encoded
      passthrough tested.
- [ ] No manual `Content-Encoding` unless body is actually encoded.
- [ ] `Decompress` limit configured; `BodyLimit` precedes binding; malformed and
      oversized compressed requests tested.
- [ ] Interaction with long-lived streaming responses or static assets
      documented in deployment policy.

## Sources

- [Echo v5 Gzip middleware](https://echo.labstack.com/middleware/gzip/)
- [Echo v5 Decompress middleware](https://echo.labstack.com/middleware/decompress/)
- [Echo v5.5.0 source middleware/compress.go](https://github.com/labstack/echo/blob/v5.5.0/middleware/compress.go)
- [Echo v5.5.0 source middleware/decompress.go](https://github.com/labstack/echo/blob/v5.5.0/middleware/decompress.go)
- [Echo v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md)
