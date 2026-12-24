# Go 1.21–1.26 Modernizations

## Read this when

Modernizing older idioms or standard-library calls from Go 1.21 through 1.26
while targeting Go 1.27.x. Go 1.27-only changes are in `go-1.27.md`; deprecated
packages are in `deprecated-apis.md`.

**Version:** Go 1.27.x only. These features are available because the module's
`go` line is 1.27.x; do not add older-version branches.

## Hard rules

- Read `go.mod` first; below 1.27 gets an upgrade recommendation, not a
  compatibility layer. Never lower the `go` line to make an API compile.
- Do not rewrite unrelated code during an active task; use
  `workflow.md` for scope, baselining, and reviewed sweeps.
- Apply a modern change only after tests prove behavior is unchanged; `go test`
  enforces `stdversion` in Go 1.27, and `go build` catches language features newer
  than the module.
- Use the owning reference for depth instead of duplicating rules: context,
  testing, concurrency, HTTP, JSON, safety, database, and modules refs.

## Go 1.21

- Use built-ins `min`, `max`, clear; remove hand-written helpers and map-clear
  loops.
- Use `slices` and `maps` (`Sort`, `SortFunc`, `Contains`, `Clone`, `Equal`,
  `maps.Clone`, `maps.Equal`) instead of manual loops; see
  `../language-and-idioms.md`.
- Use `sync.OnceFunc`, `sync.OnceValue`, and `sync.OnceValues` instead of a
  `sync.Once` plus wrapper variable.
- Use `context.WithTimeoutCause`, `WithDeadlineCause`, `WithCancelCause`,
  `WithoutCancel`, and `AfterFunc`; see `../context.md`.
- Prefer `log/slog` for new structured logging; read `../observability.md` for
  handler/level/redaction rules. Use `fmt.Appendf`/`fmt.Appendln` instead of
  `append(buf, fmt.Sprintf(...)...)` where it fits.

## Go 1.22

- Use `range` over integers: `for i := range n` and `for range n`.
- Loop variables are per-iteration with `go 1.22+`; remove `v := v` shadow
  copies. Do not add them for compatibility.
- Prefer `math/rand/v2` for new/changed non-security randomness: auto-seeded,
  `IntN`, `Int64N`, generic `N[T]`, no `Read`; use `crypto/rand` for secrets.
  See `deprecated-apis.md` for the full replacement table.
- Use enhanced `net/http` routing methods/patterns (`GET /items/{id}`,
  `r.PathValue`) before adding a router dependency; see `../http-services.md`.
- Use `strings.CutPrefix` and `CutSuffix` instead of `HasPrefix` +
  `TrimPrefix` / `HasSuffix` + `TrimSuffix`.
- Use `reflect.TypeFor[T]()` instead of `reflect.TypeOf((*T)(nil)).Elem()`.
- Use `database/sql.Null[T]` instead of `NullString`/`NullInt64`; see
  `../database.md`.
- Use `cmp.Or` for first-non-zero defaults instead of `if x == "" { x = d }`.

## Go 1.23

- Use range-over-func iterators (`iter.Seq`, `iter.Seq2`) and iterator helpers
  (`slices.All`, `slices.Values`, `slices.Backward`, `slices.Collect`,
  `maps.Keys`, `maps.Values`, `slices.Chunk`) where they simplify code; see
  `../language-and-idioms.md`.
- Use `unique.Make` for string/value interning instead of manual mutex maps.
- Timer/Ticker changes with `go 1.23+`: timers/tickers are collectible without
  an explicit `Stop`, and timer channels are unbuffered; avoid coupling code to
  the old buffered-channel behavior and use `../concurrency.md` guidance.

## Go 1.24

- Generic type aliases are available (`type Set[T comparable] = map[T]struct{}`).
- Confine user-controlled paths with `os.Root`/`os.OpenInRoot`; see
  `../os-and-files.md` and `../security.md`. Prefer verified filesystem APIs over
  lexical `filepath.Clean` checks.
- Use JSON `omitzero` for zero `time.Time`/struct fields and remember v2
  redefines `omitempty`; see `../data-json-io.md`.
- Use `strings.SplitSeq`, `FieldsSeq`, `Lines` (and `bytes` variants) when only
  iterating, avoiding slice allocation.
- Use `t.Context()` in tests and `b.Loop()` in benchmarks; see
  `../testing.md`. Use `runtime.AddCleanup` instead of `SetFinalizer`; see
  `../safety.md`.
- Use `weak.Make` for weak references when an object cache must not retain
  values; validate lifetime behavior with tests.
