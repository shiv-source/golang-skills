---
title: "Echo v5 library tree: dedicated routing, middleware, and operations references"
kind: design
status: implemented
createdAt: 2026-11-26
updatedAt: 2026-11-26
tags:
  - design
  - golang
  - skills
  - echo
description: "Split the 9,000-character Echo reference into a routed index and five v5-only topic files, with verified APIs and production failure modes."
depends_on:
  - design/golang-skill-v2.md
---

# Echo v5 library tree: dedicated routing, middleware, and operations references

- **Owner:** repo maintainer
- **Reviewers:** implementation review
- **Approved:** 2026-11-26
- **Last verified:** 2026-11-26 (Echo v5.4.7, Go 1.27.4)

> Update 2026-12-25: `golang-echo` was rewritten as flat Echo-only v5.5.x
> references with no tree `index.md` and no `go-baseline.md`; see
> [Echo skill v2](echo-skill-v2.md).

## Summary

- The pre-split `skills/golang/references/echo/index.md` was 8,983 characters
  against a 9,000 cap and compressed routing, binding, errors, middleware,
  lifecycle, and tests into one pass.
- Replace it with a six-file tree: a 1,500–3,500-character **navigation index**
  (delivered at 3,492) and five topic files. The index is not a content
  reference; an Echo task loads the index plus exactly one topic file.
- Write **Echo v5 only**. Echo v4 appears only in the index's
  `## Bad to good` table as compile-breaking do-not-write rows paired with the
  v5 replacement.
- Add the failure modes agents currently miss: HEAD defaults, context pooling,
  double writes, 404/405 sentinels, timeout/SSE interaction, route overwrite,
  proxy trust, static-file guards, and multipart limits.
- Keep framework-neutral server, security, telemetry, and error taxonomy rules
  in their existing owners and link them from the tree.

## Context and problem

The v2 skill made Echo a library tree and moved all Echo guidance into one
`index.md` (`docs/design/golang-skill-v2.md`, `### Third-party library trees`).
That was correct for the migration, but the file is at its ceiling:

| Evidence | Observed |
| --- | --- |
| `skills/golang/references/echo/index.md` | 8,983 characters pre-split; cap 9,000 |
| Former gate script (removed 2026-12-25) | every reference 3,500–9,000; no tree-subfile category |
| Echo module | v5.4.7, `GoVersion: 1.25.0`, published 2026-11-20 |
| Official docs | v5.4.4 pages, last updated 2026-11-20; they lag the module |
| Current Echo fixtures | 11 tests in `.plans/fixtures/golang-v2/echo` |

Three forces make the compression costly:

1. **v5 broke the API surface.** `Context` is a struct, handlers take
   `*echo.Context`, logging is `log/slog`, `middleware.Logger` and
   `middleware.Timeout` are gone, CORS is variadic, and shutdown configuration
   moved to `StartConfig` (`API_CHANGES_V5.md`; Echo README). Most public
   material still shows v4.
2. **The file cannot grow.** Any new rule requires deleting another. Middleware
   order is one sentence; HEAD behavior, static-file guards, multipart limits,
   SSE timeouts, and proxy trust are absent or one line.
3. **Echo decisions cross boundaries.** Binding order, body limits, error
   mapping, request IDs, TLS, and telemetry each touch another reference. One
   file forces either duplication or omission.

## Goals

- Give an agent one Echo-specific topic file for the task at hand: routing,
  requests, responses and errors, middleware, or operations.
- Make every v5 API name, signature, default, and status exact, with provenance
  from the pinned module and official docs.
- Encode production failure modes as hard rules and bad-to-good rows, not prose.
- Preserve the load budget: `SKILL.md` → index → one topic; at most one
  additional owner file when a named boundary requires it.
- Keep the index 1,500–3,500 and every topic 3,500–7,500.

## Non-goals

