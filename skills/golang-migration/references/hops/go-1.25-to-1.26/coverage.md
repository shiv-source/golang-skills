# Coverage ledger: Go 1.25 to 1.26

## Read this when

Planning or verifying the Go 1.25 → 1.26 hop; use with `workflow.md`, `index.md`, and `checklist.md`.

**Version:** Coverage for `go-1.25-to-1.26`; source Go 1.25.x → destination **1.26.12** (verified 2026-12-26); re-verify
the latest stable 1.26 patch before executing. Standalone.

## Hard rules

- Classes: `required` lands; `recommended` lands or has a recorded deferral; `optional` never blocks; `no-action` cites
  evidence. Read the owning leaf; record evidence/result in the checkpoint.
- A Go 1.27 dependency blocks this hop. Source labels and leaf codes (L/R/S/T/G/D) map to Sources below.

## Coverage ledger

### L — Language and compiler (`language-and-compiler.md`)

| Item (source)                                                                                        | Class       | Leaf | Verification              |
| ---------------------------------------------------------------------------------------------------- | ----------- | ---- | ------------------------- |
| `new` expression; generic self-reference (`N26`)                                                     | optional    | L    | Test/record if used.      |
| Slice backing stores on stack; `-compile=variablemake`; `-gcflags=all=-d=variablemakehash=n` (`N26`) | optional    | L    | Benchmark/bisect; record. |
| Linker layout: `.go.module`, `.gopclntab`, no `.gosymtab`, sorted ELF, Mach-O names (`N26`)          | recommended | L    | Build + tool check.       |

### R — Runtime and platform (`runtime-and-platform.md`)

| Item (source)                                                                                                                                                                        | Class       | Leaf | Verification                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | ---- | --------------------------------- |
| Green Tea GC default; `GOEXPERIMENT=nogreenteagc` removed in 1.27 (`N26`)                                                                                                            | recommended | R    | Benchmark/trace; temp opt-out.    |
| cgo faster; 64-bit heap randomization; `GOEXPERIMENT=norandomizedheapbase64` (`N26`)                                                                                                 | no-action   | R    | Evidence; no edit.                |
| `goroutineleak` pprof profile (`GOEXPERIMENT=goroutineleakprofile`) (`N26`)                                                                                                          | optional    | R    | Test/record if used.              |
| Ports: macOS 12 last; `windows/arm` removed; `freebsd/riscv64` broken; `linux/ppc64` ELFv1 last; `linux/riscv64` race; s390x reg args; Wasm conversions; `windows/arm64` cgo (`N26`) | required    | R    | Cross-build/test; update CI/docs. |

### S — Standard library (`standard-library.md`)

| Item (source)                                                                                                                                                                                                                                                                                                               | Class       | Leaf | Verification                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ---- | --------------------------------------- |
| `crypto/hpke`; experimental `simd/archsimd` (`GOEXPERIMENT=simd`, amd64); `runtime/secret` (`GOEXPERIMENT=runtimesecret`, Linux amd64/arm64) (`N26`)                                                                                                                                                                        | optional    | S    | Test/record if used.                    |
| `dsa`/`ecdh`/`ecdsa`/`ed25519`/`rand`/`rsa` ignore random `io.Reader`; `GODEBUG=cryptocustomrand=1`; stricter `rsa.PrivateKey.Validate`/`D`; `rsa.EncryptOAEPWithOptions` (`N26`)                                                                                                                                           | required    | S    | Audit readers; `cryptotest`; test keys. |
| PKCS #1 v1.5 encryption funcs deprecated; `crypto/ecdsa` `big.Int` fields deprecated; `crypto/sha3` zero values; `crypto/subtle.WithDataIndependentTiming` inheritance (`N26`)                                                                                                                                              | recommended | S    | OAEP/`Bytes`/x509; test; Before/After.  |
| `crypto/fips140` v1.26.0 via `GOFIPS140`; `WithoutEnforcement`/`Enforced`/`Version`; faster `mlkem`; TLS `SecP256r1MLKEM768`/`SecP384r1MLKEM1024` default (`tlssecpmlkem=0`), `HelloRetryRequest`, QUIC error event (`N26`)                                                                                                 | recommended | S    | Review FIPS/TLS; test interop.          |
| New APIs: `errors.AsType`; `slog.NewMultiHandler`; `net` `DialIP/TCP/UDP/Unix`; `reflect` helpers; `testing.T/B/F.ArtifactDir` + `go test -artifacts`/`-outputdir`; `cryptotest.SetGlobalRandom`; `go/ast.ParseDirective`/`BasicLit.ValueEnd`; `os.Process.WithHandle`; `os/signal.NotifyContext` cause (`N26`)             | optional    | S    | Test/record if used.                    |
| `net/http`: `HTTP2Config.StrictMaxConcurrentRequests`, `Transport.NewClientConn`, cookies scoped to `Request.Host`, `ServeMux` 301→307; `httptest.Server.Client` `example.com`; `url.Parse` rejects colons (`urlstrictcolons=0`); `image/jpeg`; faster `io.ReadAll`; `go/types` alias (`gotypesalias` removed next) (`N26`) | required    | S    | Test HTTP/URL/image/types.              |
| `ReverseProxy.Director` deprecated → `Rewrite` (`N26`)                                                                                                                                                                                                                                                                      | recommended | S    | Replace; proxy tests; Before/After.     |

