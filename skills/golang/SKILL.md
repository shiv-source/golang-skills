---
name: golang
description: Use when writing, reviewing, refactoring, testing, benchmarking, or upgrading ordinary Go 1.27 code, building a standard-library net/http service or client, loading configuration, choosing a Go package, designing packages and module layout, or checking type and memory safety in a Go 1.27.x project.
---

# Go 1.27

## Version policy

**Go 1.27.x only. The module's `go` line is law.** Read `go.mod` first.

- A module below 1.27 gets an upgrade recommendation, not a compatibility
  layer. Go 1.26 is not supported.
- Never downgrade the `go` line, add version build-tag shims, or keep dual
  implementations for old and new Go.
- Use the current 1.27.x patch for security, checksum-database ML-DSA, TLS
  PQC, and FIPS module v1.26.0 updates. Do not pin a specific patch version;
  target Go 1.27.x.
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

For a review, state the review mode: report a below-1.27 module as an upgrade
prerequisite, then review changed code against 1.27. Do not mass-rewrite an old
module as part of a review.

## Route the task

| Request | Read |
| --- | --- |
| The code may be old, or the 1.27 idiom is unclear | `modern-go.md` |
| Write ordinary Go; naming, functions, constructors, layout | `style-and-design.md` |
| Types, pointers, slices, maps, strings, generics, range | `language-and-idioms.md` |
| Interfaces, method sets, embedding, type assertions, consumer seams | `interfaces.md` |
| Choose a design or pattern; composition, options, worker pools | `design-patterns.md` |
| Wire dependencies; composition root, fakes, Fx/Wire | `dependency-injection.md` |
| Return, wrap, inspect, or map an error | `errors.md` |
| Accept, pass, cancel, or time out a context | `context.md` |
| Use a goroutine, channel, lock, or background job | `concurrency.md` |
| Write or fix tests; fuzzing, synctest, HTTP tests | `testing.md` |
| Benchmark, profile, or make a performance claim | `benchmarking.md` |
| A hang, leak, deadlock, crash, or slow path | `troubleshooting.md` |
| Security review or sensitive code: auth, crypto, TLS/PQC, secrets, paths | `security.md` |
| Use `any`, `reflect`, `unsafe`, cgo, or parse binary input | `safety.md` |
| JSON, files, streams, paths, UUID | `data-json-io.md` |
| SQL, transactions, pools, migrations, drivers | `database.md` |
| Load or validate configuration | `configuration.md` |
| Build a standard-library HTTP service | `http-services.md` |
| Build an HTTP client, retries, pagination, proxies, TLS client | `http-operations.md` |
| Production logs, metrics, traces, health checks, alerts | `observability.md` |
| Create a module, layout, tooling, `go fix`, build/CI | `modules-and-tooling.md` |
| Choose a dependency or popular library | `ecosystem-packages.md`, then `popular-libraries.md` (quick picks) or one `catalog/` file (detailed) |
| Review code | `review-checklist.md`, then at most one deep dive |

Load one primary reference. Add one secondary only for a boundary: a language
detail after a style decision, a popular-libraries quick pick or catalog file
after dependency policy, or a deep dive after the checklist. For a review, load
the checklist plus at most one deep dive; a second only when a finding requires
it. Read named sections, not whole files. Each topic reference has paired
bad/good Go examples and 1–2 essential related links before Sources.

For Echo v5 or Cobra, use `golang-echo` or `golang-cobra`; this skill covers
ordinary Go and stdlib HTTP.

## Hard rules

- No magic values. Name timeouts, limits, status codes, header names, and domain
  values; turn related settings into a validated typed config struct. See
  `style-and-design.md#magic-values`.
- Functions do one thing. Split parse, validate, persist, and format; avoid
  boolean mode flags. See `style-and-design.md#functions-and-modularity`.
- Packages are cohesive and placed by audience: `cmd/`, `internal/`, `pkg/` only
  for reusable packages. No `pkg/util`. See `modules-and-tooling.md#layout`.
