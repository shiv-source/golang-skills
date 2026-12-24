---
name: golang
description: Use when writing, reviewing, refactoring, testing, benchmarking, or upgrading ordinary Go 1.27 code, building a standard-library net/http service or client, loading configuration, choosing a Go package, designing packages and module layout, or checking type and memory safety in a Go 1.27.x project.
---

# Go 1.27

## Version policy

**Go 1.27.x only. The module's `go` line is law.** Read `go.mod` first.

- A module below 1.27 gets an upgrade recommendation, not a compatibility
  layer.
- Never downgrade the `go` line, add version build-tag shims, or keep dual
  implementations for old and new Go.
- The full pre-1.27 do-not-write table is in `modern-go.md`; the highest-risk
  rows are repeated here with their 1.27 replacement.

For a review-only task, review against 1.27 idioms and label each version-gated
finding as an upgrade prerequisite. Do not rewrite working old code solely to
adopt a newer idiom. The repository's existing naming, layout, and style win
for untouched code; the 1.27 rules apply to changed lines.

## Project check

Before writing:

1. Read `go.mod`. The `go` line must be `1.27.x`.
2. Read `go.work` if present; it does not raise a module's version.
3. Read the existing package style, naming, error shape, and test patterns.
4. Find the repository's real commands before claiming a check passed.

For a review, state the review mode: report a below-1.27 module as
an upgrade prerequisite, then review the changed code against 1.27. Do not
mass-rewrite an old module as part of a review.

## Route the task

| Request | Read |
| --- | --- |
| Write ordinary Go | `style-and-design.md` |
| Types, pointers, slices, maps, strings, generics | `language-and-idioms.md` |
| Choose a design or pattern | `design-patterns.md` |
| Wire dependencies | `dependency-injection.md` |
| Return, wrap, inspect, or map an error | `errors.md` |
| Accept, pass, cancel, or time out a context | `context.md` |
| Use a goroutine, channel, lock, or background job | `concurrency.md` |
| Write or fix tests | `testing.md` |
| Benchmark, profile, or make a performance claim | `benchmarking.md` |
| A hang, leak, deadlock, or slow path | `troubleshooting.md` |
| Production logs, metrics, traces, or health checks | `observability.md` |
| Build a standard-library HTTP service | `http-services.md` |
| Build an HTTP client, or add auth, retries, pagination, or proxying | `http-operations.md` |
| Load or validate configuration | `configuration.md` |
| SQL, transactions, pools, migrations | `database.md` |
| JSON, files, streams, UUID | `data-json-io.md` |
| Use `any`, `reflect`, `unsafe`, cgo, or parse binary input | `safety.md` |
| Create a module, choose a layout, or run tooling | `modules-and-tooling.md` |
| Choose a dependency or replace an abandoned package | `ecosystem-packages.md`, then one `catalog/` file |
| Security review | `review-checklist.md`, then `security.md` |
| Sensitive code: auth, crypto, secrets, injection, TLS | `security.md` |
| Review code | `review-checklist.md`, then at most one deep dive from its list |
| The code may be old, or the 1.27 idiom is unclear | `modern-go.md` |

Load one primary reference. Add one secondary only when the task crosses a
boundary: a language detail after a style decision, a catalog file after the
dependency policy, or a deep dive after the checklist. For a review, load the
checklist plus at most one deep dive; a second only when a finding requires it.
Read named sections, not whole files.

For an Echo v5 or Cobra task, use the dedicated `golang-echo` or `golang-cobra`
skill instead; this skill covers ordinary Go and standard-library HTTP.

## Hard rules

- No magic values. Name timeouts, limits, status codes, header names, and
  domain values. A related group becomes a typed config struct. See
  `style-and-design.md#magic-values`.
- Functions do one thing. Split parse, validate, persist, and format. Do not
  add a boolean flag that switches behavior. See
  `style-and-design.md#functions-and-modularity`.
- Packages are cohesive. Place by audience: `cmd/` for binaries, `internal/`
  for private code, `pkg/` for genuinely reusable packages. No `pkg/util`. See
  `modules-and-tooling.md#layout`.
