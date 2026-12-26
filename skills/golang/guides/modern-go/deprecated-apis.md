# Deprecated and Replaced APIs

## Read this when

Replacing deprecated packages, APIs, or patterns with Go 1.27 equivalents, or checking whether an import/API still earns
its place. Go 1.27-only additions are in `go-1.27.md`; release-by-release modernizations are in `versions-1.21-1.26.md`.

**Version:** Go 1.27.x only. **Reviewed:** 2026-12-25 against Go 1.27.x standard-library docs/source.

## Hard rules

- Verify the replacement against the package's current Go 1.27.x docs before editing. Do not churn untouched code just
  to remove a spelling variant.
- Do not label a package or API deprecated unless Go docs say so. `math/rand` is not deprecated as a package, but
  `Seed`/`Read` are deprecated and `math/rand/v2` is preferred for new/changed non-security work.
- Security-critical migrations (`crypto/elliptic` direct ECDH, cipher modes, RSA PKCS#1 v1.5, `tls.Config.Rand`) are
  behavior changes: add tests/wire compatibility checks and keep the owning policy in `../security/security.md`.
- Keep one source of truth: `unsafe`/reflection/header rules in `../safety/safety.md`, HTTP proxy rules in
  `../http-operations/http-operations.md`, JSON v1/v2 policy in `../data-json-io/data-json-io.md`, UUID migration in
  `../data-json-io/data-json-io.md`.
- Use `go mod why -m <module>` before removing a dependency; replace imports, then run `go mod tidy` and
  `go mod verify`. Check APIs the replacement lacks.

## Replacement table

| Deprecated/replaced                                                                                                                                    | Use in Go 1.27.x                                                                                                                                                                                                                                                     | Caveat                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `math/rand.Seed`, top-level `math/rand.Read`                                                                                                           | `math/rand/v2` (`IntN`, `Int64N`, `N[T]`, `(*Rand).N` in Go 1.27; auto-seeded, no package-level `Read`; `(*ChaCha8).Read` exists)                                                                                                                                    | Package `math/rand` is not deprecated; use `crypto/rand` for secrets                                                                                          |
| `crypto/elliptic` for ECDH/key exchange                                                                                                                | `crypto/ecdh`                                                                                                                                                                                                                                                        | Keep `elliptic.P224/P256/P384/P521` values for `crypto/ecdsa`                                                                                                 |
| `crypto/ecdsa.PublicKey.X`/`Y`, `PrivateKey.D`                                                                                                         | Public keys: `Bytes`/`ParseUncompressedPublicKey` or `crypto/x509` PKIX marshal/parse; private keys: `Bytes`/`ParseRawPrivateKey`, `MarshalPKCS8PrivateKey`/`ParsePKCS8PrivateKey`, or SEC 1 DER (`MarshalECPrivateKey`/`ParseECPrivateKey`); `crypto/ecdh` for ECDH | Raw fields can produce invalid keys and bypass internal optimizations; see `crypto/ecdsa` docs and `../security/security.md`                                  |
| `crypto/x509.EncryptPEMBlock`, `DecryptPEMBlock`, `IsEncryptedPEMBlock`                                                                                | Authenticated encryption (AEAD) or a secret manager; encode public keys as PKIX and private keys as PKCS#8/SEC 1 with `encoding/pem`                                                                                                                                 | RFC 1423 PEM encryption is unauthenticated and vulnerable to padding oracles; see `../security/security.md`                                                   |
| `archive/zip.FileHeader.ModifiedTime`/`ModifiedDate` (`ModTime`/`SetModTime`), 32-bit `CompressedSize`/`UncompressedSize`; `archive/tar.Header.Xattrs` | `zip.FileHeader.Modified`, `CompressedSize64`/`UncompressedSize64`; `tar.Header.PAXRecords`                                                                                                                                                                          | MS-DOS time loses extended timestamp/timezone data; 32-bit sizes saturate at `^uint32(0)` (ZIP64); `Xattrs` is PAX-only; see `archive/zip`/`archive/tar` docs |
| `reflect.SliceHeader` / `reflect.StringHeader`                                                                                                         | `unsafe.Slice`, `unsafe.String`, `unsafe.SliceData`, `unsafe.StringData`                                                                                                                                                                                             | See `../safety/safety.md`; do not construct headers manually                                                                                                  |
| `reflect.PtrTo`                                                                                                                                        | `reflect.PointerTo`                                                                                                                                                                                                                                                  | Same behavior; `PtrTo` is the old spelling                                                                                                                    |
| `runtime.GOROOT()`                                                                                                                                     | `go env GOROOT` / locate the `go` binary                                                                                                                                                                                                                             | Binary may run on a different machine                                                                                                                         |
| `runtime.SetFinalizer`                                                                                                                                 | `runtime.AddCleanup`                                                                                                                                                                                                                                                 | See `../safety/safety.md`; cleanup lifetime differs                                                                                                           |
| `cipher.NewOFB`, `cipher.NewCFBEncrypter`/`Decrypter`                                                                                                  | AEAD (`AES-GCM`, ChaCha20-Poly1305) or `NewCTR` where appropriate                                                                                                                                                                                                    | CFB/OFB are unauthenticated and deprecated                                                                                                                    |
| `golang.org/x/crypto/{sha3,hkdf,pbkdf2}`                                                                                                               | `crypto/sha3`, `crypto/hkdf`, `crypto/pbkdf2`                                                                                                                                                                                                                        | After replacing imports, run `go mod tidy` and `go mod verify`; ensure no other x/crypto packages remain                                                      |
| `testing/synctest.Run`                                                                                                                                 | `testing/synctest.Test` / `Wait` / `Sleep`                                                                                                                                                                                                                           | `Run` is not in Go 1.27 synctest                                                                                                                              |
| `rsa.EncryptPKCS1v15` for new encryption                                                                                                               | `rsa.EncryptOAEP` / `crypto/hpke`                                                                                                                                                                                                                                    | Keep PKCS#1 v1.5 only for legacy interoperability                                                                                                             |
| `httputil.ReverseProxy.Director`                                                                                                                       | `ReverseProxy{Rewrite: ...}`                                                                                                                                                                                                                                         | `Director` deprecated in Go 1.26; see `../http-operations/http-operations.md`                                                                                 |
| `tls.Config.Rand`                                                                                                                                      | Leave nil in production; tests use `testing/cryptotest.SetGlobalRandom`                                                                                                                                                                                              | Deprecated in Go 1.27; see `../security/security.md`                                                                                                          |
| `github.com/google/uuid`, `gofrs/uuid`                                                                                                                 | Standard `uuid` (`New`, `NewV4`, `NewV7`, `Parse`, `MustParse`)                                                                                                                                                                                                      | Check v3/v5, SQL `Scanner`/`Valuer`, and other RFC features first; see `../data-json-io/data-json-io.md`                                                      |

## Migration order

1. Fix security-sensitive replacements first: cipher modes, ECDSA raw fields, legacy PEM encryption, ECDH, RSA
   encryption, TLS randomness, and UUID conflicts. Read `../security/security.md`.
2. Replace pure API spellings and helpers next (`PointerTo`, `AddCleanup`, `json`, stdlib crypto). Keep diffs small and
   mechanical.
3. Check behavior changes with tests, fuzzing where applicable, and real wire payloads. Do not run a broad automated
   rewrite during an unrelated task.
4. Use `go mod why -m <module>` before dropping a dependency; then run `go mod tidy`, `go vet ./...`, `go test ./...`,
   `go test -race ./...`, and `govulncheck ./...`.

`encoding/json` v1 remains supported under the Go compatibility promise and need not be migrated (implemented over v2);
it is not a deprecated-package removal. Keep the deliberate v1/v2 policy in `../data-json-io/data-json-io.md`.

## Verify

```bash
gofmt -l .
go vet ./...
go test ./...
go test -race ./...
go mod verify
govulncheck ./...
```

Add tests for ciphertext compatibility, TLS verification/PQC, UUID parsing, and error shapes before deleting old code or
dependencies.

## Related references

- Read `../security/security.md` for crypto, TLS, and vulnerability policy.
- Read `../safety/safety.md` for `unsafe`, reflection headers, and cleanup rules.

## Sources

- [`math/rand`](https://pkg.go.dev/math/rand), [`math/rand/v2`](https://pkg.go.dev/math/rand/v2)
- [`reflect`](https://pkg.go.dev/reflect), [`unsafe`](https://pkg.go.dev/unsafe)
- [`runtime`](https://pkg.go.dev/runtime), [`crypto/cipher`](https://pkg.go.dev/crypto/cipher)
- [`crypto/elliptic`](https://pkg.go.dev/crypto/elliptic), [`crypto/ecdh`](https://pkg.go.dev/crypto/ecdh)
- [`crypto/ecdsa`](https://pkg.go.dev/crypto/ecdsa), [`crypto/x509`](https://pkg.go.dev/crypto/x509)
- [`archive/zip`](https://pkg.go.dev/archive/zip), [`archive/tar`](https://pkg.go.dev/archive/tar),
  [`encoding/pem`](https://pkg.go.dev/encoding/pem)
- [`crypto/hpke`](https://pkg.go.dev/crypto/hpke), [`crypto/rsa`](https://pkg.go.dev/crypto/rsa)
- [`crypto/tls`](https://pkg.go.dev/crypto/tls), [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [`net/http/httputil`](https://pkg.go.dev/net/http/httputil), [`uuid`](https://pkg.go.dev/uuid)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
