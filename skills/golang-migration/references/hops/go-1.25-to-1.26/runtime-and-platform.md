# Runtime and platform: Go 1.25 to 1.26

## Read this when

Applying or reviewing runtime, garbage-collector, cgo, profiling, and platform-support changes for the Go 1.25 → 1.26
hop. Read with `coverage.md` and the shared workflow.

**Version:** Hop `go-1.25-to-1.26`; source Go 1.25.x → destination Go **1.26.12** (verified 2026-12-26). Standalone.

## Hard rules

- Inventory every `GOOS`/`GOARCH` pair used by CI, release engineering, containers, or supported clients before
  upgrading; verify supported targets with `GOTOOLCHAIN=go1.26.12`.
- Do not rely on removed or experimental switches in production: `GOEXPERIMENT=nogreenteagc` is expected to be removed
  in Go 1.27 but remains supported in Go 1.27.5, and the new `goroutineleakprofile` experiment is optional and
  non-blocking.
- Record benchmark or behaviour comparisons for GC/cgo changes; do not add hacks, runtime build tags, or version shims.

## GC, cgo, and profiling

- **Green Tea GC (recommended).** Go 1.26 enables Green Tea GC by default with 10–40% lower GC overhead. Run
  representative benchmarks/traces with `GOTOOLCHAIN=go1.26.12`; if a workload regresses, test
  `GOEXPERIMENT=nogreenteagc` temporarily and record the result; it remains supported in Go 1.27.5, so no removal is
  required yet.
- **cgo and heap randomization (no action).** cgo calls are ~30% faster and 64-bit heap base addresses are randomized
  (`GOEXPERIMENT=norandomizedheapbase64` exists as an experiment). These are runtime improvements; no migration edit is
  required. Do not rely on stable heap addresses in tests or tools.
- **Experimental goroutine-leak profile (optional).** A `goroutineleak` profile is available in `runtime/pprof` and at
  `/debug/pprof/goroutineleak` behind `GOEXPERIMENT=goroutineleakprofile`. Adopt only if the repository wants it; build
  and test with the experiment, then record the decision (it is not an exit blocker).

## Platform and port changes (required)

| Target / feature  | Go 1.26 change                                                      | Required action                                                                 |
| ----------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| macOS             | Go 1.26 is the last release supporting macOS 12                     | Upgrade CI/dev/release runners off macOS 12; verify supported macOS builds.     |
| `windows/arm`     | Removed                                                             | Remove from build matrices, release configs, and container images.              |
| `freebsd/riscv64` | Broken                                                              | Remove or replace the target; verify alternate BSD/RISC-V coverage if required. |
| `linux/ppc64`     | Last release using ELFv1                                            | Plan ELFv2 transition; verify binaries on current kernel/ABI expectations.      |
| `linux/riscv64`   | Race detector now available                                         | Add race coverage where supported; verify builds.                               |
| `s390x`           | Register arguments                                                  | Re-run tests/assembly-sensitive checks; verify profiles/debuggers if used.      |
| Wasm              | Sign-extension and non-trapping conversions unconditionally enabled | Rebuild Wasm targets; verify Wasm tests/host integration and tooling.           |
| `windows/arm64`   | cgo internal linking                                                | Verify cgo builds and release packaging on `windows/arm64` if cgo is enabled.   |

Use `GOOS`/`GOARCH` cross-builds and existing CI equivalents; record the supported matrix and every target removed or
newly exercised. Do not add build-tag shims to keep unsupported targets alive.

## Checklist

- [ ] `GOOS`/`GOARCH` inventory recorded; removed/broken targets removed from CI, releases, and images.
- [ ] GC benchmarks/traces reviewed; any Green Tea opt-out is temporary, recorded, and still supported in Go 1.27.5.
- [ ] cgo/heap-randomization assumptions checked; no code or test depends on stable heap addresses.
- [ ] Optional goroutine-leak profile decision recorded; no production dependency on experimental switches.
- [ ] Affected platform cross-builds/tests passed on `go1.26.12` and results recorded.

## Related references

- Read `language-and-compiler.md` for linker/executable layout changes that affect platform binaries and tools.
- Read `coverage.md` for the source ledger and verification rows for this dimension.

## Sources

- [Go 1.26 release notes](https://go.dev/doc/go1.26)
- [Go release history](https://go.dev/doc/devel/release)
- [Go source at go1.26.12](https://github.com/golang/go/tree/go1.26.12)
