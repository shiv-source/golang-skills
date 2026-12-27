# Middleware runtime limits: Echo v4 to v5.5

## Read this when

Echo `echo-v4-to-v5` runtime middleware: rate limiting, request body limits, gzip/decompress, BodyDump, and
MethodOverride. This leaf is the split runtime/limits theme of the middleware dimension; read with `coverage.md`,
`index.md`, and the shared workflow.

**Version:** Hop `echo-v4-to-v5`; source Echo v4.16.6 (source-only, retrieved 2026-12-26) → destination Go 1.27.x + Echo
**v5.5.0** (published 2026-12-12; module `go 1.25.0`; retrieved 2026-12-26). Re-verify latest stable v5.5.x; exclude
pre-releases. Standalone.

## Hard rules

- Go 1.27.x precondition; never combine Go migration. Echo v4.16.6 is source-only; destination is Echo v5.5.0.
- Keep `BodyLimit` before binding, bound uploads and decompressed sizes, and keep Gzip inner after security/auth
  rejects; register `MethodOverride` in `Pre` before CSRF. Never keep v4 string limits or v4 handler signatures.
- Echo v4 code appears only in labelled `Before`/removal data. Current v5.5.0 depth is in `golang-echo`; Go rules are in
  `golang`; link by name, do not copy.

## Rate limiting and body limits

- **RateLimiter.** v5 `NewRateLimiterMemoryStore` takes `float64` instead of v4 `rate.Limit`; config uses
  `*echo.Context`; v5.2.0 optional `RateLimiterStoreContext`/`AllowContext` lets a store set response headers. Default
  identity is `RealIP`; extractor errors map to 403 and deny to 429. Grep `rate.Limit`/old store constructors; test
  limits, headers, and trusted identity.
- **BodyLimit.** v4 `BodyLimit(limit string)` and `Limit string` become v5 `BodyLimit(limitBytes int64)` and
  `LimitBytes int64`; oversized Content-Length or reads return 413. Grep `BodyLimit("`; add 413 tests before binding.

## Compression, BodyDump, MethodOverride

- **Decompress.** v4 <4.16.1 had unbounded gzip expansion (`GHSA-h7wr-284f-5qvc`); v5 `MaxDecompressedSize` defaults to
  100 MiB (`-1` disables), returns 413 when exceeded, and v5.5.0 accepts `x-gzip`; `DecompressConfig` has `Skipper` and
  `GzipDecompressPool`. Test gzip/x-gzip/over-limit and configure a tighter cap when appropriate.
- **Gzip.** Defaults are `Level -1`, `MinLength 0`, `Skipper`; v5.4.7 honors `Accept-Encoding` q-values (`gzip;q=0`
  refuses, `x-gzip` accepted), passes through non-identity `Content-Encoding`, and fixes byte counts/short flush plus
  stale `Content-Length`/`Content-Encoding`; `Vary: Accept-Encoding` already existed before v5.4.7. Verify compression
  tests.
- **BodyDump.** Handler changes from `func(echo.Context, []byte, []byte)` to
  `func(c *echo.Context, reqBody, resBody []byte, err error)`; v5 adds 5 MiB request/response caps (`-1` disables),
  matching v4.16.6 (v4 <4.16.1 unbounded, `GHSA-f48p-c9v4-h7xv`). Compile handlers and test truncation/sensitive data.
- **MethodOverride.** v4.16.0+ and v5 allow only POST overrides and reject `GET`/`HEAD`/`OPTIONS`/`TRACE`/`CONNECT`;
  register in `Pre` before CSRF; default getter is `X-HTTP-Method-Override`. Test CSRF/method behavior.

## Before and after

Before: v4 source-only (never recommend). After: destination Go 1.27.x + Echo v5.5.0.

```go
// Partial: echo/middleware imports are supplied.
// Before (v4 source-only; do not use): string BodyLimit and 3-arg BodyDump handler.
func configure(e *echo.Echo) {
	e.Use(middleware.BodyLimit("1M"))
	e.Use(middleware.BodyDump(func(c echo.Context, reqBody, resBody []byte) {}))
}
```

```go
// Partial: echo/middleware imports are supplied.
// After (Go 1.27.x + Echo v5.5.0): int64 BodyLimit and error-aware BodyDump handler.
func configure(e *echo.Echo) {
	e.Use(middleware.BodyLimit(1 << 20))
	e.Use(middleware.BodyDump(func(c *echo.Context, reqBody, resBody []byte, err error) {}))
}
```

## Checklist

- [ ] `RateLimiter` constructors/config use `*echo.Context`/`float64`; identity/extractor/deny behavior and response
      headers tested.
- [ ] `BodyLimit` uses `int64` bytes/`LimitBytes`; 413 tests run before binding.
- [ ] `Decompress` cap/x-gzip behavior tested; `Gzip` q-values/Vary/passthrough tested.
- [ ] `BodyDump` handler arity/caps updated and reviewed for sensitive data; `MethodOverride` POST-only in `Pre` tested.

## Related references

- Read `coverage.md` for the MW rows 41–46 (this split runtime leaf), classes, and verification methods.
- Read `index.md` for the hop boundary and the other Echo migration leaves.

## Sources

- [Echo v4.16.6 release](https://github.com/labstack/echo/releases/tag/v4.16.6),
  [source](https://github.com/labstack/echo/tree/v4.16.6),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v4.16.6/CHANGELOG.md)
- [Echo v5.5.0 release](https://github.com/labstack/echo/releases/tag/v5.5.0),
  [source](https://github.com/labstack/echo/tree/v5.5.0),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md),
  [API changes](https://raw.githubusercontent.com/labstack/echo/v5.5.0/API_CHANGES_V5.md),
  [SECURITY.md](https://raw.githubusercontent.com/labstack/echo/v5.5.0/SECURITY.md)
- [security advisories](https://api.github.com/repos/labstack/echo/security-advisories)
- Pins retrieved 2026-12-26; re-verify before executing.
