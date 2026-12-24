---
name: golang-echo
description: Use when building, modifying, or reviewing an Echo v5 web service or handler, including Echo routing, groups, binding, validation, responses, SSE, error handling, middleware, CORS, CSRF, rate limits, graceful shutdown, TLS, trusted proxies, or Echo tests in a Go 1.27.x project.
---

# Echo v5 on Go 1.27

## Version policy

**Go 1.27.x only. The module's `go` line is law.** Read `go.mod` first.

- A module below 1.27 gets an upgrade recommendation, not a compatibility
  layer. Never downgrade the `go` line or add build-tag shims.
- **Echo v5 only.** This skill targets Echo v5.4.7 and its v5 API. Echo v4
  handlers, middleware, context, and lifecycle calls are compile-breaking; the
  v4 table is in `references/echo/index.md` and is the only place v4 shapes may
  appear.
- Do not copy v4 patterns from older tutorials or model memory. Verify every
  Echo API name against the pinned tag before writing it.
- For a review-only task, report a below-1.27 module as an upgrade prerequisite,
  then review the changed Echo code against 1.27 and v5. Existing repository
  naming, layout, and style win for untouched code.

## Project check

Before writing:

1. Read `go.mod` and confirm the Go line is `1.27.x` and the Echo import is
   `github.com/labstack/echo/v5`.
2. Read the existing router setup, middleware chain, handlers, DTOs, error
   handler, and tests. Match their patterns before introducing a new one.
3. Check whether the repository chooses Echo at all; if it uses `net/http` or
   another framework, follow the repository instead of adding Echo.
4. Find the repository's real build, test, and lint commands before claiming a
   check passed.

## Route the task

| Request | Read |
| --- | --- |
| Build, change, or review an Echo v5 service or handler | `references/echo/index.md` |
| Echo routing, binding, validation, responses, errors, SSE, middleware, CORS, CSRF, shutdown, TLS, proxies, or Echo tests | `references/echo/index.md`, then one topic |
| Ordinary Go errors, context, concurrency, tests, security, configuration, HTTP server basics, style, layout, or packages | `references/go-baseline.md` |
| Version or pre-1.27 idiom question | `references/go-baseline.md` |
| Review an Echo change | `references/echo/index.md`, then one topic; add `references/go-baseline.md` only for a language or security finding |

Load the Echo index plus **one** topic. Add the baseline only when the task
crosses into ordinary Go rules or the topic names a baseline boundary. Read
named sections, not whole files. Do not load the whole Echo tree.

## Hard rules

### Echo

- A handler is `func(c *echo.Context) error`; return the error, write no error
  response, and never retain the pooled context. Copy what a goroutine needs
  and hand it `c.Request().Context()` or a channel.
- Pass the request context downstream: `c.Request().Context()`, never
  `context.Background()`.
- Bind once into a request DTO; register one validator at startup. Bind errors
  stay 400/413/415; only validator `ValidationErrors` map to 400; a missing
  validator is 500.
- One `HTTPErrorHandler` maps every error; status comes from
  `echo.StatusCode(err)`. 404 and 405 are sentinels, not `*HTTPError`.
- Write once. Check `Committed` before writing an error; HEAD, 204, and 304 have
  no body. A canceled request is 499 and a deadline is 504; do not let
  `ContextTimeout` rewrite 504 to 503.
- Chain order is registration order, first registered is outermost. `Recover`
  first; cheap rejects (CORS preflight, CSRF, rate limit, body size) precede
  auth; `CORS` uses `Use`, never `Pre`; explicit origins, never `*` with
  credentials.
- Serve with `StartConfig.Start(ctx, e)` and set server timeouts and
  `GracefulTimeout`. `e.Start` is demo-only. Trust forwarded address and scheme
  headers only from configured proxy ranges.
- Build routes and middleware before serving; never mutate `Echo` after start.
  Set `AllowOverwritingRoute` explicitly so a duplicate route cannot silently
  replace a handler.
- Bound every body with `middleware.BodyLimit` before binding, and set
  `FormParseMaxMemory` for multipart parsed through `MultipartForm` or
  `FormValues`.
- Never log credentials, cookies, tokens, or bodies. Request IDs come from a
  trusted overwrite or UUIDv7, never `math/rand`.

### Go floor

- Errors are wrapped with `%w` and inspected with `errors.Is`/`errors.AsType`.
  Do not panic for expected failures; handlers return errors to the one error
  handler.
- `context.Context` is the first parameter, named `ctx`, and is not stored in a
  struct. Every goroutine has a cancellation and wait path; close channels from
  the sender; do not hold a lock across I/O.
- Prefer the standard library when it fits. If it does not, use a well-reputed,
  maintained package at the latest stable release compatible with Go 1.27.x.
  Do not hand-roll JWT, UUID, password hashing, validation, migrations, retries,
  or WebSocket when a reputable package exists.
- New project defaults, when the repository has no existing choice: Echo v5 for
  web, Viper for configuration. Follow an existing repository choice; never add
  a second framework for the same job.
- Never place secrets, tokens, personal data, or private URLs in a skill,
  example, or commit. Use `<redacted>` in examples.
- Security, tests, configuration, and layout details are in
  `references/go-baseline.md`.

## Top v4 mistakes to avoid

| Do not write (v4) | Write (v5) |
| --- | --- |
| `func(c echo.Context) error` | `func(c *echo.Context) error` |
| `e.Routes()` | `e.Router().Routes()` |
| `middleware.Logger()` | `middleware.RequestLogger()` |
| `middleware.Timeout(d)` | `middleware.ContextTimeout(d)` |
| `echo.Context` retained in a goroutine or struct field | Copy needed values and use `c.Request().Context()` |

The full v4 do-not-write table is in `references/echo/index.md`.

## Workflow

1. Read `go.mod` and confirm Go 1.27.x and Echo v5.
2. Read the routed index and one topic.
3. Match the existing package style, router setup, error mapping, and test style.
4. Write the smallest correct change. Keep handlers thin: bind, validate, call
   a service with the request context, map the result or error.
5. Run the verification commands below.
6. Self-review with the checklist in the routed topic and the baseline hard
   rules; fix real findings, not style preferences.
7. Report what changed, what was run, and the observed output.

## Verify

```bash
gofmt -l .
go vet ./...
go build ./...
go test ./...
go test -race ./...   # when the change touches goroutines, channels, or shared state
```

For Echo tests, cover the handler with `httptest` or the repository's Echo test
harness and assert status, headers, and decoded body. Never claim a command
passed without its output. If a command does not exist in the repository, say
the check was manual.

## Red flags

- "It compiles with the old Echo shape, so it is close enough."
- "Echo probably has a helper for this" without checking the pinned tag.
- "I'll keep the request context for the background goroutine."
- "I'll write my own JWT/validator/migration tool" when a reputable package
  exists.
- "I'll add Echo alongside the repo's `net/http` routes."
- "I'll log the full request body to debug the failure."
- "The error handler can write a second response after the first commit."
- "I'll disable TLS verification or trust all forwarded headers."

## Sources

- [Echo v5 package](https://pkg.go.dev/github.com/labstack/echo/v5)
- [Echo repository, tag v5.4.7](https://github.com/labstack/echo/tree/v5.4.7)
- [Echo v5 API changes](https://github.com/labstack/echo/blob/v5.4.7/API_CHANGES_V5.md)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