- Interfaces are consumer-side, small, and justified by a real need. No
  interface for a single implementation. See `design-patterns.md#interfaces`.
- Names follow Go: MixedCaps, consistent initialisms, short receivers, no
  `Get` prefix, no stutter, lowercase error strings. See
  `style-and-design.md#naming`.
- Constructors validate. The zero value is useful where it can be. Dependencies
  are explicit; `init` is a last resort. See
  `style-and-design.md#constructors`.
- Errors are wrapped with `%w` and inspected with `errors.Is`/`errors.AsType`.
  Do not panic for expected failures. See `errors.md`.
- `context.Context` is the first parameter, named `ctx`, and is not stored in a
  struct. See `context.md`.
- Every goroutine has a cancellation and wait path. Close channels from the
  sender. Do not hold a lock across I/O. See `concurrency.md`.
- Every server sets read, write, and idle timeouts and bounds request bodies.
  See `http-services.md`.
- Every client call has a timeout and a bounded response. See
  `http-operations.md`.
- Prefer typed values over `any`; use comma-ok assertions. No `unsafe` without
  a measured need, isolation, and tests. See `safety.md`.
- Run `go test -race` on concurrent code. Run `gofmt`, `go vet`, `go build`,
  and `go test` before handoff. See `testing.md#running`.
- Prefer the standard library when it fits. If it does not, use a well-reputed,
  maintained package instead of reinventing the solution. Reputation means
  active maintenance, releases, a security policy, a clear license, adoption,
  API stability, and a small dependency tree — not stars alone. See
  `ecosystem-packages.md#standard-library-first`.
- Do not hand-roll JWT, UUID, password hashing, validation, migrations, CLI
  parsing, retries, WebSocket, or JSON Schema when a reputable package already
  does it. Do not add a dependency for a trivial helper either. See
  `ecosystem-packages.md#selection-checklist`.
- New project defaults, when the repository has no existing choice: **Echo v5**
  for web, **Cobra** for CLI, **Viper** for configuration. Follow an existing
  repository choice; never add a second framework for the same job. Framework
  work belongs in the `golang-echo` and `golang-cobra` skills. See
  `ecosystem-packages.md#default-choices`.
- For each package you add, upgrade, or are asked to evaluate, use the
  **latest stable release** compatible with the project's Go 1.27.x line. Do
  not opportunistically upgrade unrelated dependencies, pin an older familiar
  version, or adopt a pre-release by default. Check `go list -m -u all` and the
  package's `go.mod`. A deliberate existing pin wins unless the task is the
  upgrade. See `ecosystem-packages.md#dependency-versions`.

## Top outdated patterns

These are the highest-risk rows. The full `## Write this, not that` table and
the 1.27 feature set are in `modern-go.md`.

| Do not write | Write in Go 1.27 |
| --- | --- |
| `errors.As` for a concrete target | `errors.AsType[T]` |
| `for i := 0; i < b.N; i++` | `for b.Loop()` |
| `wg.Add(1)` + `go func(){ defer wg.Done() }` | `wg.Go(func(){})` |
| `time.Sleep` in concurrent tests | `testing/synctest` |
| `os.Open` + path cleaning for confinement | `os.Root` |

## Workflow

1. Read `go.mod` and confirm `go 1.27.x`.
2. Read the routed references.
3. Match the existing package style and test style.
4. Write the smallest correct change.
5. Run the verification commands.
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

Run `go fix ./...` on a branch, read the diff, and keep it only when the tests
pass. Never claim a command passed without its output. If a command does not
exist in the repository, say the check was manual.

## Red flags

- "It compiles, so it is fine."
- "The newer API is probably available."
- "I'll bump the `go` line so this works."
- "The interface might be useful later."
- "One large function is easier to follow."
- "I'll put it in `pkg/util` for now."
- "I'll write my own JWT/validator/migration tool" when a reputable package exists.
- "It is popular, so it must be well maintained" without checking releases,
  license, and security.
- "This is safe because it is Go" while using `unsafe`, cgo, or a data race.
