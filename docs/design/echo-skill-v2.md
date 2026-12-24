---
title: "Echo skill v2: verified, flat, Echo-only v5.5.x guidance"
kind: design
status: implemented
createdAt: 2026-12-25
updatedAt: 2026-12-25
tags:
  - design
  - golang
  - skills
  - echo
description: "Rewrite golang-echo as a flat, Echo-only v5.5.x skill with thirteen lazy-loaded references covering architecture, routing, requests, responses/errors, response envelopes/pagination, templates, cookies, middleware, redirects, Auto TLS, Gzip, operations, and testing."
depends_on:
  - design/split-library-skills.md
  - design/cobra-skill-v2.md
---

# Echo skill v2: verified, flat, Echo-only v5.5.x guidance

- **Owner:** repo maintainer
- **Reviewers:** design discussion, compile fixture, fresh-agent evaluation, and independent review
- **Approved:** 2026-12-25
- **Last verified:** 2026-12-25 (details in Testing and verification below)

## Summary

- Rewrite `skills/golang-echo/SKILL.md` as the always-loaded trigger and
  judgment layer, routing directly to thirteen flat references.
- Keep every reference directly under `skills/golang-echo/references/`:
  `architecture.md`, `routing.md`, `requests.md`, `responses-and-errors.md`,
  `response-envelope.md`, `templates.md`, `cookies.md`, `middleware.md`,
  `redirect.md`, `auto-tls.md`, `gzip.md`, `operations.md`, and `testing.md`.
- Target **Echo v5.5.x** (latest tag **v5.5.0**, 2026-12-12) on **Go 1.27.x**.
  Echo's own module declares `go 1.25.0`; the repository Go floor still applies.
- Remove the nested `references/echo/` tree and `index.md`; remove the local
  `go-baseline.md`. Require the companion `golang` skill installed alongside and
  reference its Go-level sections by skill name.
- Ground the rewrite in verified sources: Echo v5.5.0 tag/source, changelog,
  releases, package API, stable/next docs checked for lag, security notes, the
  maintainer discussion, and current 2026 Echo v5 articles.
- Focus on code quality and design patterns: thin handlers, DTO/domain
  boundaries, constructor/DI architecture, centralized error handling, a
  consistent JSON response envelope with page/offset pagination, explicit
  security/proxy trust, testable lifecycle, and compiled generic examples.
- Every reference has paired generic bad/good Go code under `## Bad to good`,
  a `## Checklist`/`## Verify`, a compact `## Related references` section (1–2
  essential boundary links), and `## Sources` last; ownership is deduplicated so
  each rule has one authoritative reference.

## Context and problem

The split created a self-contained `golang-echo` skill with a six-file tree and
a duplicate Go baseline, targeting Echo v5.4.7. It already covered many v5
basics, but had concrete gaps:

- Echo v5.5.0 changed behavior in StartTLS, binding, response Flush/Stream,
  JSONP, CSRF, router HEAD/Remove, CORS, Decompress, Rewrite, BodyDump, and
  Recover. The old skill only described v5.4.7 behavior.
- v5.4.0–v5.4.7 security hardening (trusted scheme/IP, proxy headers, static
  route guards, redirects, MethodOverride, JSONP callbacks) was only partly
  represented.
- A tree `index.md` added a router layer that `SKILL.md` already provides,
  while the local `go-baseline.md` duplicated general Go rules owned by
  `golang` and risked drift.
- The skill had no dedicated architecture/design-patterns reference and no
  Echo compile fixture; examples were not demonstrated to compile against
  v5.5.0.
- Official stable docs currently identify as Echo v5.4.4 and `/next/` as a
  2026-09-27 source snapshot; both lag v5.5.0. Popular 2026-dated tutorials
  (OneUptime, DEV) still use v4 APIs (`echo/v4`, `middleware.Logger`,
  `e.Debug`, `e.Shutdown`, `echo.Map`).

## Approaches considered

1. **Patch the existing Echo tree in place.** Rejected: keeps an extra router,
   retains a duplicated Go baseline against the Echo-only scope, and leaves the
   gate/docs describing the old architecture.
2. **Flat Echo-only lazy references directly under `references/`.** Chosen:
   matches the `golang-cobra` v2 pattern, loads one focused topic per task, has
   no nested directory or `index.md`, and delegates Go-level rules to the
   companion `golang` skill.
