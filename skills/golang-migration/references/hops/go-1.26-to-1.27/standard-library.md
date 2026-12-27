# Standard library: Go 1.26 to 1.27

## Read this when

Applying or reviewing Go 1.26 → 1.27 standard-library changes: JSON v2, ML-DSA, TLS/x509 crypto, HTTP 50 ms/256 KiB
draining, UnixConn EOF, httptest/synctest, compression, and new APIs. Read with `coverage.md` and the shared workflow.

**Version:** Hop `go-1.26-to-1.27`; source Go 1.26.x → destination Go **1.27.5** (verified 2026-12-26). Standalone.

## Hard rules

- Review required TLS/x509/ECDSA, HTTP auto-drain/header-limit, and `net.UnixConn` behavior changes and update tests
  before edits; verify with `GOTOOLCHAIN=go1.27.5`.
- `encoding/json` v1 remains supported (backed by v2; error text may differ). v2 adoption is optional/recommended
  planning, not an exit blocker; never claim v1 is removed or deprecated.
- Optional APIs (ML-DSA, uuid, simd, httptest/synctest, new helpers) are non-blocking; adopt with tests and record
  decisions. Do not copy current-target `golang` guide content into this leaf.

## JSON v2, ML-DSA, and new APIs

- **JSON v2 (recommended review, optional adoption).** `encoding/json/v2` and `encoding/json/jsontext` are stable. v1 is
  backed by v2 and remains supported (error text may differ); `GOEXPERIMENT=nojsonv2` restores the old v1
  implementation. v2 has strict defaults: invalid UTF-8, duplicate object names, nil slice/map handling (`[]`/`{}`),
  case-sensitive matching, `omitempty`, and `time.Duration`. Experiment options were removed/renamed (`format`,
  `unknown`, `DiscardUnknownMembers`, `SkipFunc`; `inline`→`embed`). Run JSON tests/goldens/error assertions on 1.27.5;
  adopt v2 only behind tests (see `Before and after`); remove any old experiment options.
- **ML-DSA (optional).** `crypto/mldsa` implements FIPS 204 (`Most applications should use MLDSA44`); `crypto/x509`
  supports ML-DSA keys; TLS 1.3 has `MLDSA44`/`MLDSA65`/`MLDSA87`; signatures are 2420/3309/4627 bytes. Adopt only if
  needed, test token/certificate sizes, verify FIPS module v1.26.0+ availability, and record the decision.
- **Other new APIs (optional).** `uuid` (`New`, `NewV4`, `NewV7`, `Parse`, `MustParse`); experimental
  `simd`/`simd/archsimd` (`GOEXPERIMENT=simd`); `bytes`/`strings.CutLast`; `math/big.Int.Divide` rounding modes;
  `math/rand/v2` `(*Rand).N`; `net/url` `URL.Clone`/`Values.Clone`; `database/sql.ConvertAssign` and
  `driver.RowsColumnScanner`; `hash/maphash` `Hasher`/`ComparableHasher`; `go/constant.StringLen`,
  `go/scanner.Scanner.End`, `go/token.File.String`, `go/types.Hasher`; Unicode 15→17 (refresh string/golden tests).
  Record adoption or deferral.

## TLS, X.509, and crypto (required)

- **`crypto/tls`:** `Config.Rand` is deprecated—leave it nil in production and use `testing/cryptotest.SetGlobalRandom`
  in tests (see `deprecations-and-removals.md`). `MLKEM1024` is available in `CurvePreferences`; `LocalCertificate` and
  QUIC `ClientHelloInfoConn` are new; explicit PQ hybrid choices override `tlsmlkem=0`/`tlssecpmlkem=0`. Review and test
  TLS configuration, PQ behavior, and interop.
- **`crypto/x509`:** `SystemCertPool` honors `SSL_CERT_FILE`/`SSL_CERT_DIR` on Windows and Darwin
  (`GODEBUG=x509sslcertoverrideplatform=0` disables); raw signature algorithms and ML-DSA support are available. Test
  platform certificate-environment behavior and any custom verifier.
