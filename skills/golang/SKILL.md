---
name: golang
description: Use when writing, reviewing, refactoring, testing, optimizing, or debugging Go code in a Go 1.27.x project or older module to upgrade, including concurrency/races, errors/context, time/scheduling, caching, background jobs, JSON/UUID, SQL/database, observability, security/TLS/crypto, files, auth/sessions, config, architecture, DI, modules/tooling/go fix/golangci-lint, stdlib HTTP/streaming/networking, package selection, and type/memory safety.
---

# Go 1.27

## Version policy

**Go 1.27.x only. The module's `go` line is law.** Read `go.mod` first.

- A module below 1.27 gets an upgrade recommendation, not a compatibility layer; Go 1.26 is unsupported.
- Never downgrade the `go` line, add version build-tag shims, or keep dual implementations for old and new Go.
- Use the current 1.27 security patch; keep `go.mod` on `1.27.x` without a patch pin and update local/CI toolchains. See
  `security.md` for TLS/PQC, ML-DSA, and FIPS details.
- Review-only: apply 1.27 idioms to changed lines and label version-gated findings as upgrade prerequisites; leave
  working old code and existing style untouched.

## Project check

Before writing:

1. Read `go.mod`; the `go` line must be `1.27.x`.
2. Read `go.work` if present; it does not raise a module's version.
3. Read existing package style, naming, error shape, and test patterns.
4. Find the repository's real commands before claiming a check passed.

## Route the task

Paths: `topic.md` means `guides/<topic>/<topic>.md`; `topic/leaf.md` means `guides/<topic>/<leaf>.md`; hubs keep sibling
guides in that directory.

| Request                                                   | Read                                                                             |
| --------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Old code or unclear 1.27 idiom                            | `modern-go.md`                                                                   |
| Ordinary Go; functions, constructors, layout              | `style-and-design.md`                                                            |
| Package names, identifiers, receivers, tests              | `naming-conventions.md`                                                          |
| Types, slices, maps, strings, interfaces, generics, range | `language-and-idioms.md`                                                         |
| Design patterns; composition, options, worker pools       | `design-patterns.md`                                                             |
| Package boundaries, layers, ports/adapters                | `architecture.md`                                                                |
| Exported API; options, errors, compatibility              | `api-design.md`                                                                  |
| Wire dependencies; root, fakes, Fx/Wire                   | `dependency-injection.md`                                                        |
| Wrap, inspect, or map errors                              | `errors.md`                                                                      |
| Pass, cancel, or time out contexts                        | `context.md`                                                                     |
| Durations, time zones, timers, scheduling                 | `time.md`                                                                        |
| Goroutines, channels, locks, background jobs              | `concurrency.md`                                                                 |
| Durable jobs, queues, outbox                              | `background-jobs.md`                                                             |
| Tests; fuzzing, synctest, HTTP tests                      | `testing.md`                                                                     |
| Benchmark, profile, optimize, or tune performance         | `performance.md`                                                                 |
| Caching, TTLs, invalidation, stampedes                    | `caching.md`                                                                     |
| Hang, leak, deadlock, crash, slow path                    | `troubleshooting.md`                                                             |
| Security: boundaries, crypto, TLS/PQC                     | `security.md`                                                                    |
| Auth: login, JWT/OIDC, sessions, CSRF, authorization      | `auth-and-sessions.md`                                                           |
| `any`, `reflect`, `unsafe`, cgo, binary parsing           | `safety.md`                                                                      |
| Files, paths, permissions, atomic writes, processes       | `os-and-files.md`                                                                |
| JSON, streams, UUID                                       | `data-json-io.md`                                                                |
| Zip/tar archives, compression, base64/hex/PEM/gob/binary  | `encoding-and-archives.md`                                                       |
| SQL, transactions, pools, migrations, drivers             | `database.md`                                                                    |
| Load or validate configuration                            | `configuration.md`                                                               |
| Sockets, `netip`, DNS, dial timeouts                      | `networking.md`                                                                  |
| Build stdlib HTTP services                                | `http-services.md`                                                               |
| HTTP client, retries, pagination, proxies, TLS            | `http-operations.md`                                                             |
| SSE, WebSocket, streaming HTTP, backpressure              | `streaming-and-realtime.md`                                                      |
| Logs, metrics, traces, health, alerts                     | `observability.md`                                                               |
| Modules, layout, tooling, lint, `go fix`, build/CI        | `modules-and-tooling.md`                                                         |
| Choose dependency/library                                 | `ecosystem-packages.md`, then `popular-libraries.md` → one catalog sibling guide |
| Review code                                               | `review-checklist.md`, then one deep dive                                        |