3. **Split Echo into multiple skills** (`echo-routing`, `echo-middleware`, etc.).
   Rejected: trigger ambiguity, overlapping security rules, and repository
   friction; one framework skill with a clear route table is enough.
4. **Keep the tree but drop only `go-baseline.md`.** Rejected: still adds router
   indirection and is inconsistent with the Cobra rewrite and the requested
   Echo-only focused structure.

## Trigger design

`golang-echo` keeps a third-person, trigger-only description under 1,024 chars
starting with "Use when". It names Echo v5 service/handler work, routing,
groups, binding/DTO validation, templates/cookies, responses/errors,
middleware/CORS/CSRF, redirects/compression/Auto TLS, trusted proxies/TLS/
graceful shutdown, and Echo tests on Go 1.27.x. SSE and WebSocket are out of
Echo scope (generic realtime HTTP belongs to the `golang` skill if added). It
does not summarize the workflow or mention Cobra/CLI tasks.

The core `golang` skill avoids Echo as a primary trigger; framework defaults
remain in its body. Routing separation is checked in local fresh-agent evals.

## Flat reference layout

| Reference | Owns |
| --- | --- |
| `architecture.md` | Project/app architecture, constructors/DI, handler-service-repository boundaries, interfaces, layout, config/slog, customization points, error design, observability, review checklist |
| `routing.md` | Handler/context lifecycle and pooling, router config, route metadata/reversal, precedence, params/wildcards, groups/404s, `Pre`/`Use`, MethodOverride, static/embed files, path-unescaping safety, AutoHandleHEAD |
| `requests.md` | Binding order/sources, DTOs and mass assignment, JSON/XML/form/multipart, empty-body/error mapping, generic/fluent/custom binders, validation 400/422 contract, body limits, upload streaming/cleanup, v5.5 binding changes |
| `responses-and-errors.md` | Response helper map, HEAD/no-body, hooks and committed state, Flush/1xx/Stream/JSONP, cancellation, HTTPError/StatusCode/sentinels, central handler, Problem Details, 499/503/504 mapping |
| `response-envelope.md` | JSON envelope (`data`/`meta`/`error`), single-writer helpers, page/offset pagination (`page`, `per_page`, `total_items`, `total_pages`), validation and offset bounds, request metadata, error codes/details, envelope tests |
| `templates.md` | `Echo.Renderer`, `echo.TemplateRenderer`, custom renderer, precompiled `html/template`, `c.Render`, escaping, renderer errors, `RouteInfo.Reverse`, CSRF template data |
| `cookies.md` | `http.Cookie` + `c.SetCookie`/`c.Cookie`/`c.Cookies`, attributes (`Secure`/`HttpOnly`/`SameSite`/`Path`/expiry), deletion, untrusted cookie validation, CSRF interplay |
| `middleware.md` | Onion/levels/order, Skipper, custom middleware, Recover, RequestID, RequestLogger/slog/allowlisting, CORS, CSRF, Secure/HSTS/CSP, RateLimiter identity/store, BodyLimit/Proxy/Static cautions, KeyAuth/JWT |
| `redirect.md` | Redirect middleware (`Pre`, `RedirectConfig`, scheme trust/host validation, security tests) |
| `auto-tls.md` | Auto TLS (`autocert.Manager`, `StartConfig{TLSConfig}`, custom server, static StartTLS distinction) |
| `gzip.md` | Gzip/Decompress middleware config/defaults, `Vary`/q-values/pre-encoded passthrough, request limits |
| `operations.md` | `StartConfig` fields/timeouts, signal context and graceful drain, TLS/StartTLS clone semantics, trusted IP/scheme extractors/public proxy CIDR, deployment/shutdown coordination, verification |
| `testing.md` | `httptest`/`ServeHTTP`, `echotest`, handler/middleware/security/proxy/stream tests, lifecycle tests with listener channel, fakes/DI, race/vet/build commands, common traps |

`SKILL.md` stays 7,000–9,500 characters; each reference stays 3,500–9,000
characters. All thirteen references are named directly in `SKILL.md`.

