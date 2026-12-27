# Checklist: Echo v4 to v5.5

## Read this when

Executing or reviewing the Echo `echo-v4-to-v5` hop; use with `index.md`, `coverage.md`, and the shared `workflow.md`.
This is the executable order and exit gate for destination Go 1.27.x + Echo v5.5.0; it never authorizes combining hops
or combining Go and Echo migration.

**Version:** Hop `echo-v4-to-v5`; source Echo v4.16.6 (source-only, retrieved 2026-12-26) → destination Go 1.27.x + Echo
**v5.5.0** (published 2026-12-12; retrieved 2026-12-26). Re-verify the latest stable v4.16.x/v5.5.x before executing;
exclude pre-releases. Standalone.

## Hard rules

- Confirm the project already runs Go 1.27.x and imports Echo `/v4`; below Go 1.27 stop and use `golang-migration`
  stepwise first, never combining Go and Echo migrations. Already on `/v5`, stop and use `golang-echo`.
- Source inventory is pinned to Echo v4.16.6; destination is Echo v5.5.0. Echo v4 is source-only and never recommended.
- Follow steps in order; record exact commands and observed output. A dependency/framework requiring a later Go or
  unsupported Echo blocks the hop.
- Every `coverage.md` row must be done or justified `no-action` with evidence before the exit gate; `optional` adoption
  is not a blocker. Current v5.5.0 API depth stays in `golang-echo`; Go rules stay in `golang`.

## Step sequence

| Step | Action for this hop                                                                                                                                                                                                                                                    | Required output / gate                                                                                      |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 1    | Confirm Go 1.27.x precondition and Echo `/v4` import; record actual Echo v4 version and baseline (`gofmt`, `vet`, build, tests, race).                                                                                                                                 | Baseline record; below-Go-1.27 stop/refer to `golang-migration`; no combined.                               |
| 2    | Inventory module/imports, Context/Router/Logger/Config, binders/validators, renderers, errors/responses, middleware, static, startup/TLS/trust, tests, CI/containers/docs.                                                                                             | Inventory mapped to the six hop leaves; v4.16.x deltas noted.                                               |
| 3    | Read `coverage.md`; confirm every row has class, leaf, verification; add missing source evidence; record optional/no-action decisions.                                                                                                                                 | Six dimensions reviewed; no-action evidence cited; no v4 recommendation.                                    |
| 4    | Check readiness for Echo v5.5.0, `echo-jwt/v5` v5.0.2 (if used), autocert `x/crypto` v0.62.0 (if used), dependencies/generators/tooling.                                                                                                                               | Readiness record; later-Go/unsupported-Echo blocker reported, never skipped.                                |
| 5    | Apply required then recommended changes in dependency order: module/import `/v4`→`/v5`, Context/Router/logging/errors/binding/renderers/middleware/security/startup/TLS/trust/static/tests; review automated fixes; keep optional separate; update CI/containers/docs. | Reviewed diff; `go.mod` requires Echo v5.5.0; no v4 shims/dual implementations; CI/containers/docs aligned. |
| 6    | Verify with `GOTOOLCHAIN=go1.27.5` on Echo v5.5.0: gofmt, vet, build, tests, race/integration, templates/static/proxy/TLS/shutdown behaviour; compile every `After` example; sweep v4 patterns.                                                                        | Fresh commands/results; v4/removed/deprecated sweep clean outside Before/removal data.                      |
| 7    | Complete exit gate and checkpoint: coverage rows done/justified, optional decisions, pins, changed files, commands/results, risks, rollback.                                                                                                                           | Exit checklist complete; checkpoint recorded; only then re-enter the skill router.                          |

## Checklist

- [ ] Go 1.27.x precondition confirmed and Echo `/v4` source identified; actual v4 version and baseline recorded; no
      combined Go + Echo plan and no pre-release pins.
- [ ] Module/import changes to `github.com/labstack/echo/v5` v5.5.0 applied; `echo.Context`/handler/error-handler
      pointer signatures, `Router`/`Routes`/`RouteInfo`, `*slog.Logger`, and `Config`/`RouterConfig` fields updated.
- [ ] Bindings/validation, error/status handling, response hooks/streaming/JSONP, renderers/templates, middleware
      configs/order, CORS/CSRF/Secure/rate-limit/auth, proxy/static/trust settings, and startup/TLS/autocert migrated
      per the owning leaves; `middleware.JWT` replaced by `echo-jwt/v5` v5.0.2 when needed.
- [ ] Required/recommended coverage rows landed in dependency order; `recommended` deferrals justified; `optional`
      decisions recorded; `no-action` rows cite evidence; all six dimensions reviewed; dependency readiness recorded.
- [ ] `GOTOOLCHAIN=go1.27.5 go version`, `gofmt -l .`, `go vet ./...`, `go build ./...`, `go test ./...`,
      race/integration where applicable, and `go mod tidy -diff` recorded with observed results.
- [ ] V4 sweep completed: no `e.Routes()`, `e.Routers`/`e.Host`, value `echo.Context`, `Response().Committed`, variadic
      `NewHTTPError`, `SetInternal`/`WithInternal`, `OnAddRouteHandler`/`EnablePathUnescapingStaticFiles`,
      `middleware.Logger`/`Timeout`/`JWT`, `echo.Map`, `StartH2CServer`/`StartTLS`/`StartAutoTLS`/`Shutdown`/`Close`
      startup, or legacy extractor/static configuration in active code outside explicit `Before`/removal data; no direct
      v4 → v6 or combined hop.
- [ ] Every `After` example compiles and is gofmt-clean on Go 1.27.5 + Echo v5.5.0; CI, containers, and docs updated
      together; no Go-line downgrade or shim.
- [ ] Checkpoint records hop, source/destination pins, changed files, exact commands/results, coverage decisions,
      remaining risks, and rollback boundary; only then re-enter the skill router for the next version check.

## Related references

- Read `index.md` for the hop boundary, leaf routing, and source/destination pins.
- Read `coverage.md` for the full action ledger and no-action evidence.

## Sources

- [Echo v4.16.6 release](https://github.com/labstack/echo/releases/tag/v4.16.6),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v4.16.6/CHANGELOG.md),
  [README](https://raw.githubusercontent.com/labstack/echo/v4.16.6/README.md),
  [source](https://github.com/labstack/echo/tree/v4.16.6)
- [Echo v5.5.0 release](https://github.com/labstack/echo/releases/tag/v5.5.0),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md),
  [API changes](https://raw.githubusercontent.com/labstack/echo/v5.5.0/API_CHANGES_V5.md),
  [SECURITY.md](https://raw.githubusercontent.com/labstack/echo/v5.5.0/SECURITY.md),
  [source](https://github.com/labstack/echo/tree/v5.5.0)
- [`echo-jwt/v5`](https://pkg.go.dev/github.com/labstack/echo-jwt/v5@v5.0.2),
  [autocert](https://pkg.go.dev/golang.org/x/crypto/acme/autocert),
  [security advisories](https://api.github.com/repos/labstack/echo/security-advisories)
- Pins retrieved 2026-12-26; re-verify before executing.
