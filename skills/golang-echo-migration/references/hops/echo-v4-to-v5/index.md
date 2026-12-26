# Hop: Echo v4 to v5.5

## Read this when

Echo v4 service (source inventory pinned to Echo v4.16.6) with Go 1.27.x delivered; single next adjacent hop is Echo
v5.5.0. Do not start from Echo v5, combine Go migration, or plan a direct v4 → v6 path. Load with `workflow.md`.

**Version:** Hop `echo-v4-to-v5`; source Echo v4.16.6 (source-only, retrieved 2026-12-26) → destination Go 1.27.x + Echo
**v5.5.0** (published 2026-12-12; module `go 1.25.0`; retrieved 2026-12-26). Re-verify the latest stable v4.16.x and
v5.5.x before executing; exclude pre-releases. Standalone.

## Hard rules

- Source `github.com/labstack/echo/v4` (pin v4.16.6) → destination `github.com/labstack/echo/v5` v5.5.0; project already
  on Go 1.27.x (below: stop, use `golang-migration` stepwise first; never combine).
- One adjacent Echo major hop (`echo-v4-to-v5`); no v4 → v6 or combined hops. Echo v4 is source/removal/paired
  source-only `Before` data only; never recommend v4 or staying on v4.
- Follow the shared seven-step sequence in `workflow.md`: baseline → inventory → coverage ledger → dependency/framework
  readiness → apply required/recommended changes → verify and v4/deprecation sweep → exit gate and checkpoint.
- A dependency/framework requiring a later Go or unsupported Echo blocks the hop. Route every source item through
  `coverage.md`; keep optional adoption non-blocking and cite evidence for every no-action row.
- Current v5.5.0 API depth is in `golang-echo`; Go-level rules are in `golang`; link by skill name, never copy their
  baseline.

## Route this hop

Start with `coverage.md` and `checklist.md`, then load only the leaves needed for the repository inventory.

| Need / precondition                                                                   | Read                                |
| ------------------------------------------------------------------------------------- | ----------------------------------- |
| Source-item ledger, classes, leaf mapping, verification, no-action evidence           | `coverage.md`                       |
| Executable order, exit gate, checkpoint template, v4 sweep                            | `checklist.md`                      |
| Module path/imports, Context, Router, routes/groups/static, slog logger, Config       | `module-routing-and-context.md`     |
| Binders/validators, generic/fluent binders, BodyLimit, FormParseMaxMemory, uploads    | `requests-and-binding.md`           |
| HTTPError/status/handler, response hooks/stream/JSONP, renderer/templates, RFC 9457   | `responses-errors-and-templates.md` |
| Middleware configs/order, CORS/CSRF/Secure, proxy/static/redirect, auth, trust        | `middleware-security-and-trust.md`  |
| Runtime middleware: rate limits, BodyLimit, Gzip/Decompress, BodyDump, MethodOverride | `middleware-runtime-limits.md`      |
| StartConfig/shutdown/TLS/autocert, listeners/timeouts, tests/echotest, CI             | `server-operations-and-testing.md`  |
| Removed/renamed symbols, middleware configs, legacy extractors, source-only JWT       | `deprecations-and-removals.md`      |

## Related references

- Read `coverage.md` for the authoritative action ledger and no-action evidence for this hop.
- Read `checklist.md` for the executable order, exit gate, and checkpoint record.

## Sources

- [Echo v4.16.6 release](https://github.com/labstack/echo/releases/tag/v4.16.6),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v4.16.6/CHANGELOG.md),
  [source](https://github.com/labstack/echo/tree/v4.16.6)
- [Echo v5.5.0 release](https://github.com/labstack/echo/releases/tag/v5.5.0),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md),
  [API changes](https://raw.githubusercontent.com/labstack/echo/v5.5.0/API_CHANGES_V5.md) (v4.15.0 → v5.0.0-alpha),
  [SECURITY.md](https://raw.githubusercontent.com/labstack/echo/v5.5.0/SECURITY.md),
  [source](https://github.com/labstack/echo/tree/v5.5.0)
- [`echo-jwt/v5`](https://pkg.go.dev/github.com/labstack/echo-jwt/v5@v5.0.2),
  [autocert](https://pkg.go.dev/golang.org/x/crypto/acme/autocert),
  [security advisories](https://api.github.com/repos/labstack/echo/security-advisories)
- Pins retrieved 2026-12-26; re-verify before executing.
