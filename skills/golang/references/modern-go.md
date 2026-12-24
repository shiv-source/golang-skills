# Modern Go 1.27

## Read this when

The code may be old, or you need the current Go 1.27 idiom.

**Version:** Go 1.27.x only. This skill does not write code for older
versions.

## Hard rules

- Read the nearest `go.mod` first; a `go` line below `1.27` gets an upgrade
  recommendation, never a compatibility branch.
- Write only Go 1.27 language and standard-library APIs; a newer toolchain does
  not authorize a newer feature.
- A pre-1.27 pattern appears only in `## Write this, not that`, paired with its
  1.27 replacement.
- Run `go fix ./...` on a branch and keep the diff only when the tests pass.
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
  use the 1.27 feature set in this reference. Do not use a newer feature
  without a new skill revision.

A newer toolchain does not authorize a newer language feature. The `go` line
is the language version.

## Go 1.27 language

- **Generic methods.** A method may declare its own type parameters:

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

  Interface methods cannot declare type parameters, and a generic method
  cannot implement an interface method.

- **Promoted fields in struct literals.** A key may be any valid field
  selector, including an embedded field's field:

```go
type Habitat struct{ Burrow string }

type Gopher struct {
	Name string
	Habitat
}

g := Gopher{Name: "Gopher", Burrow: "Burrow #42"}
```

- **Generalized function type inference.** A generic function can be assigned,
  converted, or sent without explicit type arguments when the target type
  determines them.

## Go 1.27 standard library

| Package / feature | Use |
| --- | --- |
| `encoding/json/v2` | Stricter defaults, options, and faster unmarshaling. `encoding/json` is still the default; choose v2 deliberately. |
| `encoding/json/jsontext` | Low-level streaming tokens and values. |
| `uuid` | `uuid.New`, `NewV4`, `NewV7`, `Parse`, `MustParse`. Use this instead of a third-party UUID package. |
| `crypto/mldsa` | ML-DSA post-quantum signatures (FIPS 204). |
| `crypto/x509`, `crypto/tls` | ML-DSA keys and signatures; TLS 1.3 support. |
| `runtime/pprof` | The `goroutineleak` profile is GA. |
| `httptest.NewTestServer` | In-memory server for `testing/synctest`. |
| `net/http.Server.MaxHeaderValueCount` | Cap header values. |
| `strings.CutLast`, `bytes.CutLast` | Split around the last separator. |
| `database/sql.ConvertAssign` | Driver access to `Rows.Scan` conversions. |
| `testing/synctest.Sleep` | Sleep on the virtual clock. |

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
| `errors.As` | `errors.AsType[T]` for concrete targets |
| `new(T)` plus assignment | `new(expr)` |
| `for i := 0; i < b.N; i++` | `for b.Loop()` |
| `wg.Add(1)` plus `go func(){ defer wg.Done() }` | `wg.Go(func(){})` |
| `time.Sleep` in concurrent tests | `testing/synctest` |
| `os.Open` plus path cleaning for confinement | `os.Root` |
| `runtime.SetFinalizer` | `runtime.AddCleanup` |
| `math/rand.Seed` | `math/rand/v2` with a local generator |
| `github.com/google/uuid` | The standard `uuid` package |
| Pointer helper functions | `new(expr)` |
| `omitempty` for `time.Time` and structs | `omitzero` |
| `ReverseProxy.Director` | `ReverseProxy.Rewrite` |
| TLS 1.0/1.1, 3DES, RSA-only key exchange | TLS 1.2+ defaults; ML-KEM where appropriate |
| `asynctimerchan` | Synchronous timer channels |
| `http.CloseNotifier` | `http.Request.Context` |
| `t.Fatal` in a spawned goroutine | `t.Error` plus return |
| `time.After` in a loop | `time.NewTimer`/`Reset` or a context |

## Removed in Go 1.27

- `tls10server`, `tlsrsakex`, `tls3des`, `tlsunsafeekm`, and `x509keypairleaf`
  `GODEBUG` settings are removed. TLS 1.2+ and the new defaults apply.
- `asynctimerchan` is removed; timer channels are synchronous.

## Deprecated earlier, still relevant

- `io/ioutil` is deprecated.
- `math/rand.Seed` is deprecated; `math/rand/v2` has no global `Seed`.
- `runtime.SetFinalizer` is superseded by `runtime.AddCleanup` for new code.
- `ReverseProxy.Director` is deprecated; use `Rewrite`.
- `crypto/rsa` PKCS#1 v1.5 encryption is deprecated.
- `Server.DisableClientPriority` exists only for the old round-robin HTTP/2
  behavior; do not set it without a measured reason.

## `go fix`

Run `go fix ./...` on a branch, read the diff, and keep it only when the tests
pass. Go 1.27 includes the `atomictypes`, `embedlit`, `slicesbackward`, and
`unsafefuncs` modernizers; the `waitgroup` analyzer is now `waitgroupgo`.

## Verify

```bash
go version
grep '^go ' go.mod go.work 2>/dev/null
go vet ./...
go test ./...
```

`go test` runs the `stdversion` vet check by default in Go 1.27. It catches a
standard-library symbol that is too new for the `go` line. `go build` catches a
language feature that is too new.

If the module's `go` line is below 1.27, the correct output is an upgrade
recommendation, not a compatibility patch.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.27 release blog](https://go.dev/blog/go1.27)
- [Generic Methods](https://go.dev/blog/generic-methods)
- [Go toolchains](https://go.dev/doc/toolchain)
- [`go fix`](https://go.dev/doc/go1.27)
