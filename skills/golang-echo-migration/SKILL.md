---
name: golang-echo-migration
description: Use when migrating an Echo web service from v4 to v5.5.0 as one adjacent major hop, including Go 1.27.x precondition checks, v4-to-v5 inventory and coverage, module and import updates, Context/Router/logging/error/middleware API rewrites, Echo v5.0–v5.5 hardening changes, verification, and hop checkpoints. Refuses combined or non-adjacent migrations.
---

# Echo migration

## Version policy

**One adjacent Echo major hop: `v4 → v5.5.0`.** Echo v4 appears only as source material, removal/deprecation data, or
paired source-only `Before` examples; never recommended. Current v5.5.x depth: `golang-echo`; Go rules: `golang` (depth
links only; standalone).

- **Pins:** Echo **v4.16.6** source (retrieved 2026-12-26; re-verify v4.16.x) → Echo **v5.5.0** destination (published
  2026-12-12; module `go 1.25.0`; re-verify v5.5.x), `echo-jwt/v5` **v5.0.2**, autocert `x/crypto` **v0.62.0**; no
  pre-releases.
- **Go 1.27.x precondition:** below Go 1.27 use `golang-migration` stepwise first; never combine Go and Echo migrations.
- **No direct v4 → v6 or combined hops:** one adjacent Echo major per plan and checkpoint; on Echo `/v5` use
  `golang-echo`; a completed hop re-enters this skill.
- **v4 support:** routine fixes end 2026-12-31; security-only fixes run through 2027-12-31; only latest 4.x is patched.
  Record the upgrade date; never recommend staying on v4.

## Project check

1. Read `go.mod` and `go.work`: record `go` line, delivered toolchain, Echo module path (`/v4` vs `/v5`), replace
   directives, and dependency floors.
2. Below Go 1.27.x: stop; use `golang-migration` stepwise first; never combine. Importing `/v5`: stop; use
   `golang-echo`. Importing `/v4`: continue.
3. Record the actual Echo v4 version and a clean baseline (gofmt, vet, build, tests, race/behaviour tests).
4. Inventory module/imports, `Context`/`Router`/`Logger`/`Config`, binders/validators, renderers, errors, responses,
   middleware configs/order, static, startup/TLS/trust, tests, CI, containers, docs; map to the six hop leaves.
5. Check readiness for Go 1.27.x + Echo v5.5.0, `echo-jwt/v5` v5.0.2, autocert `x/crypto` v0.62.0, dependencies,
   generators, tooling. A dependency requiring a later Go or unsupported Echo blocks the hop; never skip/combine.

## Route the task

Read the project versions first; route only the single next adjacent hop and the shared procedure.

| Request / source state                                                         | Read                                                       |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Echo `/v4`, project on Go 1.27.x: start `echo-v4-to-v5`                        | `hops/echo-v4-to-v5/index.md`                              |
| Shared baseline/inventory/coverage/apply/verify/exit-gate/checkpoint procedure | `workflow.md`                                              |
| Echo `/v5` already present                                                     | Stop; use `golang-echo`                                    |
| Go below 1.27.x (Echo v4 or v5)                                                | Stop; use `golang-migration` stepwise first; never combine |
| v4 → v6, Echo v4 plus a Go minor jump, or combined hops                        | Refuse; finish Go precondition and one hop first           |
| Older Echo v4 (below v4.16.6)                                                  | Still this hop; record v4.16.x deltas                      |
| Current v5.5.0 API depth or Go-level rules                                     | `golang-echo` / `golang` skills for depth only             |

Load `workflow.md` and the single hop index only; never load another hop or combine migrations. A completed hop
re-enters this skill to re-check the project version.

## Hard rules

- **One adjacent Echo major only.** Execute `echo-v4-to-v5` from Echo v4 to Echo v5.5.0; no direct v4 → v6, no combined
  Go + Echo migration, no combined Echo hops. Go 1.27.x must already be delivered.