`golang-echo` requires the companion `golang` skill installed alongside. There
is no local `go-baseline.md`; Go-level rules are referenced by skill name
(`golang` skill sections such as errors, context, concurrency, security,
testing, configuration, modern Go, modules/tooling, layout). Skill-local
Markdown links and `## Related references` boundary links remain self-contained
and resolve when installed alone.

## Sources and verified versions

Verified 2026-12-25:

- **Go baseline:** Go 1.27.x (repository policy; `errors.AsType`, module `go`
  line is law).
- **Echo v5.5.x:** latest tag **v5.5.0** (published 2026-12-12; changelog dated
  2026-12-11); `version.go` reports `5.5.0`; `go.mod` declares `go 1.25.0`.
  No v5.5.1 tag exists as of 2026-12-25.
- **Docs lag:** stable docs identify as release docs v5.4.4/API source v5.4.4
  (last updated 2026-11-20); `/next/` source commit `5196b9b` is dated
  2026-09-27. Source tag/changelog determine behavior.
- **Unreleased master:** commit `fa5140d` / #3288 (2026-12-20) regenerates the
  CSRF token when the cookie value is empty; not shipped in v5.5.0.
- **Optional companion:** `github.com/go-playground/validator/v10` for
  validation adapter examples; JWT middleware is external
  `github.com/labstack/echo-jwt/v5`; Vue/OpenTelemetry/Prometheus add-ons are
  official-but-separate modules.

Primary sources:

