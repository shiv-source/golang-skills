---
name: golang
description: Use when writing, reviewing, refactoring, testing, optimizing, or debugging Go code in a Go 1.27.x project or older module needing an upgrade recommendation, including concurrency/races, errors/context, JSON/UUID, SQL/database, observability, security/TLS/crypto, files, auth/sessions, config, architecture, DI, modules/tooling/go fix/golangci-lint, stdlib HTTP/streaming/networking, package selection, and type/memory safety.
---

# Go 1.27

## Version policy

**Go 1.27.x only. The module's `go` line is law.** Read `go.mod` first.

- A module below 1.27 gets an upgrade recommendation, not a compatibility
  layer. Go 1.26 is not supported.
- Never downgrade the `go` line, add version build-tag shims, or keep dual
  implementations for old and new Go.
- Use the current 1.27 security patch for ML-DSA checksum verification, new
  TLS PQC defaults, and FIPS v1.26.0 (earlier patches lack these); keep
  `go.mod` on `1.27.x` without a patch pin and update local/CI toolchains.
- For review-only tasks, review against 1.27 idioms and label each version-gated
  finding as an upgrade prerequisite. Do not rewrite working old code solely to
  adopt a newer idiom. Existing naming, layout, and style win for untouched
  code; the 1.27 rules apply to changed lines.

## Project check

Before writing:

1. Read `go.mod`; the `go` line must be `1.27.x`.
2. Read `go.work` if present; it does not raise a module's version.
3. Read existing package style, naming, error shape, and test patterns.
4. Find the repository's real commands before claiming a check passed.

## Route the task

| Request | Read |
| --- | --- |
| The code may be old, or the 1.27 idiom is unclear | `modern-go.md` |
| Write ordinary Go; functions, constructors, comments, layout | `style-and-design.md` |
| Name packages, identifiers, receivers, errors, tests | `naming-conventions.md` |
| Types, pointers, slices, maps, strings, generics, range | `language-and-idioms.md` |
| Interfaces, method sets, embedding, assertions, seams | `interfaces.md` |
| Design or pattern; composition, options, worker pools | `design-patterns.md` |
| Package boundaries, layers, ports/adapters, import cycles | `architecture.md` |
| Design exported API; options, errors, compatibility, deprecation | `api-design.md` |
| Wire dependencies; composition root, fakes, Fx/Wire | `dependency-injection.md` |
| Return, wrap, inspect, or map an error | `errors.md` |
| Accept, pass, cancel, or time out a context | `context.md` |
| Use a goroutine, channel, lock, or background job | `concurrency.md` |
| Write or fix tests; fuzzing, synctest, HTTP tests | `testing.md` |
| Benchmark, profile, or make a performance claim | `benchmarking.md` |
| Optimize allocations, retention, batching, PGO, or GC | `performance.md` |
| A hang, leak, deadlock, crash, or slow path | `troubleshooting.md` |
| Security review: trust boundaries, crypto, TLS/PQC, secrets | `security.md` |
| Login, password, JWT/OIDC, sessions, CSRF, authorization | `auth-and-sessions.md` |
| `any`, `reflect`, `unsafe`, cgo, binary parsing | `safety.md` |
| Files, paths, permissions, atomic writes, env, child processes | `os-and-files.md` |
| JSON, streams, UUID | `data-json-io.md` |
| SQL, transactions, pools, migrations, drivers | `database.md` |
| Load or validate configuration | `configuration.md` |
| Raw TCP/UDP/Unix sockets, `netip`, DNS, dial timeouts | `networking.md` |
| Build a standard-library HTTP service | `http-services.md` |
| HTTP client, retries, pagination, proxies, TLS | `http-operations.md` |
| SSE, WebSocket, streaming HTTP, flush, backpressure | `streaming-and-realtime.md` |
| Logs, metrics, traces, health checks, alerts | `observability.md` |
| Module, layout, tooling, `go fix`, build/CI | `modules-and-tooling.md` |
| Configure golangci-lint or triage lint findings | `lint.md` |
| Choose a dependency or popular library | `ecosystem-packages.md`, then `popular-libraries.md` (catalog router) → one `catalog/` file |
| Review code | `review-checklist.md`, then at most one deep dive |

Load one primary reference; modernization uses `modern-go.md` plus one
`modernize/` file. Add a secondary only for a boundary; package selection uses
`ecosystem-packages.md` + `popular-libraries.md` + one catalog file, and a
third only if a finding requires it. Read named sections, not whole files;
high-impact refs pair bad/good examples; refs link 1–2 related references.

For Echo v5 or Cobra, use `golang-echo` or `golang-cobra`; this skill covers
ordinary Go and stdlib HTTP.

## Hard rules

- Name timeouts, limits, status codes, headers, and domain values; validate
  grouped settings in a typed config struct. Functions do one thing; split
  parse/validate/persist/format and avoid boolean mode flags. See
  `style-and-design.md`.
