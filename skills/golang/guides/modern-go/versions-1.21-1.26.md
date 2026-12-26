# Go 1.21–1.26 Modernizations

## Read this when

Modernizing older idioms or standard-library calls from Go 1.21 through 1.26 while targeting Go 1.27.x. Go 1.27-only
changes are in `go-1.27.md`; deprecated packages are in `deprecated-apis.md`. For upgrades across Go minor versions, use
`golang-migration`: one adjacent minor hop at a time, never a direct cross-minor jump.

**Version:** Go 1.27.x only. These features are available because the module's `go` line is 1.27.x; do not add
older-version branches.

## Hard rules

- Read `go.mod` first; below 1.27 gets an upgrade recommendation, not a compatibility layer. Never lower the `go` line
  to make an API compile. For cross-minor upgrades use `golang-migration` (adjacent hops only).
- Do not rewrite unrelated code during an active task; use `workflow.md` for scope, baselining, and reviewed sweeps.
- Apply a modern change only after tests prove behavior is unchanged; `go test` enforces `stdversion` in Go 1.27, and
  `go build` catches language features newer than the module.
- Use the owning reference for depth instead of duplicating rules: context, testing, concurrency, HTTP, JSON, safety,
  database, and modules refs.

## Pre-1.21 baseline (often missed)

- Go 1.19: use `fmt.Appendf`/`fmt.Appendln` instead of `append(buf, fmt.Sprintf(...)...)`.
- Go 1.20: use `strings.CutPrefix` and `strings.CutSuffix` instead of `HasPrefix` + `TrimPrefix` / `HasSuffix` +
  `TrimSuffix`.
- Go 1.20: `context.WithCancelCause` and `context.Cause`; Go 1.21 adds the timeout/deadline cause variants and
  `WithoutCancel`/`AfterFunc`.

## Go 1.21

- Use built-ins `min`, `max`, clear; remove hand-written helpers and map-clear loops.
- Use `slices` and `maps` (`Sort`, `SortFunc`, `Contains`, `Clone`, `Equal`, `maps.Clone`, `maps.Equal`) instead of
  manual loops; see `../language-and-idioms/language-and-idioms.md`.
- Use `sync.OnceFunc`, `sync.OnceValue`, and `sync.OnceValues` instead of a `sync.Once` plus wrapper variable.
- Use `context.WithTimeoutCause`, `WithDeadlineCause`, `WithoutCancel`, and `AfterFunc`; see `../context/context.md`.
- Prefer `log/slog` for new structured logging; read `../observability/observability.md` for handler/level/redaction
  rules.

## Go 1.22

- Use `range` over integers: `for i := range n` and `for range n`.
- Loop variables are per-iteration with `go 1.22+`; remove `v := v` shadow copies. Do not add them for compatibility.
- Prefer `math/rand/v2` for new/changed non-security randomness: auto-seeded, `IntN`, `Int64N`, generic `N[T]`, no
  package-level `Read`; use `crypto/rand` for secrets. See `deprecated-apis.md` for the full replacement table.
- Use enhanced `net/http` routing methods/patterns (`GET /items/{id}`, `r.PathValue`) before adding a router dependency;
  see `../http-services/http-services.md`.
- Use `reflect.TypeFor[T]()` instead of `reflect.TypeOf((*T)(nil)).Elem()`.
- Use `database/sql.Null[T]` instead of `NullString`/`NullInt64`; see `../database/database.md`.
- Use `cmp.Or` for first-non-zero defaults instead of `if x == "" { x = d }`.

## Go 1.23

- Use range-over-func iterators (`iter.Seq`, `iter.Seq2`) and iterator helpers (`slices.All`, `slices.Values`,
  `slices.Backward`, `slices.Collect`, `maps.Keys`, `maps.Values`, `slices.Chunk`) where they simplify code; see
  `../language-and-idioms/language-and-idioms.md`.
- Use `unique.Make` for string/value interning instead of manual mutex maps.
- Use `(*ChaCha8).Read` (Go 1.23+) for deterministic byte streams.
- Use `filepath.Localize` (Go 1.23+) for lexical local-path validation, never as a substitute for `os.Root` against
  symlink races (`../os-and-files/os-and-files.md`).
- Timer/Ticker changes with `go 1.23+`: timers/tickers are collectible without an explicit `Stop`, and timer channels
  are unbuffered; avoid coupling code to the old buffered-channel behavior and use `../concurrency/concurrency.md`
  guidance.

## Go 1.24

- Generic type aliases are available (`type Set[T comparable] = map[T]struct{}`).
- Confine user-controlled paths with `os.Root`/`os.OpenInRoot`; see `../os-and-files/os-and-files.md` and
  `../security/security.md`. Prefer verified filesystem APIs over lexical `filepath.Clean` checks.
- Use JSON `omitzero` for zero `time.Time`/struct fields and remember v2 redefines `omitempty`; see
  `../data-json-io/data-json-io.md`.