- Interfaces are consumer-side, small, and based on a real seam or second
  implementation. See `interfaces.md`.
- Names follow Go: MixedCaps, consistent initialisms (`URL`, `ID`, `HTTP`), short
  consistent receivers, no `Get` prefix, no stutter, lowercase error strings.
  Constructors validate; zero values are useful where possible. See
  `style-and-design.md#naming`.
- Errors are wrapped with `%w` and inspected with `errors.Is`/`errors.AsType`;
  never wrap `*E` where value `E` implements `error` (Go 1.27 vet check). See
  `errors.md`.
- `context.Context` is the first parameter, named `ctx`, and is not stored in a
  struct (except required interface compatibility). See `context.md`.
- Every goroutine has cancellation and a wait path. Close channels from the
  sender; do not hold a lock across I/O; `WaitGroup.Go` functions must not panic.
  See `concurrency.md`.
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
- Security: current 1.27.x patch, `govulncheck`, parameterized SQL, bounded input,
  `os.Root`/`os.OpenInRoot` paths, crypto/rand, TLS verification on; do not set
  `CurvePreferences` by habit in 1.27.x (can disable PQC); use `GOFIPS140=v1.26.0`
  when regulated FIPS/ML-DSA is required. See `security.md`.
- `go fix` is a review tool: run on a clean branch, use `-diff`/`go tool fix
  help`, keep only test-passing changes, and rerun to a fixed point. See
  `modules-and-tooling.md#go-fix`.
- Run `go test -race` on concurrent code. Run `gofmt`, `go vet`, `go build`, and
  `go test` before handoff. See `testing.md#running`.
- Prefer the standard library when it fits. Otherwise use a maintained, reputable
  package; latest stable release compatible with Go 1.27.x; no pre-release or old
  familiar pin by default. See `ecosystem-packages.md`.
- Do not hand-roll JWT, password hashing, validation, migrations, CLI parsing,
  retries, WebSocket, or JSON Schema when a reputable package exists. Do not add
  a dependency for a trivial helper. Framework defaults for new projects are
  Echo v5 for web, Cobra for CLI, Viper for config; follow an existing repo
  choice and never add a second framework for the same job.

## Top outdated patterns

These are the highest-risk rows. The full `## Write this, not that` table and
1.27 feature list are in `modern-go.md`.

| Do not write | Write in Go 1.27 |
| --- | --- |
| `errors.As` for a concrete target | `errors.AsType[T]` |
| `for i := 0; i < b.N; i++` | `for b.Loop()` |
| `wg.Add(1)` + `go func(){ defer wg.Done() }` | `wg.Go(func(){})` |
| `time.Sleep` in concurrent tests | `testing/synctest` |
| `os.Open` + path cleaning for confinement | `os.Root` / `os.OpenInRoot` |
| Manual HTTP/1 response-body drain | Close the body; Go 1.27 auto-drains |
| `github.com/google/uuid` in new code | Standard `uuid` package |
| Blind v1-to-v2 JSON import swap | Tested migration or v1 compatibility options |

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

Run `go fix -diff ./...` on a branch when modernizing; read the diff and keep
only changes that pass tests. Never claim a command passed without its output. If
a command does not exist in the repository, say the check was manual.

## Red flags

- "It compiles, so it is fine."
- "The newer API is probably available."
- "I'll bump the `go` line so this works."
- "It works on Go 1.26, so keep a fallback."
- "The interface might be useful later."
- "One large function is easier to follow."
- "I'll put it in `pkg/util` for now."
- "I'll write my own JWT/validator/migration tool" when a reputable package exists.
- "It is popular, so it must be well maintained" without checking releases,
  license, and security.
- "This is safe because it is Go" while using `unsafe`, cgo, or a data race.
- "I'll manually drain the HTTP body" in new Go 1.27 code.
- "I'll set `CurvePreferences` for TLS performance" and disable PQC defaults.