- Echo v4 compatibility, migration shims, or v4 code presented as acceptable.
- A full framework tutorial, every middleware field, or every response helper.
- Duplicating `http-services.md` server basics, `security.md` policy,
  `observability.md` telemetry design, `troubleshooting.md` diagnosis, or
  `errors.md` taxonomy.
- OpenAPI generation, templating engines, WebSocket libraries, Echo Pro, or
  commercial support.
- Changing the 22 top-level reference count or non-Echo routes.

## Requirements

| ID | Requirement | Acceptance |
| --- | --- | --- |
| E1 | v5-only | No v4 handler, logger, binder, route API, or lifecycle pattern outside the index do-not-write table |
| E2 | One routed entry | `SKILL.md` names only `references/echo/index.md`; the index names every topic file |
| E3 | Exact APIs | Every symbol, signature, default, and status matches v5.4.7 source; defaults have a source or fixture citation |
| E4 | Task routing | Index maps each Echo task to exactly one topic file |
| E5 | Contract | Every file has title, `## Read this when`, `**Version:**`, `## Hard rules`, `## Bad to good`, `## Checklist` or `## Verify`, and ends with `## Sources` |
| E6 | Budgets | Index 1,500–3,500 (accepted range); topics 3,500–7,500 so a normal task stays under 20,000 with `SKILL.md`; hard cap 9,000 |
| E7 | Ownership | One owner per rule; tree siblings link `../<name>.md`; index siblings link `<name>.md` |
| E8 | Evidence | Existing Echo fixtures extended and passing on Go 1.27.4 with Echo v5.4.7 |
| E9 | Gate | Verifier accepts tree subfiles, enforces router-index budgets, checks tree pointers, anchors, contract order, tree shape, and the v4 scan |
| E10 | Docs | Parent design (including its load table and route fixtures), `AGENTS.md`, `README.md`, review checklist, and `docs/index.md` name the final tree |
| E11 | Load model | Index is navigation, not a counted reference; topic is the primary; one boundary owner is the secondary |
| E12 | Rollback | One revert restores content, gate, and docs; the gate passes on the reverted tree |

## Decision

Adopt this tree:

| File | Budget | Owns | Must not own |
| --- | --- | --- | --- |
| `echo/index.md` | 1,500–3,500 | Version, five compile-breaking floor rules, v4 do-not-write table, task map, checklist | Topic depth, full handler example |
| `echo/routing.md` | 3,500–7,500 | Engine and `NewWithConfig`, groups, params, wildcards, precedence, 404/405, `Pre`/`Use`, route metadata, static files | Binding, response helpers, process lifecycle |
| `echo/requests.md` | 3,500–7,500 | Bind order and APIs, DTOs, validation, content types, body and multipart limits, uploads | Response writing, error taxonomy |
| `echo/responses-and-errors.md` | 3,500–7,500 | Response helpers, HEAD/204/304, streaming/SSE, committed responses, `HTTPError`, error handler, status mapping, problem details | Server lifecycle, client classification |
| `echo/middleware.md` | 3,500–7,500 | Levels, order, core catalogue, skipper, CORS/CSRF/Secure, request-ID trust, rate-limit identity, RequestLogger config | TLS wiring, telemetry schema |
| `echo/operations.md` | 3,500–7,500 | `StartConfig`, timeouts, TLS wiring, graceful shutdown, proxy IP/scheme, Echo tests, logging hook link | Routing, binding, response format |

The index is a **navigation layer**, not a counted reference. Normal Echo work:
`SKILL.md` + index + one topic. A named boundary (for example, security policy
or telemetry schema) may add exactly one owner file; the index itself does not
consume the one-secondary budget.

Normal-task maximum load: `SKILL.md` 8,530 + index 3,500 + topic 7,500 =
19,530 gate characters, inside the parent design's 12,000–20,000 per-task
ceiling. A named boundary may add one owner file up to 9,000; that is the
review exception, not the normal load. The 9,000 global cap still applies to
non-Echo references; the Echo tree self-imposes 7,500 for topics.

The index's five floor rules are fixed:

1. Handlers are `func(c *echo.Context) error`; return errors and do not retain
   the pooled context.
