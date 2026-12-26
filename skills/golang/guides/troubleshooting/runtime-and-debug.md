# Runtime Settings and Debugging

## Read this when

Setting `GODEBUG` for one diagnostic run, confirming the deployed binary/commit/build flags, or attaching Delve to
inspect a live process or core.

**Version:** Go 1.27.x. `GODEBUG` settings are read at startup (most); Delve v1.28.0 is the latest release (2026-12-17),
and `--check-go-version` rejects an incompatible Delve/Go pairing by default; `go version -m` prints module, dependency,
and build settings.

## Hard rules

- `GODEBUG` diagnostics are for one run; most settings are read at startup and many reduce performance. Record the exact
  value and revert after diagnosis.
- Verify the deployed binary first with `go version -m ./bin/service`; confirm Go version, module, dependencies,
  `GOOS`/`GOARCH`, `CGO_ENABLED`, `vcs.revision`, and `vcs.modified`. Never diagnose a different binary than production.
- Use a Delve release whose supported Go versions match the installed toolchain, only on a debug build or a binary that
  matches the running source; `--check-go-version` rejects mismatched Delve/Go combinations by default.
- For a hang, a goroutine dump is cheaper and does not pause the process; attaching pauses it and trips liveness probes.
  Prefer dumps unless you need live state.
- Keep diagnostic endpoints on internal listeners and behind access policy; do not expose Delve/pprof publicly.
- Do not tune runtime knobs (`GOGC`, `GOMEMLIMIT`, `GOMAXPROCS`) as a substitute for understanding the profile/leak
  evidence.

## GODEBUG settings

One run only; most are read at startup.

| Setting                 | Shows                                                           |
| ----------------------- | --------------------------------------------------------------- |
| `gctrace=1`             | One line per GC: heap before→after, goal, pause                 |
| `schedtrace=1000`       | Scheduler state once a second                                   |
| `scheddetail=1`         | Per-P/M/G detail; use with `schedtrace=X` (alone emits nothing) |
| `inittrace=1`           | Package init time and allocations                               |
| `tracebackancestors=10` | Goroutine creation ancestry in dumps                            |
| `tracebacklabels=0`     | Hide pprof labels in Go 1.27+ module tracebacks                 |

- Set via environment for a single run (for example `GODEBUG=gctrace=1 ./bin/service`); document the run and revert.
  Some settings default to the module's `go` line compatibility behavior; use the current documented names rather than
  old aliases.
- `tracebacklabels` (added in Go 1.26) defaults to showing labels for modules whose `go` directive is 1.27+; older `go`
  lines default off. Use `tracebacklabels=0` only to compare with older output or reduce noise.
- Check `go doc runtime`/GODEBUG history when a setting is unfamiliar; do not copy undocumented legacy settings into
  production.
- Pair each GODEBUG run with a profile or dump that answers the same question; GODEBUG output is a signal, not a
  complete diagnosis.

## Version, build, and Delve

```bash
go version -m ./bin/service
```

`-m` prints the module, dependencies, and settings (`GOOS`, `GOARCH`, `CGO_ENABLED`, `vcs.revision`, `vcs.modified`).
Confirm the deployed commit; `runtime/debug.ReadBuildInfo()` returns the same data in-process.

- `dlv debug ./cmd/app` builds with `-N -l`; `dlv test ./pkg` compiles a test binary; `dlv exec ./bin/app` and
  `dlv attach <pid>` reuse a binary. Build with `go build -gcflags=all="-N -l" ./cmd/app` to disable optimization and
  inlining so Delve can inspect source and local variables.
- Headless: `dlv debug --headless --listen=127.0.0.1:2345`, then `dlv connect 127.0.0.1:2345`.
- For a hang, `goroutines`, `goroutine <id>`, and `bt` show the wait state, but a dump is cheaper and does not pause the
  process; attaching trips liveness probes.
- Delve v1.28.0 is the latest release (2026-12-17); check its supported Go versions for your installed toolchain.
  `--check-go-version` (default true) rejects a mismatch.
- For core dumps (`GOTRACEBACK=crash`), use `dlv core ./bin/service core`; keep the exact binary for symbol resolution.
- Use `go version -m`/`debug.ReadBuildInfo` in bug reports and deploy checks; log the build revision at startup (not
  secrets) so runtime evidence maps to a commit.

## Checklist

- [ ] GODEBUG values are recorded, limited to one diagnostic run, and reverted; no undocumented settings are copied into
      production.
- [ ] `go version -m` confirms Go version, commit, `GOOS`/`GOARCH`, `CGO_ENABLED`, and `vcs.modified` state before
      diagnosis.
- [ ] Delve supports the installed Go 1.27 toolchain and matches the source/binary; debug builds use `-N -l`; core dumps
      use the exact binary.
- [ ] Dumps are preferred for hangs; attach/headless listeners are loopback and access-controlled and do not break
      liveness probes.
- [ ] Runtime tuning knobs are only changed with profile/leak evidence and a documented before/after measurement.

## Related references

- Read `../performance/benchmarking.md` for measurement discipline and performance evidence.
- Read `../modules-and-tooling/modules-and-tooling.md` for module/build settings, `go version -m` context, and CI
  reproducibility.

## Sources

- [GODEBUG history](https://go.dev/doc/godebug)
- [`runtime` environment variables](https://pkg.go.dev/runtime#hdr-Environment_Variables)
- [`go version`](https://pkg.go.dev/cmd/go#hdr-Print_Go_version)
- [`runtime/debug.ReadBuildInfo`](https://pkg.go.dev/runtime/debug#ReadBuildInfo)
- [Delve](https://github.com/go-delve/delve)
- [Diagnostics](https://go.dev/doc/diagnostics)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
