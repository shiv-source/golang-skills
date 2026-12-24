# Go 1.27 Modernization

## Read this when

Reviewing Go 1.27 language, standard-library, runtime, or upgrade changes
before modernizing code. For Go 1.21–1.26 modernizations, read
`versions-1.21-1.26.md`; for deprecated packages, read `deprecated-apis.md`
through `../modern-go.md`.

**Version:** Go 1.27.x only. This skill does not write code for older Go
versions. Use the current 1.27 security patch (as of 2026-12-25) for the
below baseline; keep `go.mod` on `1.27.x` without a patch pin.

## Hard rules

- Read the nearest `go.mod` first; a `go` line below `1.27` gets an upgrade
  recommendation, never a compatibility branch.
- Write only Go 1.27 language and standard-library APIs; a newer toolchain does
  not authorize a newer feature. Fix `stdversion` or language-version failures
  in code, not by lowering the `go` line.
- Verify upgrade risks before rewriting: removed GODEBUG values, JSON v2
  strictness, and runtime/platform changes can fail builds or change behavior
  without a compiler error.
- One source of truth: JSON details live in `../data-json-io.md`, security/PQC
  in `../security.md`, tooling in `../modules-and-tooling.md` and `tooling.md`,
  performance in `../performance.md`, and HTTP in `../http-services.md` /
  `../http-operations.md`.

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
  satisfy an interface method. Use a package-level generic function when the
  operation must be part of an interface contract.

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
  determines them; see `../language-and-idioms.md#generics`.

## Go 1.27 standard library and runtime

| Package / feature | Use |
| --- | --- |
| `encoding/json/v2`, `encoding/json/jsontext` | Stable stricter API, options, faster unmarshal, token streaming. Keep existing v1 until a tested migration (`../data-json-io.md`). |
| `uuid` | Standard UUIDs: `New`, `NewV4`, `NewV7`, `Parse`, `MustParse`; prefer over third-party packages for new code after checking feature needs. |
| `crypto/mldsa` | FIPS 204 ML-DSA; docs recommend `MLDSA44` for most applications. |
| `crypto/tls` | `MLDSA44/65/87` schemes, `MLKEM1024` opt-in, current-patch PQC defaults (`../security.md`). |
| `runtime/pprof` | `goroutineleak` profile is GA; reports permanently blocked goroutines. |
| `httptest.NewTestServer` | In-memory HTTP server for `testing/synctest` and ordinary tests. |
| `testing/synctest.Sleep` | Virtual-clock sleep plus wait; no real time. |
| `net/http` | `Server.MaxHeaderValueCount` (default 500), HTTP/1 auto-drain on body close, HTTP/2 priority; `DisableClientPriority` restores old round-robin behavior. |
| `strings.CutLast`, `bytes.CutLast` | Split around the last separator without index arithmetic. |
| `net/url` | `URL.Clone()` and `Values.Clone()` deep-copy before mutation. |
| `math/big` | `(*Int).Divide(x, y, r, mode)` supports `Trunc`, `Floor`, `Round`, and `Ceil` rounding modes. |
| `hash/maphash` | `Hasher[T]` and `ComparableHasher[T]` contracts for hash-based structures. |
| `database/sql` | `ConvertAssign` and `driver.RowsColumnScanner` for scanner/driver integration (`../database.md`). |
| `runtime/secret` | Go 1.26+ `secret.Do` (`GOEXPERIMENT=runtimesecret`, Linux amd64/arm64); Go 1.27 makes goroutines spawned inside `secret.Do` inherit secret mode (`../security.md`). |

Also: `go test -json` adds `OutputType`; tools accept `@file` response files;
`go tool trace -http=:port` binds loopback; tracebacks include pprof labels
(`GODEBUG=tracebacklabels=0`); `vet` warns on `%w` with `*E`; `simd` /
`archsimd` are experimental (`GOEXPERIMENT=simd`).

## Current-patch PQC and security baseline

The current 1.27 security patch (as of 2026-12-25) verifies Ed25519 + ML-DSA-44
checksum signatures, prefers PQ TLS key shares (`X25519MLKEM768`/P-384), ships
FIPS module v1.26.0 (`GOFIPS140=v1.26.0`), and deprecates `tls.Config.Rand`
(tests use `testing/cryptotest.SetGlobalRandom`). Earlier 1.27 patches lack
those security/TLS/FIPS updates; use the current patch while keeping `go.mod`
on `1.27.x`. Do not set `CurvePreferences` by habit; it or `go.mod < 1.24` can
disable PQ. See `../security.md`.