2. Use `c.Request().Context()` downstream; never `context.Background()`.
3. Bind into a request DTO; register one validator. Bind errors stay
   400/413/415; only validator `ValidationErrors` map to 400.
4. One `HTTPErrorHandler`; status comes from `echo.StatusCode`; 404/405 are
   sentinels, not `*HTTPError`.
5. Serve with `StartConfig`; set timeouts and `GracefulTimeout`; `e.Start` is
   demo-only.

"Cheap rejects" means work that can fail before authentication or business
logic: CORS preflight, CSRF, rate limit, body size, and method/path routing.
Authentication and database work run after those checks.

The tree contains exactly six files: `index.md`, `routing.md`, `requests.md`,
`responses-and-errors.md`, `middleware.md`, and `operations.md`.

## Options and trade-offs

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| Keep one 9,000-character file | No routing change; smallest diff | No room; current gaps stay; additions evict rules | Rejected |
| Split only middleware | Recovers headroom; one new file | Routing, requests, responses, and operations stay compressed | Rejected |
| Six-file tree (chosen) | One file per task; room for v5 depth; index is a true router | More links; gate and policy need a tree-index category | Accepted |
| One file per API area | Maximum depth | Over-fragmentation; index becomes a directory; ownership blurs | Rejected |

## Architecture and data flow

```mermaid
flowchart TD
    A["SKILL.md: build or review Echo"] --> B["echo/index.md (navigation)"]
    B --> C{"Task"}
    C -->|routes, groups, static| D["echo/routing.md"]
    C -->|bind, validate, upload| E["echo/requests.md"]
    C -->|response, HEAD, HTTPError| F["echo/responses-and-errors.md"]
    C -->|order, CORS, CSRF, limits| G["echo/middleware.md"]
    C -->|startup, shutdown, proxy, tests| H["echo/operations.md"]
    D --> I["../security.md"]
    E --> J["../security.md"]
    F --> K["../errors.md"]
    G --> L["../security.md, ../observability.md"]
    H --> M["../observability.md, ../troubleshooting.md"]
```

The index is always loaded; exactly one topic follows. Only a named boundary
adds one owner file.

## Interfaces and contracts

### Loading contract

- `SKILL.md` routes Echo work to `references/echo/index.md` and nothing deeper.
- The index maps tasks to one topic file. A topic file never routes to a peer as
  a second primary.
- One primary topic per task; one additional owner only for a named boundary
  (security policy, telemetry schema, error taxonomy, diagnosis).
- The index is navigation and is excluded from the one-secondary count.

### Reference contract

Every file follows the v2 contract in order: title, `## Read this when`,
`**Version:**`, `## Hard rules`, body, `## Bad to good`, `## Checklist` or
`## Verify`, and a final `## Sources`. The index's `## Bad to good` table is the
only v4 material and carries a marker comment for the retired-term scan.

### Version contract

- Pin the latest stable v5 patch at implementation time. v5.4.7 is verified for
  this design (`go list -m -json`: `GoVersion 1.25.0`, published 2026-11-20).
- Re-resolve `go list -m -versions github.com/labstack/echo/v5` before writing;
  if a newer stable v5 exists, pin it and re-verify the delta.
- State both versions: the application targets Go 1.27.x; Echo v5.4.7 declares
  `go 1.25.0`. A dependency's lower `go` directive is not a compatibility
  branch and must not be edited or used to downgrade the application.
- Official docs may lag the module (site v5.4.4 vs module v5.4.7). Cite the tag
  for APIs and the docs for guidance; record both dates.

### Gate contract

Former gate script (removed 2026-12-25) changes:

1. **Routing:** keep the existing "every reference named in `SKILL.md`" check
   for all trees that have no sibling files. For a tree with an `index.md` plus
   siblings, skip only that tree's subfiles in the `SKILL.md` check and require
   each subfile to be named in its `index.md`. Do not skip unrelated depth-2
   trees: react-next's `core/`, `next/`, and `standards/` keep the current
   check. Assert that `SKILL.md` names only `references/echo/index.md` among
   Echo paths.