- Prefer stdlib `crypto/sha3`, `crypto/hkdf`, and `crypto/pbkdf2` over
  `golang.org/x/crypto`; see `../security.md` and `../auth-and-sessions.md`.
- Use `go` tool directives (`go get -tool`, `go tool`, `go install tool`)
  instead of `tools.go` blank imports for ordinary tools; see
  `../modules-and-tooling.md`. Keep golangci-lint on a pinned binary
  (`../lint.md`).

## Go 1.25

- Use `sync.WaitGroup.Go` instead of `Add`/`go`/`Done`; remember its function
  must not panic; see `../concurrency.md`.
- `testing/synctest.Test`/`Wait`/`Sleep` are stable; do not use the Go 1.24
  experimental `synctest.Run` API; see `../testing.md`.
- Use `runtime/trace.FlightRecorder` for recent production trace capture; see
  `../troubleshooting.md` and `../benchmarking.md`.
- `GOMAXPROCS` is container-aware by default; remove `automaxprocs` workarounds
  unless a measured deployment reason exists (`../performance.md`).
- Use `http.CrossOriginProtection` for browser cross-origin protection; it is
  not a CSRF-token replacement (`../http-services.md`, `../security.md`).
- Use `reflect.TypeAssert[T]` instead of `v.Interface().(T)` in reflection code;
  use expanded `os.Root` methods for confined files; prefer `net.JoinHostPort`
  over host:port `fmt.Sprintf` (`../networking.md`).

## Go 1.26

- Use `errors.AsType[T]` instead of `errors.As` for concrete error targets; see
  `../errors.md`.
- Use `new(expr)` instead of pointer-helper functions (`new(30)` gives `*int` to
  30).
- Use `crypto/hpke` (RFC 9180) and RSA-OAEP (`rsa.EncryptOAEP`) for new
  encryption designs; avoid new PKCS#1 v1.5 encryption (`../security.md`).
- Re-evaluate GC/allocation tuning under the default Green Tea GC with profiles
  and benchmarks; keep `GOMEMLIMIT` when it reflects a real ceiling; see
  `../performance.md`.
- Use `t.ArtifactDir()`, `b.ArtifactDir()`, and `f.ArtifactDir()` for test
  artifacts that should persist for inspection (`../testing.md`).
- Prefer `slog.NewMultiHandler` for simple slog fan-out before adding a
  third-party handler-composition dependency (`../observability.md`).
- Use `ReverseProxy{Rewrite: ...}` instead of `Director`; use reflect iterators
  (`Type.Fields`, `Methods`, `Ins`, `Outs`; `Value.Fields`, `Methods`) where
  clearer (`../http-operations.md`).
- The goroutine leak profile is experimental behind
  `GOEXPERIMENT=goroutineleakprofile` in Go 1.26 and GA in Go 1.27; `go doc` is
  the command (not `go tool doc`); the Go 1.26 release shipped `go fix` modernizers.

## Bad to good

```go
// Bad: pre-1.22 loop, manual prefix trim, legacy rand seeding.
func parseHeader(raw string, n int) (string, int) {
	if strings.HasPrefix(raw, "Bearer ") {
		raw = strings.TrimPrefix(raw, "Bearer ")
	}
	for i := 0; i < n; i++ {
		raw += "!"
	}
	rand.Seed(1)
	return raw, rand.Intn(n)
}
```

```go
// Good: range over int, CutPrefix, strings.Builder, math/rand/v2.
func parseHeader(raw string, n int) (string, int) {
	if token, ok := strings.CutPrefix(raw, "Bearer "); ok {
		raw = token
	}
	var b strings.Builder
	for range n {
		b.WriteByte('!')
	}
	return raw + b.String(), rand.IntN(n)
}
```

## Verify

```bash
grep '^go ' go.mod go.work 2>/dev/null
gofmt -l .
go vet ./...
go test ./...
go test -race ./...
```

`go test` reports `stdversion` findings for APIs newer than the `go` line; fix
the module target or code, do not ignore them.

## Related references

- Read `../language-and-idioms.md` for slices, maps, iterators, and generics.
- Read `../testing.md` for `t.Context`, `b.Loop`, synctest, and artifacts.

## Sources

- [Go 1.21 release notes](https://go.dev/doc/go1.21)
- [Go 1.22 release notes](https://go.dev/doc/go1.22)
- [Go 1.23 release notes](https://go.dev/doc/go1.23)
- [Go 1.24 release notes](https://go.dev/doc/go1.24)
- [Go 1.25 release notes](https://go.dev/doc/go1.25)
- [Go 1.26 release notes](https://go.dev/doc/go1.26)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