## Write this, not that: Go 1.27

| Do not write | Write in Go 1.27 |
| --- | --- |
| A package-scope generic helper for one receiver type | A generic method when it must not be an interface contract |
| `strings.LastIndex` slicing for the last separator | `strings.CutLast` / `bytes.CutLast` |
| Manual map-copy loop for `url.Values` | `url.Values.Clone()`; `URL.Clone()` for URLs |
| Sign-correction `QuoRem` dance for floor/ceil division | `big.Int.Divide` with an explicit rounding mode |
| `github.com/google/uuid` or `gofrs/uuid` in new code | Standard `uuid` after checking v3/v5/scanner needs |
| New v1 JSON code without a migration plan | Deliberate `encoding/json/v2` choice with wire tests |
| Manual HTTP/1 response-body drain | Close the body; Go 1.27 auto-drains up to 50 ms/256 KB |
| `tls.Config.Rand` in production | Leave nil; tests use `cryptotest.SetGlobalRandom` |

## Go 1.27 upgrade risks (verify, don't rewrite)

- **Removed GODEBUG settings.** `tls10server`, `tlsrsakex`, `tls3des`,
  `tlsunsafeekm`, `x509keypairleaf`, `gotypesalias`, and `asynctimerchan` are
  removed or permanently fixed. A `godebug` line in `go.mod` or `//go:debug`
  pinning an old value now fails the build; use the final pre-removal default.
- **JSON v2 strictness.** v2 rejects duplicate object names and invalid UTF-8,
  matches fields case-sensitively, and marshals nil slices/maps as `[]`/`{}`.
  `GOEXPERIMENT=nojsonv2` is a temporary compatibility bridge, not a steady-state
  choice; test real payloads before changing (`../data-json-io.md`).
- **Size-specialized allocator.** Go 1.27 allocates small objects faster by
  default; `GOEXPERIMENT=nosizespecializedmalloc` is only a diagnostic opt-out
  (`../performance.md`).
- **Platform floor.** Darwin requires macOS 13 Ventura+; `linux/ppc64` uses
  ELFv2 ABI. Check deployment targets before the bump (`../modules-and-tooling.md`).
- **Tracebacks.** `go 1.27+` modules include `runtime/pprof` goroutine labels in
  tracebacks by default; disable with `GODEBUG=tracebacklabels=0` if labels leak
  sensitive data (`../troubleshooting.md`).
- **Compressed output.** The new `compress/flate` encoder can change compressed
  bytes and hashes across `archive/zip`, `compress/gzip`, `compress/zlib`, and
  `image/png`; re-baseline golden archives, checksums, and artifacts.
- **ServeMux redirects.** Trailing-slash redirects changed from `301` to `307`;
  verify method-preserving behavior.
- **URL host strictness.** `net/url.Parse` rejects malformed hosts with extra
  colons such as `http://::1/` and `http://localhost:80:80/`;
  `GODEBUG=urlstrictcolons=0` restores old parsing for a migration window.
- **UnixConn EOF.** `net.UnixConn` read methods return `io.EOF` directly instead
  of wrapping it in `net.OpError`; update error-type assumptions and tests.
- **Toolchain.** `bzr` support is removed from the `go` command; migrate any
  module dependency still hosted on a bzr server.

## `go fix` and tooling

Run `go fix` on a clean branch, review the diff, and keep it only when tests
pass. See `tooling.md` for the analyzer list, `golangci-lint modernize`, and
verification commands.

## Verify

```bash
go version
grep '^go ' go.mod go.work 2>/dev/null
go fix -diff ./...
go vet ./...
go test ./...
```

`go test` runs `stdversion` by default in Go 1.27 and catches standard-library
symbols too new for the `go` line; `go build` catches language features too new.
If the module's `go` line is below 1.27, output an upgrade recommendation, not a
compatibility patch.

## Related references

- Read `../security.md` for PQC, FIPS, crypto, and TLS policy.
- Read `../modules-and-tooling.md` for module versions, `go fix`, and layout.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.27 release blog](https://go.dev/blog/go1.27)
- [Go release history](https://go.dev/doc/devel/release)
- [Generic Methods](https://go.dev/blog/generic-methods)
- [A new Go API for JSON](https://go.dev/blog/jsonv2)
- [Go, 256-bit ECC, and Post-Quantum Cryptography](https://go.dev/blog/go-256ecc-pqc)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
