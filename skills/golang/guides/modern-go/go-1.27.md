# Go 1.27 Modernization

## Read this when

Reviewing Go 1.27 language, standard-library, runtime, or upgrade changes before modernizing code. For Go 1.21–1.26
modernizations, read `versions-1.21-1.26.md`; for deprecated packages, read `deprecated-apis.md` through `modern-go.md`.
For upgrades across Go minor versions, use `golang-migration`: one adjacent minor hop at a time, no direct jump.

**Version:** Go 1.27.x only; no older-Go code. Use the current 1.27 security patch (Go 1.27.5 at review) for the below
baseline; keep `go.mod` on a patch-free `go 1.27` line (`go mod init` writes the running patch; run
`go mod edit -go=1.27`).

## Hard rules

- Read the nearest `go.mod` first; a `go` line below `1.27` gets an upgrade recommendation, never a compatibility
  branch; upgrade stepwise via `golang-migration`.
- Write only Go 1.27 language and standard-library APIs; a newer toolchain does not authorize a newer feature. Fix
  `stdversion` or language-version failures in code, not by lowering the `go` line.
- Verify upgrade risks before rewriting: removed GODEBUG values, JSON v2 strictness, and runtime/platform changes can
  fail builds or change behavior without a compiler error.
- Details: `../data-json-io/data-json-io.md` (JSON), `../security/security.md` (security/PQC),
  `../modules-and-tooling/modules-and-tooling.md` (tooling), `../performance/performance.md` (performance), and
  `../http-services/http-services.md` / `../http-operations/http-operations.md` (HTTP).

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

Interface methods cannot declare type parameters, and a generic method cannot satisfy an interface method. Use a
package-level generic function when the operation must be part of an interface contract.

- **Promoted fields in struct literals.** A key may be any valid field selector for the struct type:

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

- **Generalized function type inference.** A generic function can be assigned, converted, or sent without explicit type
  arguments when the target type determines them; see `../language-and-idioms/generics.md`.

## Go 1.27 standard library and runtime

| Package / feature                                   | Use                                                                                                                                                                                     |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `encoding/json/v2`, `encoding/json/jsontext`        | Stable stricter API, options, faster unmarshal, token streaming; keep v1 until a tested migration (`../data-json-io/data-json-io.md`).                                                  |
| `uuid`                                              | Standard UUIDs: `New`, `NewV4`, `NewV7`, `Parse`, `MustParse`; prefer for new code after checking feature needs.                                                                        |
| `crypto/mldsa`                                      | FIPS 204 ML-DSA; docs recommend `MLDSA44` for most applications.                                                                                                                        |
| `crypto/tls`                                        | `MLDSA44/65/87` schemes, `MLKEM1024` opt-in, current-patch PQC defaults (`../security/security.md`).                                                                                    |
| `crypto/x509`                                       | ML-DSA key/signature algorithms (`../security/crypto-tls-fips.md`).                                                                                                                     |
| `runtime/pprof`                                     | `goroutineleak` profile is GA; reports permanently blocked goroutines.                                                                                                                  |
| `httptest.NewTestServer`                            | In-memory HTTP server for `testing/synctest` and ordinary tests.                                                                                                                        |
| `testing/synctest.Sleep`                            | Virtual-clock sleep plus wait; no real time.                                                                                                                                            |
| `net/http`                                          | `Server.MaxHeaderValueCount` (default 500), HTTP/1 auto-drain on body close, HTTP/2 priority, ALPN; `DisableClientPriority` restores round-robin (`../http-services/http-services.md`). |
| `strings.CutLast`, `bytes.CutLast`                  | Split around the last separator without index arithmetic.                                                                                                                               |
| `net/url`                                           | `URL.Clone()` and `Values.Clone()` deep-copy before mutation.                                                                                                                           |
| `math/big`                                          | `(*Int).Divide(x, y, r, mode)` supports `Trunc`, `Floor`, `Round`, and `Ceil` rounding modes.                                                                                           |
| `math/rand/v2`                                      | `(*Rand).N`; randomness policy in `deprecated-apis.md`.                                                                                                                                 |
| `unicode`                                           | Unicode 17 (`unicode.Version`); strings in `../language-and-idioms/values-and-collections.md`.                                                                                          |
| `hash/maphash`                                      | `Hasher[T]` and `ComparableHasher[T]` contracts for hash-based structures.                                                                                                              |
| `database/sql`                                      | `ConvertAssign` and `driver.RowsColumnScanner` for scanner/driver integration (`../database/database.md`).                                                                              |
| `go/constant`, `go/scanner`, `go/token`, `go/types` | API additions (`StringLen`, `Scanner.End`, `Hasher`/`HasherIgnoreTags`); see `../modules-and-tooling/go-source-tools.md`.                                                               |
| `runtime/secret`                                    | Go 1.26+ `secret.Do` (`GOEXPERIMENT=runtimesecret`, Linux amd64/arm64); Go 1.27 makes goroutines spawned inside `secret.Do` inherit secret mode (`../security/security.md`).            |