- **v4 is source-only.** v4 APIs and code appear only as labelled `Before`, removal, deprecation, or paired source data;
  never recommend v4 APIs, compatibility shims, dual implementations, or staying on v4.
- **Baseline, inventory, coverage first.** Record source toolchain and baseline; map inventory to six leaves. Classify
  every `coverage.md` row `required`, `recommended`, `optional`, or `no-action` with leaf and verification; `optional`
  never blocks; `no-action` cites evidence; all six dimensions remain present.
- **Readiness and order.** A dependency requiring a later Go or unsupported Echo blocks the hop; never skip/combine.
  Apply module/import changes first, then Context/Router/logging/errors/binding/renderers/middleware/startup/TLS/trust/
  static/tests; keep optional adoption separate; review automated fixes; update CI, containers, and docs; never
  downgrade `go` or keep v4 shims.
- **Link depth; do not copy.** Use `golang-echo` for Echo v5.5.0 API depth and `golang` for Go rules. Compile/test on Go
  1.27.5 + Echo v5.5.0, compile every `After` example, and sweep removed v4 symbols, deprecated middleware/config,
  legacy extractors, and core JWT usage outside explicit `Before`/removal data. Report missing fixtures/toolchains as
  not run.
- **Exit at the checkpoint.** Every coverage row done or justified `no-action` with evidence, checklist complete, and a
  checkpoint recording pins, changes, commands/results, risks, and rollback. Never start a next hop automatically. Use
  pinned evidence; never invent claims, secrets, or private URLs (`<redacted>`).

## Verify

```bash
go version
GOTOOLCHAIN=go1.27.5 gofmt -l .
GOTOOLCHAIN=go1.27.5 go vet ./...
GOTOOLCHAIN=go1.27.5 go build ./...
GOTOOLCHAIN=go1.27.5 go test ./...
GOTOOLCHAIN=go1.27.5 go test -count=1 -race ./...   # concurrency/shared state
GOTOOLCHAIN=go1.27.5 go mod tidy -diff
```

Also test templates, static files, redirects, proxy trust, TLS, and shutdown behaviour; cross-build affected targets.
Report exact commands and observed output; missing toolchains/fixtures are reported as not run rather than passed.

## Red flags

- "Migrate Go 1.25/1.26 → 1.27 and Echo v4 → v5 in one PR."
- "Bump Echo to v5 below Go 1.27; add shims, dual handlers, or stay on v4."
- "Keep core `middleware.JWT` or use pre-v4.13 v4 snippets as the target."
- "Use `echo.Context` by value, `e.Routes()`, `e.StartTLS`, `middleware.Logger`, or `echo.Map` in new code."
- "Skip coverage/no-action evidence or copy `golang-echo`/`golang` guidance."
- "Claim a check passed without output or pin an unverified version."

## Sources

- [Echo v4.16.6 release](https://github.com/labstack/echo/releases/tag/v4.16.6),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v4.16.6/CHANGELOG.md)
- [Echo v5.5.0 release](https://github.com/labstack/echo/releases/tag/v5.5.0),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md),
  [API changes](https://raw.githubusercontent.com/labstack/echo/v5.5.0/API_CHANGES_V5.md) (v4.15.0 → v5.0.0-alpha),
  [SECURITY.md](https://raw.githubusercontent.com/labstack/echo/v5.5.0/SECURITY.md)
- [Echo v5 package](https://pkg.go.dev/github.com/labstack/echo/v5@v5.5.0),
  [`echo-jwt/v5`](https://pkg.go.dev/github.com/labstack/echo-jwt/v5@v5.0.2),
  [autocert](https://pkg.go.dev/golang.org/x/crypto/acme/autocert),
  [security advisories](https://api.github.com/repos/labstack/echo/security-advisories)
- Pins retrieved 2026-12-26; re-verify before executing; docs render v5.4.4, so cite v5.5.0 CHANGELOG/source.