2. **Budgets:** a **router index** (an `index.md` with at least one sibling
   `.md` in the same directory) is 1,500–3,500; a sole `index.md` and every
   other reference are 3,500–9,000; catalog stays 1,500–3,500. This preserves
   Cobra's 8,226-character sole index until it is split. Echo topics are held
   to 3,500–7,500 by a tree-specific check.
3. **Tree pointers:** inside `references/<tree>/*.md`, a backticked
   `<name>.md` or `<name>.md#anchor` that is not a tree sibling must use `../`;
   `SKILL.md` and `AGENTS.md` are excluded from this rule and their rewritten
   target must exist. From the tree, `SKILL.md` is `../../SKILL.md`.
4. **Anchors:** validate every relative `path.md#anchor` against headings.
5. **v4 scan:** scan topic files for `(^|[^*])echo\.Context([^A-Za-z]|$)`,
   `middleware.Logger`, `middleware.Timeout`, `middleware.JWT`,
   `middleware.LoggerWithConfig`, `middleware.TimeoutWithConfig`, `e.Routes()`,
   `c.FormParam`, `StartAutoTLS`, `e.StartTLS`, `e.StartH2Server`, and
   `c.Response().Committed`. In the index, scan only the region outside the
   marker-delimited `## Bad to good` table.
6. **Contract:** enforce ordered headings for `references/echo/*.md`:
   `## Read this when`, `**Version:**`, `## Hard rules`, `## Bad to good`,
   `## Checklist` or `## Verify`, `## Sources`, with `## Sources` last.
7. **Tree shape:** `skills/golang/references/echo/` contains exactly six
   top-level `.md` files, and `operations.md` contains a `## Tests` heading
   when `#tests` is linked.

`AGENTS.md`, `README.md`, and the v2 design gain the tree-index budget
(1,500–3,500), the "index is navigation" rule, and the reachability wording
"reachable from `SKILL.md` via the tree index" so policy and gate agree.

### Ownership matrix

| Concern | Owner |
| --- | --- |
| TLS, header, secret, and input-limit policy | `../security.md` |
| Echo TLS wiring, `StartConfig`, timeouts, shutdown | `echo/operations.md` |
| Echo binder, `BodyLimit`, `FormParseMaxMemory`, uploads | `echo/requests.md` |
| Route tree, groups, `e.Static`/`StaticFS`, guards | `echo/routing.md` |
| Middleware order and RequestLogger configuration | `echo/middleware.md` |
| Startup/shutdown logging hook | `echo/operations.md` links `../observability.md` and `echo/middleware.md` |
| CORS/CSRF/Secure configuration | `echo/middleware.md`; policy in `../security.md` |
| HTTP status mapping and `HTTPError` handling | `echo/responses-and-errors.md` |
| Error taxonomy and `%w` rules | `../errors.md` |
| Log schema, metrics, traces | `../observability.md` |
| Diagnosis and profiles | `../troubleshooting.md` |
| Stdlib server and client | `../http-services.md`, `../http-operations.md` |
| Echo test mechanics (`echotest`, `ServeHTTP`, shutdown) | `echo/operations.md#tests` |
| General test design (tables, fuzz, `synctest`) | `../testing.md`; an Echo task names one primary |

## Echo v5 best-practice coverage

This table is the content contract for the topic files; each row becomes a hard
rule, a bad-to-good row, or a checklist item.