- Packages are cohesive, dependencies point inward, and placement follows
  audience: `cmd/`, `internal/`, `pkg/` only when reusable. See
  `architecture.md` and `modules-and-tooling.md#layout`.
- Interfaces are consumer-side, small, and based on a real seam or second
  implementation. See `interfaces.md`.
- Names follow Go: MixedCaps, consistent initialisms (`URL`, `ID`, `HTTP`), short
  consistent receivers, no `Get` prefix, no stutter, lowercase error strings.
  See `naming-conventions.md`. Constructors validate; zero values are useful
  where possible. See `style-and-design.md`.
- Errors are wrapped with `%w` and inspected with `errors.Is`/`errors.AsType`;
  never wrap `*E` where value `E` implements `error` (Go 1.27 vet check). See
  `errors.md`.
- `context.Context` is the first parameter, named `ctx`, and is not stored in a
  struct (except required interface compatibility). See `context.md`.
- Every goroutine has cancellation and a wait path. Close channels from the
  sender; do not hold a lock across I/O; `WaitGroup.Go` functions must not panic.
  See `concurrency.md`. Measure optimization claims with `benchmarking.md` and
  `performance.md`.
- Servers set read, write, idle, and header timeouts/caps and bound bodies;
  clients set timeouts and bound responses. See `http-services.md` and
  `http-operations.md`.
- Close HTTP response bodies. Go 1.27 automatically drains unread HTTP/1 bodies
  (50 ms/256 KB); do not add manual drain loops. See `http-operations.md`.
- Prefer typed values over `any`; use comma-ok assertions. No `unsafe` without
  measured need, isolation, and tests. See `safety.md`.
- JSON: keep existing v1 code until a tested migration; for new 1.27 code prefer
  `encoding/json/v2` when stricter defaults fit. Test invalid UTF-8/duplicate
  names/nil slice-map/case/`omitempty` behavior. See `data-json-io.md`.
- Security: current patch, `govulncheck`, parameterized SQL, bounded input,
  `os.Root`/`os.OpenInRoot`, crypto/rand, TLS verification; do not set
  `CurvePreferences` (can disable PQC); `GOFIPS140=v1.26.0` for FIPS/ML-DSA.
  See `security.md`, `auth-and-sessions.md`, `os-and-files.md`,
  `streaming-and-realtime.md`.
- `go fix` is a review tool: run on a clean branch, use `-diff`/`go tool fix
  help`, keep only test-passing changes, and rerun to a fixed point. See
  `modules-and-tooling.md#go-fix`.
- Run `go test -race` on concurrent code. Run `gofmt`, `go vet`, `go build`, and
  `go test`; lint with pinned golangci-lint v2 (`version: "2"`, `default:
  standard`). See `testing.md#running` and `lint.md`.
- Standard library first; otherwise use a maintained, reputable package at its
  latest stable Go 1.27-compatible release. No pre-release or old familiar pin.
  See `ecosystem-packages.md`. Do not hand-roll JWT, password hashing,
  validation, migrations, CLI parsing, retries, WebSocket, or JSON Schema, or add
  a dependency for a trivial helper. Defaults for new projects: Echo v5, Cobra,
  Viper; follow an existing repo choice, never a second framework for one job.

## Top outdated patterns

Highest-risk rows; full tables live in `modernize/` via `modern-go.md`.

| Do not write | Write in Go 1.27 |
| --- | --- |
| `for i := 0; i < b.N; i++` | `for b.Loop()` |
| `wg.Add(1)` + `go func(){ defer wg.Done() }` | `wg.Go(func(){})` |
| `time.Sleep` in concurrent tests | `testing/synctest` |
| `os.Open` + path cleaning for confinement | `os.Root` / `os.OpenInRoot` |
| `github.com/google/uuid` in new code | Standard `uuid` package |
| Blind v1-to-v2 JSON import swap | Tested migration or v1 options |

## Workflow

1. Read `go.mod` and confirm `go 1.27.x`; use a current 1.27 patch.
2. Read the routed references.
3. Match the existing package style, naming, and test style.
4. Write the smallest correct change.
5. Run verification commands.
6. Self-review with `review-checklist.md`.
7. Report what changed, what was run, and the observed output.

## Verify

```bash
gofmt -l .
go vet ./...
go build ./...
go test ./...
go test -race ./...   # when the change touches goroutines, channels, or shared state
```

Run `go fix -diff ./...` on a branch when modernizing; keep only test-passing
changes. Never claim a command passed without output; if a command does not
exist, say the check was manual.

## Red flags

- "It compiles, so it is fine." / "The newer API is probably available."
- "I'll bump the `go` line" or "Keep a Go 1.26 fallback."
- "The interface might be useful later." / "One large function is easier."
- "I'll put it in `pkg/util` for now."
- "I'll write my own JWT/validator/migration tool" when a package exists.
- "This is safe because it is Go" while using `unsafe`, cgo, or a data race.
