# Modern Go 1.27

## Read this when

The code may be old or needs a current Go 1.27 idiom.

**Version:** Go 1.27.x only. This skill does not write code for older
versions.

## Hard rules

- Read the nearest `go.mod` first; a `go` line below `1.27` gets an upgrade
  recommendation, never a compatibility branch.
- Write only Go 1.27 language and standard-library APIs; a newer toolchain does
  not authorize a newer feature.
- Use the current 1.27.x patch; it carries security, PQC, checksum, and FIPS
  updates.
- A pre-1.27 pattern appears only in `## Write this, not that`, paired with its
  1.27 replacement.
- Run `go fix` on a clean branch and keep the diff only when the tests pass.
- A `stdversion` or language-version failure is fixed by correcting the code,
  not by lowering the `go` line.

## The rule

Read the nearest `go.mod` first.

- If its `go` line is `1.27.x`, write Go 1.27 code.
- If its `go` line is below 1.27, stop and recommend an upgrade. Do not write a
  compatibility version, do not add a fallback, and do not lower the API to
  match an older module. For a review-only task, label the gap as an upgrade
  prerequisite and review the changed code; do not mass-rewrite untouched code.
- If the toolchain is newer than 1.27 but the module's `go` line is 1.27.x,
  use the 1.27 feature set. A newer toolchain does not authorize a newer
  language feature; the `go` line is the language version.

## Go 1.27 language

- **Generic methods.** A concrete method may declare its own type parameters:

```go
type List[E any] struct {
	items []E
}

func (l List[E]) Map[R any](f func(E) R) List[R] {
	out := make([]R, len(l.items))
	for i, v := range l.items {
		out[i] = f(v)
	}
	return List[R]{items: out}
}
```

  Interface methods cannot declare type parameters, and a generic method cannot
  implement an interface method. A method expression can convert a generic
  method to a function value.

- **Promoted fields in struct literals.** A key may be any valid field selector
  for the struct type:

```go
type Habitat struct{ Burrow string }

type Gopher struct {
	Name string
	Habitat
}

func newGopher() Gopher {
	return Gopher{Name: "Gopher", Burrow: "Burrow #42"}
}
```

- **Generalized function type inference.** A generic function can be assigned,
  converted, or sent without explicit type arguments when the target type
  determines them; see `language-and-idioms.md#generics`.

## Go 1.27 standard library and runtime

| Package / feature | Use |
| --- | --- |
| `encoding/json/v2`, `encoding/json/jsontext` | Stricter defaults, options, faster unmarshal, token streaming. v1 remains supported on v2; choose deliberately. |
| `uuid` | Standard UUIDs: `New`, `NewV4`, `NewV7`, `Parse`, `MustParse`. Prefer over third-party UUID packages. |
| `crypto/mldsa` | FIPS 204 ML-DSA; docs say most applications should use `MLDSA44`. |
| `crypto/tls` | `MLDSA44/65/87` schemes; `MLKEM1024` opt-in; current 1.27.x PQC defaults (below). |
| `runtime/pprof` | `goroutineleak` profile is GA; blocked channel/select/sync leaks. |
| `httptest.NewTestServer` | In-memory HTTP server for `testing/synctest` and ordinary tests. |
| `testing/synctest.Sleep` | Virtual-clock sleep plus wait; no real time. |
| `net/http` | `Server.MaxHeaderValueCount` (default 500), HTTP/1 auto-drain on body close, HTTP/2 priority; `DisableClientPriority` restores old round-robin behavior. |
| `strings.CutLast`, `bytes.CutLast` | Split around the last separator. |

Also: `go test -json` adds `OutputType`; tools accept `@file` response files;
`go tool trace -http=:port` binds loopback; tracebacks include pprof labels
(`GODEBUG=tracebacklabels=0`); `vet` warns on `%w` with `*E`; `simd`/`archsimd`
are experimental (`GOEXPERIMENT=simd`).

## Go 1.27.x PQC and security baseline

Current 1.27.x patches verify Ed25519 + ML-DSA-44 checksum signatures, prefer
PQ TLS key shares (`X25519MLKEM768`/P-384), ship FIPS module v1.26.0
(`GOFIPS140=v1.26.0`), and deprecate `tls.Config.Rand` (tests use `cryptotest`).
Do not set `CurvePreferences` by habit; it or `go.mod < 1.24` can disable PQ.
See `security.md`.

## Write this, not that