| Area | File | Must state |
| --- | --- | --- |
| Handler and context | routing | `func(*echo.Context) error`; pooled context; no retention; goroutine handoff via request context or channel |
| Routing | routing | static → param → wildcard; `Any` vs method route; `RouteInfo`/`Routes`; `e.Router().Routes()`; `Reverse`; `echo.New()` sets `AllowOverwritingRoute` true, so duplicates overwrite; a custom `RouterConfig` defaults false |
| Router config | routing | `NewWithConfig(Config{Router: NewRouter(RouterConfig{AllowOverwritingRoute: true, AutoHandleHEAD: true})})`; `RouterConfig` owns both fields and the 404/405 handlers; `Config` owns `NoGroupAutoRegister404Routes`, `FormParseMaxMemory`, `EnablePathUnescapingStaticFiles`; with a custom router, set overwrite behavior explicitly or a duplicate route panics in `Echo.Add` |
| Groups | routing | nested groups; group middleware runs for unmatched group paths; auth boundaries; group-static guards |
| Pre-routing | routing | `Rewrite`, `MethodOverride` (POST only, forbidden methods), `AddTrailingSlash`/`RemoveTrailingSlash`; `Pre` vs `Use` |
| Static files | routing | `e.Use(middleware.Static(...))` runs before route guards; `e.Static`/`StaticFS` behind guards; `middleware.StaticConfig.EnablePathUnescaping` (default false), `Config.EnablePathUnescapingStaticFiles` (default false), and `RouterConfig.UnescapePathParamValues` are three separate knobs; `MustSubFS`; HTML5 404 behavior |
| Binding | requests | path → query (`GET`/`DELETE`/`HEAD`/`QUERY`) → body; headers excluded; `BindBody`/`BindQueryParams`/`BindPathValues`/`BindHeaders`; empty body leaves zero values |
| Bind errors | requests | 400 malformed, 413 body limit, 415 only for a non-empty unsupported body; DTO separation; no business-struct binding |
| Validation | requests | `Validator`/`ValidateCtx`; only `ValidationErrors` → 400; unregistered validator → 500 |
| Limits | requests | `BodyLimit` reads Content-Length and actual bytes; `FormParseMaxMemory` 32 MB default; multipart spills to disk; set both |
| Responses | responses | `JSON`/`Stream`/`Blob`/`File`/`Attachment`/`Inline`/`NoContent`/`Redirect`; large payloads stream |
| HEAD and no-body | responses | `AutoHandleHEAD` off by default; HEAD to GET-only route is 405; `Any` not wrapped; use explicit `e.HEAD`; use `NoContent` for HEAD/204/304; error handler HEAD branch |
| Hooks | responses | `Before` before first commit; `After` after every `Write`; `NoContent` may never run `After` |
| Errors | responses | `HTTPError`/`NewHTTPError`/`Wrap`; `StatusCode`/`HTTPStatusCoder`; 404/405 sentinels are not `*HTTPError`; committed check; hide 5xx detail |
| Problem details | responses | `ProblemDetailsHTTPErrorHandler`/`ProblemError` as the v5-native RFC 9457 option, or a documented custom envelope; the built-in handler does not log, so add a logging wrapper for 5xx |
| Cancellation | responses | 499 for canceled, 504 for deadline; `ContextTimeout` default rewrites deadline to 503; override its `ErrorHandler` to preserve 499/504 |
| SSE and streaming | responses | `WriteTimeout = 0` or per-request deadline; flush via `ResponseController`; skip global `ContextTimeout`; disconnect on request context |
| Middleware levels | middleware | `Use`, `Group.Use`, route middleware; onion order; skipper; custom signature |
| Middleware order | middleware | `Recover` outermost; `RequestID`; `RequestLogger` (careful with `HandleError`); `Secure`; `CORS`; `CSRF`; `RateLimiter`; `BodyLimit`; `ContextTimeout`; auth; `Gzip`; cheap rejects (CORS preflight, rate limit, body size) run before expensive auth; `ContextTimeout` per-route for SSE |
| Request logger | middleware | `LogValuesFunc` mandatory; `HandleError` commits the response; enable only needed `Log*` fields; no PII |
| Request ID | middleware | copies `X-Request-Id`; sets response header only; no context value; trust only behind an overwriting proxy; attach logger via `RequestIDHandler`; generate with Echo's 32-character default or stdlib `uuid.NewV7().String()` (never `math/rand`) |
| CORS | middleware | `Use` not `Pre`; before auth/CSRF; explicit origins; zero origins panics; `*` + credentials is refused; `ToMiddleware` returns an error |
| CSRF | middleware | `same-origin`/`none` allowed; `same-site` and `cross-site` are 403 unless `TrustedOrigins` or `AllowSecFetchSiteFunc` allows; token fallback only when `Sec-Fetch-Site` is absent; cookie Secure/HTTPOnly/SameSite |
| Secure headers | middleware | HSTS and CSP are off by default; HSTS only over HTTPS; set explicit values |
| Rate limiting | middleware | default identifier is `RealIP`; set explicit extractor or `IPExtractor`; `DenyHandler`; proxy trap |
| Proxy trust | operations | `RealIP` direct by default; `Scheme` trusts forwarded headers only from loopback/link-local/private/unix; public proxy needs `TrustIPRange`; separate IP and scheme decisions |
| Server lifecycle | operations | `StartConfig`; `ReadTimeout` 30 s default; `WriteTimeout` unset; `GracefulTimeout` 0 means 10 s, negative disables the shutdown goroutine; shutdown is attempted for up to the timeout and `OnShutdownError` reports failure; `e.Start` is demo-only |
| TLS | operations | `StartConfig.StartTLS` paths or bytes; TLS 1.2 floor when `TLSConfig` is nil; a supplied `TLSConfig` must set `MinVersion`; HSTS depends on scheme |
| Testing | operations | `echotest.ContextConfig`; `ServeHTTP`; middleware tests; random port + `ListenerAddrFunc`; cancel and assert shutdown; `-race` |
| Security edges | middleware | JSONP can leak authenticated data; `BodyDump` can log secrets; `Secure` does not imply CSP |

