# Runtime and platform: Go 1.26 to 1.27

## Read this when

Applying or reviewing runtime, profile, timer, and platform-support changes for the Go 1.26 → 1.27 hop. Read with
`coverage.md` and the shared workflow.

**Version:** Hop `go-1.26-to-1.27`; source Go 1.26.x → destination Go **1.27.5** (verified 2026-12-26). Standalone.

## Hard rules

- Inventory every `GOOS`/`GOARCH` target in CI, releases, containers, and supported clients; Darwin now requires macOS
  13+ and `linux/ppc64` uses ELFv2; verify with `GOTOOLCHAIN=go1.27.5`.
- Removed settings (`asynctimerchan`) and deleted experiments (`goroutineleakprofile`) are never compatibility layers;
  remove them and test timer/runtime behavior under the destination toolchain.
- Runtime optimizations are no-action unless a workload regresses; do not rely on diagnostic experiments as production
  configuration.

## Runtime and profiling

- **Size-specialized allocation (no action).** Go 1.27 adds size-specialized allocation for small objects (<80 B, up to
  30% cost cut, ~1% overall, ~60 KB binary growth). `GOEXPERIMENT=nosizespecializedmalloc` is diagnostic only and
  expected to be removed in Go 1.28. No migration edit is required; compare benchmarks/binary size only if relevant and
  never ship the experiment as configuration.
- **Profiling and tracebacks (recommended).** The `goroutineleak` pprof profile is GA and the `goroutineleakprofile`
  `GOEXPERIMENT` is deleted. Tracebacks for `go 1.27+` modules include pprof labels (`GODEBUG=tracebacklabels=0` opts
  out); review whether labels can expose sensitive values in traces/logs, decide on the opt-out, and test crash/trace
  output. `runtime/secret` goroutines now inherit secret mode; test secret-handling paths if used.
- **Timer and platform removals (required).** `asynctimerchan` is removed permanently (timer channels are always
  synchronous); remove the setting from environment/`go.mod`/`//go:debug` and audit timer/channel tests for old
  asynchronous assumptions. Darwin requires macOS 13+; `linux/ppc64` uses ELFv2 (kernel 3.13+). Update CI runners,
  release notes, supported-platform docs, containers, and cross-build matrices accordingly.

## Checklist

- [ ] Platform inventory updated: macOS 13+ and `linux/ppc64` ELFv2 requirements reflected in CI, releases, and docs.
- [ ] `asynctimerchan` removed everywhere and timer/channel tests verified on `go1.27.5`; no compatibility shim added.
- [ ] `goroutineleakprofile` experiment removed; GA `goroutineleak` profile documented if used.
- [ ] Traceback pprof-label behavior and `tracebacklabels=0` opt-out reviewed/tested; `runtime/secret` inheritance
      tested if used; results recorded.
- [ ] Size-specialized allocation assessed for benchmarks/binary size where relevant; no diagnostic experiment left in
      production config.

## Related references

- Read `security-and-compatibility.md` for GODEBUG removals/defaults and patch-level PQC/FIPS changes.
- Read `coverage.md` for the source ledger, action classes, and verification rows for this dimension.

## Sources

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.27 release blog](https://go.dev/blog/go1.27)
- [GODEBUG history](https://go.dev/doc/godebug)
- [Go source at go1.27.5](https://github.com/golang/go/tree/go1.27.5)