### T — Toolchain, modules, and build (`toolchain-and-modules.md`)

| Item (source)                                                                                                                                                                                  | Class       | Leaf | Verification                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ---- | ---------------------------------- |
| `go fix` rewritten; modernizers; `//go:fix inline`; historical fixers removed; `go tool fix help`; generated skipped; `cmd/doc`/`go tool doc` deleted; pprof `-http` flame graph (`N26`, `GF`) | recommended | T    | Review `go fix`; replace commands. |
| Bootstrap Go 1.24.6+; `go mod init` wrote `go 1.25.0` in 1.26.0, Go 1.26.12 writes `go 1.26.12`; use `go mod edit -go=1.26` (`N26`, source/probe)                                              | recommended | T    | Bootstrap; edit `go.mod`; verify.  |

### G — Security, compatibility, and GODEBUG (`security-and-compatibility.md`)

| Item (source)                                                                                                                                                                                                                                                                                               | Class    | Leaf | Verification                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ---- | -------------------------------- |
| Patches 1.26.1–1.26.12 security fixes (`crypto/x509`, `net/url`, `os`, `crypto/tls`, `html/template`, `net/http`, `mime`, `mime/multipart`, `go`, compiler) + bug fixes (`RH`)                                                                                                                              | required | G    | Target 1.26.12+; scan/test.      |
| GODEBUG 1.26: `urlstrictcolons`=1, `tlssecpmlkem`, `tracebacklabels` opt-in, `cryptocustomrand`=0; backports `httpcookiemaxnum`=3000, `urlmaxqueryparams`=10000, `htmlmetacontenturlescape` 1.26.1, `fips140ems` 1.26.6, `httpservecontentmaxranges` 1.26.9; removed errors in `go.mod`/`//go:debug` (`GD`) | required | G    | Audit config; test HTTP/URL/TLS. |
| Go 1.26.12 FIPS module v1.26.0 (CMVP #5581), Ed25519 + ML-DSA-44 checksum DB, `tlskex`/`tlsauth`; earlier 1.26 patches earlier module (`PQC`, `FIPS`)                                                                                                                                                       | required | G    | Pin 1.26.12; verify if used.     |

### D — Deprecations and removals (`deprecations-and-removals.md`)

| Item (source)                                                                                                                                | Class    | Leaf | Verification                 |
| -------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ---- | ---------------------------- |
| Removed 1.26: `cmd/doc`, `go tool doc`, historical `go fix` fixers, `windows/arm`, `.gosymtab`, `GOWASM` `signext`/`satconv` (`N26`)         | required | D    | Remove; grep + build/test.   |
| GODEBUGs removed in 1.27: `tlsunsafeekm`, `tlsrsakex`, `tls10server`, `tls3des`, `x509keypairleaf`, `gotypesalias`, `asynctimerchan` (`N26`) | required | D    | Remove now; record for 1.27. |

## Checklist

- [ ] Rows done/justified; optional decisions and no-action evidence recorded; six dimensions reviewed.
- [ ] Leaves read and verification run/recorded; dependency readiness recorded; no Go 1.27 dependency skipped/combined.
- [ ] Required/recommended edits, `go 1.26` line, toolchain pins, CI, containers, docs landed together.
- [ ] Destination verification and deprecation/GODEBUG sweep recorded in the checkpoint.

## Related references

- Read `checklist.md` for the executable order, exit gate, and checkpoint template.
- Read `index.md` for the hop boundary and leaf routing.

## Sources

- `N26` — [Go 1.26 notes](https://go.dev/doc/go1.26)
- `RH` — [Releases](https://go.dev/doc/devel/release)
- `GD` — [GODEBUG](https://go.dev/doc/godebug)
- `GF` — [go fix blog](https://go.dev/blog/gofix)
- `PQC` — [PQC blog](https://go.dev/blog/go-256ecc-pqc)
- `FIPS` — [FIPS 140-3](https://go.dev/doc/security/fips140)
- Go source: [go1.26.0](https://github.com/golang/go/tree/go1.26.0),
  [go1.26.12](https://github.com/golang/go/tree/go1.26.12); local go1.26.12 `go mod init` probe (2026-12-26).