## Security, privacy, and secrets

- `../security.md` owns TLS policy, secrets, input limits, injection, and general
  header policy. The Echo tree owns only Echo API behavior and links the owner.
- `middleware.md` states CORS wildcard/credentials refusal, CSRF behavior,
  `Secure` defaults, and request-ID trust.
- `operations.md` states `IPExtractor`/`SchemeExtractor` and TLS wiring.
- No example logs tokens, cookies, authorization headers, bodies, or personal
  data. `BodyDump` and JSONP carry explicit warnings.

## Migration and rollout

1. Write `index.md` as the router and move existing sections into `routing.md`,
   `requests.md`, and `responses-and-errors.md`; do not copy them.
2. Add `middleware.md` and `operations.md` with the v5 catalogue and lifecycle.
3. Update the verifier per the gate contract; add the tree-index budget and the
   "index is navigation / reachable via the tree index" wording to `AGENTS.md`,
   `README.md`, and the v2 design; reconcile the v2 design's 3,500–9,000 and
   1,500–3,500 index lines and its per-task load table (`golang-skill-v2.md`,
   `Expected examples`) with the new index + topic ranges.
4. Update `skills/golang/references/review-checklist.md` Echo rows, `README.md`
   counts and budget text, `docs/design/golang-skill-v2.md` file map and route
   fixtures, and `docs/index.md`.
5. Extend `.plans/fixtures/golang-v2/echo` with HEAD, double-write, bind-error,
   multipart, middleware-order, shutdown, and default-assertion tests.
6. Run the gate, budgets, anchors, `go doc`, `go test`, `go vet`, and
   `go test -race`.
7. Add this record's row to `docs/index.md` and mark it `implemented` only after
   the checks pass.

Rollback is one revert of the content, gate, and docs commit, followed by
the former gate script (removed 2026-12-25).

## Testing and evidence