- [Echo v5.5.0 source tag](https://github.com/labstack/echo/tree/v5.5.0),
  [v5.5.0 changelog](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md),
  [v5.5.0 release](https://github.com/labstack/echo/releases/tag/v5.5.0)
- [Echo v5 package API](https://pkg.go.dev/github.com/labstack/echo/v5),
  [v5.5.0 go.mod](https://raw.githubusercontent.com/labstack/echo/v5.5.0/go.mod)
- [README](https://raw.githubusercontent.com/labstack/echo/v5.5.0/README.md),
  [SECURITY](https://raw.githubusercontent.com/labstack/echo/v5.5.0/SECURITY.md),
  [ROADMAP](https://raw.githubusercontent.com/labstack/echo/v5.5.0/ROADMAP.md),
  [API_CHANGES_V5](https://raw.githubusercontent.com/labstack/echo/v5.5.0/API_CHANGES_V5.md)
- [Source: echo.go](https://raw.githubusercontent.com/labstack/echo/v5.5.0/echo.go),
  [router.go](https://raw.githubusercontent.com/labstack/echo/v5.5.0/router.go),
  [server.go](https://raw.githubusercontent.com/labstack/echo/v5.5.0/server.go),
  [context.go](https://raw.githubusercontent.com/labstack/echo/v5.5.0/context.go)
- [Official docs index](https://echo.labstack.com/llms.txt) and pages for
  quickstart, routing, context, binding, request, response, error handling,
  static files, customization, testing, IP address, request scheme, middleware
  selection/CORS/CSRF/Recover/Context Timeout, and graceful shutdown.
- [Maintainer discussion #2995](https://github.com/labstack/echo/discussions/2995)

Corroborating 2026 articles (v5):

- Tomoda Hinata, June 2026 production-operations, binding/validation/error
  design, and middleware guides. Used for production design patterns;
  claims that conflict with v5.5.0 source are corrected (for example validation
  422 vs 400 and `LogURI`/query privacy).

Rejected API guidance:

- OneUptime "How to Build REST APIs in Go with Echo" (2026 dates, but
  `echo/v4` and v4 APIs), DEV "Securing REST APIs in Go" (`echo/v4`,
  `middleware.JWTWithConfig`, `echo.Map`), and older tutorials with removed
  v5 logger/timeout/JWT/context shapes.

## Best-practice decisions

- **Architecture/design:** constructors/factories (`NewServer`, router
  constructors, handler structs with injected interfaces); thin handlers; input
  and output DTOs separated from domain/DB models; domain errors mapped once in
  the HTTP error handler; services do not import Echo; app builds routes and
  middleware before serving; explicit config/logging with `slog`.
- **Routing/context:** `func(c *echo.Context) error`; return errors; never
  retain pooled context; in-request goroutines pass copied values + request
  context, detached work uses `context.WithoutCancel` + timeout; explicit router config
  with `AllowOverwritingRoute: false`; literal group prefix rules; static files
  behind guarded routes with unescaping off; default AutoHandleHEAD off.
- **Request quality:** bind once into DTO; reject mass assignment; return bind
  errors preserving 400/413/415; register one validator; map validation errors
  to 400 or 422 per API contract and hide 5xx details; enforce BodyLimit and
  multipart memory; stream uploads and check per-file size.
- **Response/error quality:** write once; check committed response; clear
  stale representation headers in custom handlers; resolve status via
  `HTTPStatusCoder`/`StatusCode`; no body for HEAD/204/304; wrap causes; hide
  5xx; one error envelope (JSON or RFC 9457 Problem Details); 499/504/503
  mapping explicit; `ContextTimeout` ErrorHandler when preserving 504.
- **Response envelope/pagination:** one JSON shape for every JSON body:
  success `data` + `meta` (`request_id`, list-only `pagination`), errors
  `error` (`code`, safe `message`, optional `details`) + `meta` without `data`;
  HTTP status authoritative; one responder plus central error writer with
  complete `safeMessage`/`errorCode`/`validationDetails` helpers; 204/304/
  HEAD/files/streams/templates stay outside; page/offset defaults `page=1`,
  `per_page=20`, max 100, malformed/out-of-range 400, bounded offset, ceiling
  `total_pages` with 0 for empty, past-end page 200 empty, empty lists `[]`;
  cursor/keyset excluded from this contract.
- **Middleware/security:** Recover first; cheap rejects before auth; CORS via
  `Use` with explicit origins and no wildcard+credentials; CSRF cookie flags
  and Sec-Fetch-Site/token tests; Secure HSTS/CSP explicit; rate-limit identity
  after trusted proxy config; shared store for multi-instance; allowlisted
  structured logs with RequestID; no BodyDump/logging of secrets in production;
  external echo-jwt/v5 with strict validation.
- **Operations:** `StartConfig.Start(ctx, e)` with signal context, explicit
  `BeforeServeFunc` server timeouts, `GracefulTimeout` shorter than
  orchestrator grace and negative disables drain; TLS config clone in v5.5.0;
  IP and scheme extractors configured independently from trusted proxy CIDRs;
  never legacy extractors in production; test `httptest.NewRequest` proxy
  RemoteAddr.
- **Examples/Go floor:** examples use neutral `Resource`/`Item`/`Name`/`Tags`
  placeholders rather than service-specific domains; each reference includes a
  paired `// Bad` / `// Good` generic Go example; partial snippets label
  external application types/context; Go 1.27 idioms (`errors.AsType`,
  `testing.T.Context`, `any`) are used instead of older forms.
- **Testing:** full-stack `ServeHTTP` tests for routing/middleware/errors,
  `echotest` for handler-focused tests, fresh constructor per test, table
  tests, race, listener-address channel lifecycle tests (no sleeps), compiled
  fixture against Go 1.27.x + Echo v5.5.0.

## Rejected stale guidance

- Any v4 import/handler/logger/timeout/JWT/context/route/shutdown API as
  working code; v4 appears only in the marked do-not-write table.
- Treating stable docs as current without checking the v5.5.0 tag.
- Claiming Echo v5.5.0 requires Go 1.27; Echo declares `go 1.25.0`, while our
  repository policy requires Go 1.27.x.
- Hard coding validation 400 as the only valid status; 422 is acceptable when
  part of the repository/API contract, and only validation errors should map as
  validation failures while other errors remain 500.
- Logging full URIs/query strings, headers, or bodies by default; query/header
  values can contain tokens.
- Using `LogValuesFunc`-less `RequestLogger` (errors/panics), legacy extractors,
  wildcard CORS with credentials, or static middleware under route guards.
- Assuming `StartTLS` mutates caller `TLSConfig` (v5.5.0 clones it) or that
  `c.Response()` can be asserted directly to `*echo.Response` (use
  `UnwrapResponse`).

## Testing and verification

- Baseline RED evaluation of the old v5.4.7 skill is recorded in ignored
  `.superpowers/research/echo/baseline-evals.md`; it missed v5.5.0 behavior
  changes, CSRF ErrorHandler nil/200 behavior, AutoHandleHEAD header semantics,
  `httptest` proxy config, validation 400/422 choice, and custom error-handler
  header cleanup.
- Compile fixture `.plans/fixtures/echo-v2/` (ignored) passed with Go 1.27.4,
  Echo v5.5.0, validator/v10 v10.28.0, and `golang.org/x/crypto` (autocert):
  `gofmt -l .` clean, `go vet ./...` pass, and all 30 top-level tests (plus
  table subtests) pass under `go test -v -count=1 -race ./...`; evidence in
  `.plans/evidence-echo-v2.md`.
- Fresh-agent after-eval (same 10 prompts as baseline) answered all v5.5.0,
  CORS/CSRF, trusted proxy, RequestLogger, validation-contract, and custom
  error-handler questions correctly; baseline gaps closed. Trigger routing
  routed Echo prompts to `golang-echo` and ordinary Go away from Echo; raw
  output in `.superpowers/research/echo/after-evals.md`.
- Scope expansion split Templates, Cookies, Redirects, Auto TLS, and
  Gzip/Decompress into dedicated flat references (`templates.md`, `cookies.md`,
  `redirect.md`, `auto-tls.md`, `gzip.md`); SSE and WebSocket were explicitly
  kept out of `golang-echo`; manual checks reject those terms in Echo files.
  Route and documentation counts were updated, and the fixture grew to 26
  tests.
- Response-envelope expansion added the 13th reference
  `response-envelope.md` for the `data`/`meta`/`error` JSON contract and
  page/offset pagination; the layout contract requires 13 flat Echo references, and the
  compile fixture covers envelope shapes, pagination defaults/bounds, empty and
  past-end pages, central error output, and body-less responses. A fresh-agent
  retrieval check answered the envelope, error, pagination, and test questions
  correctly and confirmed cursor pagination is excluded.
- Review hardening replaced project-specific examples with neutral
  `Resource`/`Name`/`Tags` patterns; corrected `RequestLoggerConfig` fields
  (`RequestLoggerValues.Error` is automatic), wired validator registration into
  architecture/test examples, gated custom-handler 5xx messages, clarified
  `DefaultHTTPErrorHandler(false)`/`ProblemDetailsHTTPErrorHandler(false)`
  exposure, distinguished scalar generics from plural value helpers, fixed
  `Routes.Reverse` signature/error handling, bounded lifecycle test waits, and
  clarified `ListenerAddrFunc` reports the bound address.
- Review-fix pass (2026-12-25) fixed CSRF `ErrorHandler` semantics (nil handler
  returns 403; custom nil-return yields empty 200), auto TLS explicit
  `MinVersion` and HTTP-01 `m.HTTPHandler`, Decompress malformed-body mapping
  and Decompressor caveat, background-context guidance, architecture/envelope
  consistency, and minor accuracy fixes; deduplicated overlapping ownership and
  added `## Related references` plus paired generic bad/good Go code to all 13
  references. The former gate script and CI workflow were removed on 2026-12-25;
  verification now uses manual structure/link/budget/v4 checks and the compile
  fixture.
- Independent review found no critical issues; its important fixes were applied:
  corrected proxy/scheme trust wording, fixed `RouteInfo.Reverse` examples, added
  full envelope `newErrorHandler` wiring, and registered validator JSON-tag names
  so validation details use API field names. Minor accuracy, related-reference
  ordering, docs hygiene, and fixture coverage gaps were also fixed.
- Final verification after the review-fix pass: fixture `.plans/fixtures/echo-v2/`
  has 37 top-level tests (plus subtests), `gofmt -l .` clean, `go vet ./...`
  pass, `go test -count=1 -race ./...` pass, `git diff --check` clean; manual
  checks confirm 13 flat references, budgets, heading order, 1–2 related links
  in canonical order, bad/good code blocks, no v4 Echo APIs, and no SSE/WebSocket
  content.

## Consequences

- Echo tasks load a focused `SKILL.md` plus one reference instead of a tree
  index plus a topic; design/patterns now have a first-class home.
- `golang-echo` depends on the companion `golang` skill for Go-level rules,
  eliminating a duplicated baseline and its drift risk.
- Thirteen topic files add maintenance surface but each owns a distinct concern
  and stays within the 3,500–9,000 character budget; related-reference sections
  and paired bad/good examples make boundaries and review patterns explicit.
- Future Echo updates can be applied to the owning reference without changing
  the flat layout or routing contract.