Load one primary guide; if it is a hub, add one routed sibling (package selection: `ecosystem-packages.md` +
`popular-libraries.md` + one catalog sibling). Add a third only for a boundary. Read named sections; guides link 1–2
related refs.

For Echo/Cobra use `golang-echo`/`golang-cobra`, for JOSE/JWT use `golang-jose`; core is Go/stdlib/agnostic,
`golang-<package>` owns package APIs.

## Hard rules

- Name domain values, limits, status codes, headers, and timeouts; validate grouped settings in a typed struct. Keep
  functions single-purpose and avoid boolean mode flags. See `style-and-design.md`.
- Packages are cohesive, dependencies point inward, and placement follows audience. See `architecture.md` and
  `modules-and-tooling.md`.
- Interfaces are consumer-side, small, and justified by a real seam or second implementation. See
  `language-and-idioms/interfaces.md`.
- Names use MixedCaps, consistent initialisms, short receivers, no `Get` prefix, no stutter, and lowercase error
  strings; constructors validate and zero values are useful. See `naming-conventions.md` and `style-and-design.md`.
- Errors wrap with `%w` and inspect with `errors.Is`/`errors.AsType`; never wrap `*E` where value `E` implements
  `error`. See `errors.md`.
- `context.Context` is the first parameter, named `ctx`, and is not stored in a struct except for required
  compatibility. See `context.md`.
- Every goroutine cancels and waits; close channels from the sender; do not hold a lock across I/O; `WaitGroup.Go`
  functions must not panic. Measure optimization claims with `performance.md`. See `concurrency.md`.
- Servers set read, write, idle, and header timeouts/caps and bound bodies; clients set timeouts and bound responses.
  Close bodies; do not add HTTP/1 drain loops (Go 1.27 drains up to 50 ms/256 KB). See `http-services.md` and
  `http-operations.md`.
- Prefer typed values over `any`; use comma-ok assertions. No `unsafe` without measured need, isolation, and tests. See
  `safety.md`.
- JSON: keep v1 until a tested migration; prefer `encoding/json/v2` for new code when stricter defaults fit. Test
  invalid UTF-8, duplicate names, nil slice/map, case, and `omitempty`/`omitzero`. See `data-json-io.md`.
- Security: current patch, `govulncheck`, parameterized SQL, bounded input, `os.Root`/`os.OpenInRoot`, `crypto/rand`,
  TLS verification; do not set `CurvePreferences` by habit. See `security.md`, `auth-and-sessions.md`, and
  `os-and-files.md`.
- `go fix` is a review tool: run on a clean branch, use `-diff`/`go tool fix help`, keep test-passing changes only, and
  rerun to a fixed point. See `modules-and-tooling.md`.
- Run `go test -race` on concurrent code, plus `gofmt`, `go vet`, `go build`, and `go test`; lint with pinned
  golangci-lint v2 (`version: "2"`, `default: standard`). See `testing.md` and `modules-and-tooling/lint.md`.
- Standard library first, then a maintained stable Go 1.27-compatible package. Do not hand-roll JWT, password hashing,
  validation, migrations, CLI parsing, retries, WebSocket, or JSON Schema, or add a dependency for a trivial helper. New
  projects default to Echo v5, Cobra, and Viper; follow existing choices. See `ecosystem-packages.md`.

## Top outdated patterns

Highest-risk rows; full tables are `modern-go.md` siblings.

| Do not write                                 | Write in Go 1.27               |
| -------------------------------------------- | ------------------------------ |
| `for i := 0; i < b.N; i++`                   | `for b.Loop()`                 |
| `wg.Add(1)` + `go func(){ defer wg.Done() }` | `wg.Go(func(){})`              |
| `time.Sleep` in concurrent tests             | `testing/synctest`             |
| `os.Open` + path cleaning for confinement    | `os.Root` / `os.OpenInRoot`    |
| `github.com/google/uuid` in new code         | Standard `uuid` package        |
| Blind v1-to-v2 JSON import swap              | Tested migration or v1 options |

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
test -z "$(gofmt -l .)"
go vet ./...
go build ./...
go test ./...
go test -race ./...   # concurrent changes
```

Run `go fix -diff ./...` on a branch when modernizing; keep only test-passing changes. Never claim a command passed
without output; if a command does not exist, say the check was manual.

## Red flags

- "It compiles, so it is fine." / "The newer API is probably available."
- "I'll bump the `go` line" or "Keep a Go 1.26 fallback."
- "The interface might be useful later." / "One large function is easier."
- "I'll put it in `pkg/util` for now."
- "I'll write my own JWT/validator/migration tool" when a package exists.
- "This is safe because it is Go" while using `unsafe`, cgo, or a data race.