| Check | Command | Expected |
| --- | --- | --- |
| Gate | former gate script (removed 2026-12-25) | historical `verify: pass`; tree links resolve |
| Budgets | Python length check over `references/echo/*.md` | index 1,500–3,500; topics 3,500–7,500 |
| Routing | Python assertion over `SKILL.md` and `echo/index.md` | `SKILL.md` contains no Echo path except `echo/index.md`; index names all five |
| Signatures | `go doc` per symbol in `.plans/fixtures/golang-v2` | every symbol exists with the stated signature |
| Defaults | fixture assertions in `.plans/fixtures/golang-v2/echo` | 30 s `ReadTimeout`; zero `WriteTimeout`; 32 MB form memory; 503 timeout rewrite; CORS panic; HEAD 405 default |
| Fixtures | `go test -count=1 ./...` | all packages pass |
| Race | `go test -count=1 -race ./...` | clean |
| Vet | `go vet ./...` | clean |
| Anchors | link checker with heading validation | every relative anchor resolves |
| v4 scan | verifier over topic files and the index outside its table | no v4 API outside the marked table |

Current baseline: `verify: pass`, 22 top-level references, 2 trees, 6 catalog
files, 8,530-character `SKILL.md`, and 9 fixture packages passing on Go 1.27.4.
The fixture module is local, git-ignored evidence; it is not run by the tracked
gate, so the report must label it as local evidence rather than a CI check.

Implementation result (2026-11-26): `verify: pass` with six Echo files — index
3,492 characters and five topics from 7,269 to 7,496 — and the local fixture
module passing `go test`, `go vet`, and `go test -race` on Go 1.27.4 with Echo
v5.4.7.

Default assertions to add:

- `TestStartConfigDefaults`: `BeforeServeFunc` sees `ReadTimeout == 30s` and
  `WriteTimeout == 0`; `GracefulTimeout` zero behaves as 10 s.
- `TestDefaultContextTimeoutRewritesDeadlineTo503`: the default handler rewrites
  a deadline to 503; `TestDeadlineServiceCallIs504` covers a custom
  `ErrorHandler` that preserves 504.
- `TestFormParseMaxMemoryOverride`: a 1-byte `FormParseMaxMemory` override
  spills a small file part to disk; `TestFormParseMaxMemoryDefaultSource` pins
  the unexported 32 MB default from the module source.
- `TestFormFileIgnoresFormParseMaxMemory`: under a 1-byte
  `FormParseMaxMemory`, `c.FormFile` keeps a small part in memory until
  `c.MultipartForm` parses the form first, then the same part spills.
- `TestCORSRejectsWildcardCredentials`:
  `CORSWithConfig(CORSConfig{AllowOrigins: []string{"*"}, AllowCredentials: true})`
  panics and `ToMiddleware` returns an error.
- `TestHEADDefault405`: a GET-only route returns 405 for HEAD; an explicit
  `e.HEAD` route returns 200 with no body.

Route fixtures (fresh read-only agent per prompt; record the exact files):

| Prompt | Expected |
| --- | --- |
| Add a grouped `/admin` route with auth | index + `routing.md`; no binding file |
| Return 201 with JSON and handle a service error | index + `responses-and-errors.md` |
| Bind JSON, validate, and cap upload size | index + `requests.md` |
| Add CORS for one browser origin | index + `middleware.md`; `../security.md` only if policy is asked |
| Diagnose HEAD returning 405 | index + `responses-and-errors.md` |
| Add graceful shutdown and trusted-proxy IPs | index + `operations.md` |
| Test a handler with `echotest` | index + `operations.md#tests` |
| Review an Echo security change | `review-checklist.md` + index + `../security.md` + at most one finding-driven owner. Observed run: a prompt spanning request IDs, proxies, and CORS loaded `middleware.md` and `operations.md`; record the second owner as a cross-layer finding |

## Risks

