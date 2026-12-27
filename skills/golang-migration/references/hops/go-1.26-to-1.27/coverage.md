# Coverage ledger: Go 1.26 to 1.27

## Read this when

Planning/verifying Go 1.26 → 1.27 hop; use `workflow.md`, `index.md`, `checklist.md`.

**Version:** Coverage for `go-1.26-to-1.27`; source Go 1.26.x → destination **1.27.5** (verified 2026-12-26); re-verify
latest stable 1.27 patch before executing. Standalone.

## Hard rules

- Classes: `required` lands; `recommended` lands or recorded deferral; `optional` never blocks; `no-action` cites
  evidence. Read the owning leaf; record result/evidence in checkpoint.
- Codes = dimensions/leaves (six present): L language-and-compiler, R runtime-and-platform, S standard-library, T
  toolchain-and-modules, G security-and-compatibility, D deprecations-and-removals (`.md`). Go 1.28 dependency blocks
  the hop. Labels map to Sources.

## Coverage ledger

| Dim/leaf | Item (source)                                                                                                                                                                                                                                                                                                                              | Class       | Verification                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | ----------------------------------------------------------------------- |
| L        | Generic methods concrete; no interface type params/satisfaction; explicit/implicit instantiation (N27, GM)                                                                                                                                                                                                                                 | optional    | Test/record; Before/After.                                              |
| L        | Struct literal keys any field selector (promoted/embedded); generalized inference (N27)                                                                                                                                                                                                                                                    | optional    | Test/record.                                                            |
| L        | Compiler //line relative names, closure names, symbol/code-pointer updates; linker -macos/-macsdk defaults 13.0.0/26.2.0 (N27)                                                                                                                                                                                                             | recommended | Build/test; macOS flags.                                                |
| R        | Size-specialized allocation <80 B (~30% cut, ~1% overall, ~60 KB binary); GOEXPERIMENT=nosizespecializedmalloc diagnostic, removal 1.28 (N27)                                                                                                                                                                                              | no-action   | Evidence; no edit.                                                      |
| R        | goroutineleak pprof GA; goroutineleakprofile deleted; pprof labels in 1.27+ tracebacks (GODEBUG=tracebacklabels=0); runtime/secret inheritance (N27)                                                                                                                                                                                       | recommended | Remove experiment; test trace/profile/secret.                           |
| R        | asynctimerchan removed (sync timers); Darwin macOS 13+; linux/ppc64 ELFv2 (kernel 3.13+) (N27)                                                                                                                                                                                                                                             | required    | Remove; test timers/platform CI.                                        |
| S        | json/v2+jsontext stable; v1 backed by v2/supported (text differs); nojsonv2 restores v1; v2 strict: UTF-8, dup names, nil slice/map, case, omitempty, Duration; options format/unknown/DiscardUnknownMembers/SkipFunc removed, inline→embed (N27, JV)                                                                                      | recommended | JSON tests; optional v2 pair; drop old options.                         |
| S        | crypto/mldsa (FIPS 204; MLDSA44 recommended); crypto/x509 ML-DSA; TLS 1.3 MLDSA44/65/87; 2420/3309/4627-byte signatures (N27, MD)                                                                                                                                                                                                          | optional    | Test/size-check.                                                        |
| S        | uuid New/NewV4/NewV7/Parse/MustParse; experimental simd and simd/archsimd (GOEXPERIMENT=simd) (N27)                                                                                                                                                                                                                                        | optional    | Test/record.                                                            |
| S        | bytes/strings.CutLast; big.Int.Divide; rand/v2 (*Rand).N; url URL.Clone/Values.Clone; sql.ConvertAssign, driver.RowsColumnScanner; maphash Hasher/ComparableHasher; go/constant.StringLen, scanner.Scanner.End, token.File.String, types.Hasher; Unicode 15→17 (N27)                                                                       | optional    | Test/record.                                                            |
| S        | tls Config.Rand deprecated (tests: cryptotest.SetGlobalRandom), MLKEM1024, LocalCertificate, QUIC ClientHelloInfoConn, PQ overrides tlsmlkem=0/tlssecpmlkem=0; x509 SystemCertPool SSL_CERT_FILE/SSL_CERT_DIR on Windows/Darwin (x509sslcertoverrideplatform=0), raw sig algs, ML-DSA; ecdsa hash-mismatch rejection with SignerOpts (N27) | required    | Replace Config.Rand; test TLS/x509/ECDSA/env.                           |
| S        | net/http HTTP/1 auto-drain on close up to 50 ms / 256 KiB (maxPostCloseReadTime/maxPostCloseReadBytes); Server.MaxHeaderValueCount default 500 (DefaultMaxHeaderValueCount); HTTP/2 priority + DisableClientPriority; ALPN ConnectionState(); net.UnixConn reads io.EOF (N27, source)                                                      | required    | Remove small-body drains; keep large/slow; test header/HTTP2/ALPN/Unix. |
| S        | httptest.NewTestServer in-memory (synctest); synctest.Sleep; in-memory network avoids ports (N27, HT, SY)                                                                                                                                                                                                                                  | optional    | Test/record.                                                            |
| S        | compress/flate output differs (archive/zip, gzip, zlib, image/png); net/http MaxHeaderValueCount; URL clones; go test -json OutputType; go tool trace -http localhost; go vet %w/*E; go test stdversion (N27)                                                                                                                              | recommended | Refresh goldens; test JSON/trace; fix vet/stdversion.                   |
| T        | go fix: +atomictypes/embedlit/slicesbackward/unsafefuncs, -fmtappendf, waitgroup→waitgroupgo; go doc package@version/-ex; tidy merges duplicate require (go 1.27+); gofmt arch-independent; removed GODEBUGs: env ignored, `go.mod`/`//go:debug` final default only; bzr removed; @file response files (N27, GF)                           | required    | Review go fix; test doc/tidy/gofmt                                      |
| T        | go mod init on 1.27.5 writes 1.27.5; use go mod edit -go=1.27 for go 1.27 (N27/local)                                                                                                                                                                                                                                                      | recommended | Edit go.mod; verify; tidy.                                              |
| G        | Patches 1.27.1–1.27.5 security fixes (crypto/tls, x509, html/template, net/http, net/textproto, os, encoding/json, json/v2, mime, mime/multipart, go, cgo, compiler, linker) (RH)                                                                                                                                                          | required    | Target 1.27.5+; scan/test.                                              |
| G        | Go 1.27.5: checksum Ed25519+ML-DSA-44; TLS 1.3 group preference/tlskex/tlsauth backports (tlsdemote256ecc=0); FIPS v1.26.0 final snapshot (GOFIPS140=v1.26.0), certified v1.0.0 until 1.28; earlier patches lack these (checksum, TLS backports, final FIPS snapshot)                                                                      | required    | Pin 1.27.5; verify PQC/FIPS/checksum.                                   |
| G        | Removed 1.27: asynctimerchan, gotypesalias, tlsunsafeekm, tlsrsakex, tls10server, tls3des, x509keypairleaf; defaults tracebacklabels=1, x509sslcertoverrideplatform=1; planned removal 1.31; env ignored, `go.mod`/`//go:debug` final default only, old value fails (GD)                                                                   | required    | Audit env/`go.mod`/`//go:debug`; remove old values.                     |
| D        | Removed bzr; GODEBUGs above; Config.Rand deprecated; fmtappendf removed; waitgroup→waitgroupgo; goroutineleakprofile deleted; v2 option changes; net.UnixConn EOF; go/types alias fixed (N27)                                                                                                                                              | required    | Remove/replace; Before/After; build/test.                               |

## Checklist

- [ ] Rows done/justified; optional decisions and no-action evidence recorded; six dimensions reviewed.
- [ ] Leaves read and verification run/recorded; dependency readiness recorded; no Go 1.28 dependency skipped/combined.
- [ ] Required/recommended edits, `go 1.27` line, pins, CI, containers, docs landed.
- [ ] Verification, PQC/FIPS, GODEBUG, deprecation sweep recorded.

## Related references

- Read `checklist.md` for the executable order, exit gate, and checkpoint template.
- Read `index.md` for the hop boundary and leaf routing.

## Sources

- `N27` — [Go 1.27 notes](https://go.dev/doc/go1.27)
- `RH` — [Releases](https://go.dev/doc/devel/release)
- `GD` — [GODEBUG](https://go.dev/doc/godebug)
- `GF` — [go fix blog](https://go.dev/blog/gofix)
- `JV` — [JSON v2 blog](https://go.dev/blog/jsonv2), [migration](https://go.dev/doc/jsonv2-migration)
- `GM` — [Generic methods](https://go.dev/blog/generic-methods)
- `PQC` — [PQC blog](https://go.dev/blog/go-256ecc-pqc)
- `FIPS` — [FIPS 140-3](https://go.dev/doc/security/fips140)
- `MD` — [crypto/mldsa](https://pkg.go.dev/crypto/mldsa); `HT` — [httptest](https://pkg.go.dev/net/http/httptest); `SY`
  — [testing/synctest](https://pkg.go.dev/testing/synctest)
- Go source: [go1.27.5](https://github.com/golang/go/tree/go1.27.5) (`net/http/transport.go`); local go1.27.5
  `go mod init`/GODEBUG probes (2026-12-26).