- Use `strings.SplitSeq`, `FieldsSeq`, `Lines` (and `bytes` variants) when only iterating, avoiding slice allocation.
- Use `t.Context()` in tests and `b.Loop()` in benchmarks; see `../testing/testing.md`. Use `runtime.AddCleanup` instead
  of `SetFinalizer`; see `../safety/safety.md`.
- Use `weak.Make` for weak references when an object cache must not retain values; validate lifetime behavior with
  tests.
- Prefer stdlib `crypto/sha3`, `crypto/hkdf`, and `crypto/pbkdf2` over `golang.org/x/crypto`; see
  `../security/security.md` and `../auth-and-sessions/auth-and-sessions.md`.
- Use `go` tool directives (`go get -tool`, `go tool`, `go install tool`) instead of `tools.go` blank imports for
  ordinary tools; see `../modules-and-tooling/modules-and-tooling.md`. Keep golangci-lint on a pinned binary
  (`../modules-and-tooling/lint.md`).

## Go 1.25

- Use `sync.WaitGroup.Go` instead of `Add`/`go`/`Done`; remember its function must not panic; see
  `../concurrency/concurrency.md`.
- `testing/synctest.Test` and `Wait` are stable in Go 1.25; Go 1.27 adds `testing/synctest.Sleep`. Do not use the Go
  1.24 experimental `synctest.Run` API; see `../testing/testing.md`.
- Use `runtime/trace.FlightRecorder` for recent production trace capture; see `../troubleshooting/troubleshooting.md`
  and `../performance/benchmarking.md`.
- `GOMAXPROCS` is container-aware by default; remove `automaxprocs` workarounds unless a measured deployment reason
  exists (`../performance/optimization.md`).
- Use `http.CrossOriginProtection` for browser cross-origin protection; it is not a CSRF-token replacement
  (`../http-services/http-services.md`, `../security/security.md`).
- Use `reflect.TypeAssert[T]` instead of `v.Interface().(T)` in reflection code; use expanded `os.Root` methods for
  confined files; prefer `net.JoinHostPort` over host:port `fmt.Sprintf` (`../networking/networking.md`).

## Go 1.26

- Use `errors.AsType[T]` instead of `errors.As` for concrete error targets; see `../errors/errors.md`.
- Use `new(expr)` instead of pointer-helper functions (`new(30)` gives `*int` to 30).
- Use `crypto/hpke` (RFC 9180) and RSA-OAEP (`rsa.EncryptOAEP`) for new encryption designs; avoid new PKCS#1 v1.5
  encryption (`../security/security.md`).
- Re-evaluate GC/allocation tuning under the default Green Tea GC with profiles and benchmarks; keep `GOMEMLIMIT` when
  it reflects a real ceiling; see `../performance/optimization.md`.
- Use `t.ArtifactDir()`, `b.ArtifactDir()`, and `f.ArtifactDir()` for test artifacts that should persist for inspection
  (`../testing/testing.md`).
- Prefer `slog.NewMultiHandler` for simple slog fan-out before adding a third-party handler-composition dependency
  (`../observability/observability.md`).
- `ReverseProxy.Director` is deprecated in Go 1.26; use `ReverseProxy{Rewrite: ...}` (Rewrite was added in Go 1.20). Use
  reflect iterators (`Type.Fields`, `Methods`, `Ins`, `Outs`; `Value.Fields`, `Methods`) where clearer
  (`../http-operations/http-operations.md`).
- The goroutine leak profile is experimental behind `GOEXPERIMENT=goroutineleakprofile` in Go 1.26 and GA in Go 1.27;
  `go doc` is the command (not `go tool doc`); Go 1.26 shipped the rewritten `go fix`, modernizers, and
  `//go:fix inline` (`inline` analyzer).
- `ServeMux` trailing-slash redirects use `307 Temporary Redirect` instead of `301 Moved Permanently`; update clients
  and tests that assert `301` or rely on redirect method rewriting.
- `net/url.Parse` rejects malformed hosts containing colons (for example `http://localhost:80:80/`);
  `GODEBUG=urlstrictcolons=0` restores the old parsing while a migration completes.

## Verify

```bash
grep '^go ' go.mod go.work 2>/dev/null
gofmt -l .
go vet ./...
go test ./...
go test -race ./...
```

`go test` reports `stdversion` findings for APIs newer than the `go` line; fix the module target or code, do not ignore
them.

## Related references

- Read `../language-and-idioms/language-and-idioms.md` for slices, maps, iterators, and generics.
- Read `../testing/testing.md` for `t.Context`, `b.Loop`, synctest, and artifacts.

## Sources

- [Go 1.21 release notes](https://go.dev/doc/go1.21)
- [Go 1.22 release notes](https://go.dev/doc/go1.22)
- [Go 1.23 release notes](https://go.dev/doc/go1.23)
- [Go 1.24 release notes](https://go.dev/doc/go1.24)
- [Go 1.25 release notes](https://go.dev/doc/go1.25)
- [Go 1.26 release notes](https://go.dev/doc/go1.26)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