| Risk | Likelihood | Impact | Mitigation | Owner |
| --- | --- | --- | --- | --- |
| Docs lag module and an API is wrong | Medium | High | `go doc` against v5.4.7; source-line defaults; cite tag and docs date | implementer |
| v4 snippets leak into topic files | Medium | High | v4 only in index table; marker; topic-only retired scan | reviewer |
| Rules duplicate across topics | Medium | Medium | Ownership matrix; `../` links; duplication review | reviewer |
| Topic exceeds 9,000 | Medium | Medium | Budget gate; split by sub-concern, never drop a rule | implementer |
| Tree links break because roots differ | Medium | High | `../` from tree; index uses `<name>.md`; pointer and anchor gates | reviewer |
| Middleware order is read as official | Low | Medium | State it is a defensible default derived from semantics, not a docs mandate | writer |
| Index becomes a second rule book | Medium | Medium | Navigation only; five floor rules; no full example | writer |
| Fixtures drift from references | Medium | Medium | Fixture tests exercise each corrected rule; rerun after edits | implementer |

## Open questions

None. The review questions are resolved:

| Question | Decision |
| --- | --- |
| Pin v5.4.7 or the newest stable v5? | Pin the newest stable v5 at implementation; start from v5.4.7 and re-resolve |
| Does SSE belong in responses or operations? | `responses-and-errors.md`; `operations.md` links the `WriteTimeout` rule |
| Should the index carry a full handler example? | No; signatures plus one six-line route snippet |

## References

- [golang skill v2 design](golang-skill-v2.md)
- [Echo v5 package](https://pkg.go.dev/github.com/labstack/echo/v5)
- [Echo repository, tag v5.4.7](https://github.com/labstack/echo/tree/v5.4.7)
- [Echo v5 API changes](https://github.com/labstack/echo/blob/v5.4.7/API_CHANGES_V5.md)
- [Routing](https://echo.labstack.com/guide/routing/)
- [Context](https://echo.labstack.com/guide/context/)
- [Binding](https://echo.labstack.com/guide/binding/)
- [Error handling](https://echo.labstack.com/guide/error-handling/)
- [Response](https://echo.labstack.com/guide/response/)
- [Serving static files](https://echo.labstack.com/guide/static-files/)
- [Testing](https://echo.labstack.com/guide/testing/)
- [IP address](https://echo.labstack.com/guide/ip-address/)
- [Request scheme and trusted proxies](https://echo.labstack.com/guide/request-scheme/)
- [Middleware catalogue](https://echo.labstack.com/middleware/)
- [Body Limit](https://echo.labstack.com/middleware/body-limit/)
- [Context Timeout](https://echo.labstack.com/middleware/context-timeout/)
- [CORS](https://echo.labstack.com/middleware/cors/)
- [CSRF](https://echo.labstack.com/middleware/csrf/)
- [Request ID](https://echo.labstack.com/middleware/request-id/)
- [Request Logger](https://echo.labstack.com/middleware/logger/)
- [Recover](https://echo.labstack.com/middleware/recover/)
- [Secure](https://echo.labstack.com/middleware/secure/)
- [Static](https://echo.labstack.com/middleware/static/)
- [Rate Limiter](https://echo.labstack.com/middleware/rate-limiter/)
- [Method Override](https://echo.labstack.com/middleware/method-override/)
- [Rewrite](https://echo.labstack.com/middleware/rewrite/)
- [Trailing Slash](https://echo.labstack.com/middleware/trailing-slash/)
- [Body Dump](https://echo.labstack.com/middleware/body-dump/)
- [JWT (external module)](https://echo.labstack.com/middleware/jwt/)
- [Graceful shutdown](https://echo.labstack.com/cookbook/graceful-shutdown/)
- [Server-sent events](https://echo.labstack.com/cookbook/sse/)
- [Streaming response](https://echo.labstack.com/cookbook/streaming-response/)
- [Problem details handler](https://pkg.go.dev/github.com/labstack/echo/v5#ProblemDetailsHTTPErrorHandler)
- [RFC 9457 problem details](https://www.rfc-editor.org/rfc/rfc9457)
- [Echo changelog](https://github.com/labstack/echo/blob/v5.4.7/CHANGELOG.md)
- Community: [Echo middleware production guide](https://tomodahinata.com/en/blog/go-echo-middleware-cors-csrf-jwt-rate-limit-security-guide),
  used only for the middleware-order failure mode; its order is attributed, not
  treated as an official mandate.