- **`crypto/ecdsa`:** rejects mismatched hash lengths with a non-nil `SignerOpts`; audit signing callers and tests and
  verify the new error behavior.

## HTTP, testing, and other stdlib changes

- **`net/http` (required):** HTTP/1 response bodies auto-drain on close up to **50 ms / 256 KiB**
  (`maxPostCloseReadTime` / `maxPostCloseReadBytes` in go1.27.5), so remove redundant manual drains for small bodies;
  retain explicit draining for large or slow unread bodies where connection reuse matters; `Server.MaxHeaderValueCount`
  defaults to `DefaultMaxHeaderValueCount = 500`; HTTP/2 priority and `DisableClientPriority`; ALPN on custom `net.Conn`
  exposing `ConnectionState()`; `net.UnixConn` reads return `io.EOF` directly. Test client/server behavior, header
  counts, HTTP/2 priority, ALPN, and Unix sockets.
- **`httptest`/`testing` (optional):** `httptest.NewTestServer(t, handler)` provides an in-memory server compatible with
  `testing/synctest`; `testing/synctest.Sleep` advances bubble time; earlier in-memory network behavior avoids ports.
  Modernize tests only where it helps; record decisions.
- **Recommended:** `compress/flate` speed improved and output may differ (`archive/zip`, `compress/gzip`,
  `compress/zlib`, `image/png`)—refresh compressed/image goldens; `net/url` `URL.Clone`/`Values.Clone`; `go test -json`
  `OutputType`; `go tool trace -http` binds localhost; `go vet` warns on `%w` with `*E`; `go test` runs `stdversion` by
  default. Fix `%w`/`stdversion` findings in code, not by lowering the `go` line.

## Before and after

```go
// Partial: data is a JSON object; import json "encoding/json".
// Before (source; Go 1.27 v1 remains supported: duplicate names last-wins, invalid UTF-8 replaced).
func decodeObject(data []byte) (map[string]any, error) {
	var out map[string]any
	err := json.Unmarshal(data, &out)
	return out, err
}
```

```go
// Partial: data is a JSON object; import jsonv2 "encoding/json/v2".
// After (Go 1.27 host; optional strict adoption: duplicate names and invalid UTF-8 are errors).
func decodeObject(data []byte) (map[string]any, error) {
	var out map[string]any
	err := jsonv2.Unmarshal(data, &out)
	return out, err
}
```

## Checklist

- [ ] JSON tests/goldens/error assertions reviewed on `go1.27.5`; optional v2 adoption tested or deferred; old
      experiment options removed.
- [ ] Optional ML-DSA, uuid, simd, new helper, and httptest/synctest decisions recorded; Unicode 17/golden tests run.
- [ ] TLS/x509/ECDSA required changes tested: `Config.Rand` replacement, cert-env override, MLKEM/ML-DSA/PQ behavior,
      ECDSA hash-length mismatch.
- [ ] Redundant HTTP/1 manual drains removed, large/slow drain cases tested; header-count/HTTP2/ALPN/UnixConn tests
      passed; compressed/image goldens refreshed.
- [ ] `go vet` `%w` warnings and `stdversion` failures fixed in code; `After` example compiles on go1.27.5.

## Related references

- Read `deprecations-and-removals.md` for `Config.Rand`, removed GODEBUGs, and other deprecated/removed APIs.
- Read `coverage.md` for the authoritative rows, action classes, and verification methods.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.27 release blog](https://go.dev/blog/go1.27)
- [A new Go API for JSON](https://go.dev/blog/jsonv2) and [JSON v2 migration guide](https://go.dev/doc/jsonv2-migration)
- [crypto/mldsa](https://pkg.go.dev/crypto/mldsa), [httptest](https://pkg.go.dev/net/http/httptest),
  [testing/synctest](https://pkg.go.dev/testing/synctest)
- [Go source at go1.27.5](https://github.com/golang/go/tree/go1.27.5)