Also: `go test -json` adds `OutputType`; tools accept `@file` response files; `go tool trace -http=:port` binds
loopback; tracebacks include pprof labels (`GODEBUG=tracebacklabels=0`); `vet` warns on `%w` with `*E`; `simd` and
`simd/archsimd` are experimental (`GOEXPERIMENT=simd`).

## Current-patch PQC and security baseline

Go 1.27.5 backports GOSUMDB ML-DSA-44 checksum verification, TLS group-order/`tlskex`/`tlsauth` (`tlsdemote256ecc=0`),
and the FIPS v1.26.0 snapshot; Go 1.26 introduced PQ TLS defaults and FIPS v1.26.0. Use current patch with a patch-free
`go 1.27` line; avoid `CurvePreferences` habits (or `go.mod < 1.24`) that disable PQ. See
`../security/crypto-tls-fips.md`.

## Write this, not that: Go 1.27

| Do not write                                           | Write in Go 1.27                                           |
| ------------------------------------------------------ | ---------------------------------------------------------- |
| A package-scope generic helper for one receiver type   | A generic method when it must not be an interface contract |
| `strings.LastIndex` slicing for the last separator     | `strings.CutLast` / `bytes.CutLast`                        |
| Manual map-copy loop for `url.Values`                  | `url.Values.Clone()`; `URL.Clone()` for URLs               |
| Sign-correction `QuoRem` dance for floor/ceil division | `big.Int.Divide` with an explicit rounding mode            |
| `github.com/google/uuid` or `gofrs/uuid` in new code   | Standard `uuid` after checking v3/v5/scanner needs         |
| New v1 JSON code without a migration plan              | Deliberate `encoding/json/v2` choice with wire tests       |
| Manual HTTP/1 response-body drain                      | Close the body; Go 1.27 auto-drains up to 50 ms/256 KiB    |
| `tls.Config.Rand` in production                        | Leave nil; tests use `cryptotest.SetGlobalRandom`          |

## Go 1.27 upgrade risks (verify, don't rewrite)

- **Removed GODEBUG settings.** `tls10server`, `tlsrsakex`, `tls3des`, `tlsunsafeekm`, `x509keypairleaf`,
  `gotypesalias`, and `asynctimerchan` are removed or fixed; old values in `go.mod`/`//go:debug` now fail the `go`
  command.
- **JSON v2 strictness.** Duplicate names, invalid UTF-8, case matching, and nil `[]`/`{}` change behavior; test
  payloads before switching (`../data-json-io/data-json-io.md`).
- **Size-specialized allocator.** Small objects allocate faster; `GOEXPERIMENT=nosizespecializedmalloc` is diagnostic
  only (`../performance/optimization.md`).
- **Platform floor.** Darwin requires macOS 13+; `linux/ppc64` uses ELFv2 ABI.
- **Tracebacks.** `go 1.27+` modules include pprof goroutine labels; `GODEBUG=tracebacklabels=0` disables them if they
  leak data.
- **Compressed output.** The new `compress/flate` encoder changes bytes/hashes in zip, gzip, zlib, and PNG; re-baseline
  golden files (`../encoding-and-archives/encoding-and-archives.md`).
- **ECDSA hash length.** `crypto/ecdsa` signing with non-nil `SignerOpts` now errors when the hash does not match the
  digest length.
- **Earlier 1.26 behavior.** ServeMux redirects and malformed-host URL parsing changed in Go 1.26; see
  `versions-1.21-1.26.md` when upgrading from Go 1.25 or earlier.
- **UnixConn EOF.** `net.UnixConn` read methods return `io.EOF` directly instead of wrapping it in `net.OpError`; update
  error-type assumptions and tests.
- **Toolchain.** `go` removed `bzr` support; migrate dependencies hosted on bzr servers.

## `go fix` and tooling

Run `go fix` on a clean branch; keep only test-passing changes. See `tooling.md` for analyzers,
`golangci-lint modernize`, and verification commands.

## Verify

```bash
go version
grep '^go ' go.mod go.work 2>/dev/null
go fix -diff ./...
go vet ./...
go test ./...
```

`go test` runs `stdversion` by default in Go 1.27 and catches standard-library symbols too new for the `go` line;
`go build` catches new language features. A `go` line below 1.27 gets an upgrade recommendation, not a compatibility
patch.

## Related references

- Read `../security/crypto-tls-fips.md` for PQC, FIPS, crypto, and TLS policy.
- Read `../modules-and-tooling/modules-and-tooling.md` for module versions, `go fix`, and layout.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.27 release blog](https://go.dev/blog/go1.27)
- [Go release history](https://go.dev/doc/devel/release)
- [Generic Methods](https://go.dev/blog/generic-methods)
- [A new Go API for JSON](https://go.dev/blog/jsonv2)
- [Go, 256-bit ECC, and Post-Quantum Cryptography](https://go.dev/blog/go-256ecc-pqc)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
