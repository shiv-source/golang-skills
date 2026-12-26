# Deprecations and removals: Go 1.26 to 1.27

## Read this when

Removing or replacing APIs, tools, settings, and experiments deprecated or removed in Go 1.27. Read with `coverage.md`
and the shared workflow.

**Version:** Hop `go-1.26-to-1.27`; source Go 1.26.x → destination Go **1.27.5** (verified 2026-12-26). Standalone.

## Hard rules

- Deprecated/removed items are source-only history: replace them in code/config/scripts; never retain shims, dual
  implementations, or removed GODEBUGs.
- `crypto/tls.Config.Rand` should be left nil in production; tests use `testing/cryptotest.SetGlobalRandom`. The Before
  snippet is source-only and never recommended; the After snippet compiles on go1.27.5.
- Track overlap with `security-and-compatibility.md` (GODEBUG removal behavior) and `standard-library.md` (Config.Rand,
  v2 options, UnixConn, go/types) rather than duplicating their detailed rules.

## Removed and deprecated items

| Item (`Go 1.27 notes`)                                                                                                       | Action / replacement                                                                       | Verification                                     |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| `bzr` VCS support removed                                                                                                    | Remove Bazaar-based scripts, tooling, and dependency references.                           | Search configs/scripts; build/test.              |
| GODEBUGs removed: `asynctimerchan`, `gotypesalias`, `tlsunsafeekm`, `tlsrsakex`, `tls10server`, `tls3des`, `x509keypairleaf` | Remove from env/`go.mod`/`//go:debug`; see security leaf for old-value failures.           | Audit/grep; build/test on go1.27.5.              |
| `crypto/tls.Config.Rand` deprecated                                                                                          | Leave nil in production; tests use `testing/cryptotest.SetGlobalRandom`; see Before/After. | Replace field/test helper; run TLS tests.        |
| `go fix` analyzer `fmtappendf` removed; `waitgroup` → `waitgroupgo` renamed                                                  | Update scripts/docs and use the new analyzer name; review diffs.                           | `go tool fix help`; run `go fix -diff`; tests.   |
| `goroutineleakprofile` `GOEXPERIMENT` deleted                                                                                | Remove the experiment flag; use GA `goroutineleak` profile if needed.                      | Build/test without the experiment.               |
| v2 experiment option removals/renames (`format`, `unknown`, `DiscardUnknownMembers`, `SkipFunc`; `inline`→`embed`)           | Update only code that used v2 experiments; v1 remains supported; adopt v2 only with tests. | Compile/grep; JSON tests; record decision.       |
| `net.UnixConn` reads return `io.EOF` directly                                                                                | Remove/manual adaptation for old wrapped-error assumptions; test Unix socket readers.      | UnixConn tests; `errors.Is(err, io.EOF)` checks. |
| `go/types` alias behavior fixed                                                                                              | Re-run type-sensitive tools/tests; remove assumptions relying on old alias behavior.       | `go test` tooling; compare `go/types` outputs.   |

## Before and after

```go
// Partial: production Config should leave Rand nil.
// Before (source; Go 1.27 deprecates Config.Rand; never recommend custom Rand in production).
func newTLSConfig(r io.Reader) *tls.Config {
	return &tls.Config{MinVersion: tls.VersionTLS13, Rand: r}
}
```

```go
// Partial: production Config should leave Rand nil; tests can use testing/cryptotest.SetGlobalRandom.
// After (Go 1.27 destination).
func newTLSConfig(_ io.Reader) *tls.Config {
	return &tls.Config{MinVersion: tls.VersionTLS13}
}
```

## Checklist

- [ ] `bzr`, removed GODEBUGs, `fmtappendf`/`waitgroup` names, `goroutineleakprofile`, and v2 experiment options are
      removed/updated in code, scripts, CI, and docs (or decisions recorded).
- [ ] `Config.Rand` removed from production config; tests use `testing/cryptotest.SetGlobalRandom`; Before/After
      verified.
- [ ] `net.UnixConn` EOF and `go/types` alias behavior checked with destination tests; results recorded.
- [ ] No removed GODEBUG or deprecated API remains outside explicit source/removal tables; no shims or dual code paths.
- [ ] After example compiles on go1.27.5 and results are recorded in the checkpoint.

## Related references

- Read `standard-library.md` for TLS/x509, JSON v2, UnixConn, and go/types migration detail.
- Read `coverage.md` for the authoritative rows, action classes, and verification methods.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.27 release blog](https://go.dev/blog/go1.27)
- [GODEBUG history](https://go.dev/doc/godebug)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
- [Go source at go1.27.5](https://github.com/golang/go/tree/go1.27.5)