| Do not write | Write in Go 1.27 |
| --- | --- |
| `interface{}` | `any` |
| `ioutil.ReadAll/ReadFile/WriteFile/TempDir` | `io.ReadAll`, `os.ReadFile`, `os.WriteFile`, `os.MkdirTemp` |
| A manual loop-variable copy | Capture the loop variable directly |
| `sort.Slice` / `sort.SliceStable` | `slices.SortFunc` / `SortStableFunc` |
| A hand-written `min`/`max` | The `min`/`max` builtins |
| A loop to clear a map | `clear(m)` |
| `sync.Once` plus a wrapper | `sync.OnceValue` / `OnceValues` |
| `atomic.Value` | Typed `atomic.Int64`, `atomic.Pointer[T]` |
| `context.WithCancel` plus a cause field | `context.WithCancelCause` / `Cause` |
| `errors.As` | `errors.AsType[T]` for concrete error targets |
| `new(T)` plus assignment | `new(expr)` |
| `for i := 0; i < b.N; i++` | `for b.Loop()` |
| `wg.Add(1)` plus `go func(){ defer wg.Done() }` | `wg.Go(func(){})` |
| `time.Sleep` in concurrent tests | `testing/synctest` |
| `os.Open` plus path cleaning for confinement | `os.Root` / `os.OpenInRoot` |
| `runtime.SetFinalizer` | `runtime.AddCleanup` |
| `math/rand.Seed` | `math/rand/v2` with a local generator |
| `github.com/google/uuid` | The standard `uuid` package |
| Pointer helper functions | `new(expr)` |
| `omitempty` for `time.Time` and structs | `omitzero` (v2 redefines `omitempty`) |
| `ReverseProxy.Director` | `ReverseProxy.Rewrite` |
| Manual response-body drain for HTTP/1 reuse | Close the body; Go 1.27 auto-drains up to 50 ms/256 KB |
| TLS 1.0/1.1, 3DES, RSA-only key exchange | TLS 1.2+ defaults; current PQC defaults |
| `asynctimerchan` | Synchronous timer channels |
| `http.CloseNotifier` | `http.Request.Context` |
| `t.Fatal` in a spawned goroutine | `t.Error` plus return |
| `time.After` in a loop | `time.NewTimer`/`Reset` or a context |
| Blind v1-to-v2 JSON import swap | Deliberate v2 migration or v1 compatibility options, with wire tests |

## Removed in Go 1.27

- `tls10server`, `tlsrsakex`, `tls3des`, `tlsunsafeekm`, `x509keypairleaf`,
  `gotypesalias`, and `asynctimerchan` `GODEBUG` settings are removed or
  permanently fixed.
- The `go` command dropped `bzr`; `fmtappendf` left `go fix`; `waitgroup`
  became `waitgroupgo`.
- Removed `GODEBUG` settings in `go.mod` (`godebug`) or `//go:debug` are
  accepted only at their final pre-removal default; an old value fails the build.

## `go fix`

Run `go fix` on a clean branch, review the diff, and keep it only when tests
pass:

```bash
go fix -diff ./...          # preview
go tool fix help            # list analyzers
go fix -any ./...           # one targeted modernizer
GOOS=linux GOARCH=amd64 go fix ./...
```

Go 1.27 includes `atomictypes`, `embedlit`, `slicesbackward`, and `unsafefuncs`;
the `waitgroup` analyzer is now `waitgroupgo`. Go 1.26 added modernizers such as
`newexpr`, `forvar`, `mapsloop`, `minmax`, `rangeint`, and `stringscut`. `go fix`
skips generated files; fix the generator instead. Semantic conflicts can need
manual cleanup, so rerun to a fixed point and tests pass.

## Bad to good

```go
// Bad: pre-1.27 helpers and legacy idioms.
func legacy(err error, work func()) {
	var target *NotFoundError
	if errors.As(err, &target) {
		_ = target
	}
	var wg sync.WaitGroup
	wg.Add(1)
	go func() { defer wg.Done(); work() }()
	wg.Wait()
}

func benchmarkLegacy(b *testing.B, work func()) {
	for i := 0; i < b.N; i++ { work() }
}
```

```go
// Good: Go 1.27 language and standard-library idioms.
type List[E any] struct{ items []E }

func (l List[E]) Map[R any](f func(E) R) List[R] {
	out := make([]R, len(l.items))
	for i, v := range l.items {
		out[i] = f(v)
	}
	return List[R]{items: out}
}

func modern(err error, work func()) {
	if nf, ok := errors.AsType[*NotFoundError](err); ok {
		_ = nf
	}
	var wg sync.WaitGroup
	wg.Go(work)
	wg.Wait()
}

func benchmarkModern(b *testing.B, work func()) {
	for b.Loop() { work() }
}
```

## Verify

```bash
go version
grep '^go ' go.mod go.work 2>/dev/null
go fix -diff ./...
go vet ./...
go test ./...
```

`go test` runs `stdversion` by default in Go 1.27. It catches a standard-library
symbol too new for the `go` line; `go build` catches a language feature too new.
If the module's `go` line is below 1.27, output an upgrade recommendation, not a
compatibility patch.

## Related references

- Read `language-and-idioms.md` for the language rules behind these replacements.
- Read `modules-and-tooling.md` for module versions and tooling mechanics.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.27 release blog](https://go.dev/blog/go1.27)
- [Go release history](https://go.dev/doc/devel/release)
- [Generic Methods](https://go.dev/blog/generic-methods)
- [A new Go API for JSON](https://go.dev/blog/jsonv2)
- [Go, 256-bit ECC, and Post-Quantum Cryptography](https://go.dev/blog/go-256ecc-pqc)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
