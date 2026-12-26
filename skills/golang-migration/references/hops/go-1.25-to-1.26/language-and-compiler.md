# Language and compiler: Go 1.25 to 1.26

## Read this when

Applying or reviewing language and compiler changes for the Go 1.25 → 1.26 hop: optional language features, stack
allocation changes, and linker/executable-layout changes. Read with `coverage.md` and the shared workflow.

**Version:** Hop `go-1.25-to-1.26`; source Go 1.25.x → destination Go **1.26.12** (verified 2026-12-26). Standalone.

## Hard rules

- Write the destination `go 1.26` line; a newer toolchain does not authorize a Go 1.27 feature or a lowered `go` line.
  Fix `stdversion` failures in code, not by downgrading.
- Optional language features (`new` expression, generic self-reference) are non-blocking adoptions; apply them only to
  new or changed code, never as a mass rewrite of untouched code, and record the decision.
- Linker/executable-layout changes are a recommended validation item for binary tools, symbolizers, debuggers, and
  profilers; verify with the destination toolchain and record results.

## Language changes (optional)

- **`new` expression operand.** Go 1.26 allows `new` to accept an expression operand for an initial value; use it only
  when it improves changed code and compiles under `go 1.26`. No migration is required for existing `new(T)` uses.
- **Generic self-reference.** Generic types may refer to themselves in their type-parameter list. Adopt only in new or
  changed APIs; run `go test ./...` with `GOTOOLCHAIN=go1.26.12` and record whether adoption was deferred.
- **Slice backing-store stack allocation.** The compiler allocates more slice backing stores on the stack. If a
  performance/allocation-sensitive package regresses, bisect with `-compile=variablemake` and test the documented
  disable flag `-gcflags=all=-d=variablemakehash=n` as a temporary diagnostic; record the comparison and do not ship a
  permanent workaround without review.

## Linker and executable layout (recommended)

Go 1.26 changes the linker output layout: `moduledata` moves to `.go.module`, `.gopclntab` changes, `.gosymtab` is
removed, ELF section headers are sorted, and Mach-O section names use `__` without dots. The Go code still builds on
`go1.26.12`, but external consumers of binaries may need updates.

- Inventory tooling that reads Go binaries or symbols: profilers, debuggers, symbolizers, crash reporters, ELF/Mach-O
  scanners, and release signing/attestation checks.
- Build/link representative targets with `GOTOOLCHAIN=go1.26.12` and run those consumers; compare expected section
  names, symbol visibility, and stack-trace/symbol output.
- Also build affected `GOOS`/`GOARCH` targets and record any tool that needs an update before release.

## Checklist

- [ ] `go.mod` uses `go 1.26`; no Go 1.27-only feature was introduced; `stdversion` failures fixed in code.
- [ ] Optional `new`-expression and generic-self-reference adoptions were applied only to changed code or explicitly
      deferred with a recorded decision.
- [ ] Allocation-sensitive packages were compared; any `-compile=variablemake`/`-d=variablemakehash=n` diagnostic was
      recorded and not left as an undocumented permanent flag.
- [ ] Representative binaries were linked on `go1.26.12` and checked with binary/symbol consumers; any required tool
      updates are tracked.

## Related references

- Read `toolchain-and-modules.md` for destination toolchain pins, build flags, and `go fix` review.
- Read `coverage.md` for the source ledger, classes, and verification rows for this dimension.

## Sources

- [Go 1.26 release notes](https://go.dev/doc/go1.26)
- [Go release history](https://go.dev/doc/devel/release)
- [Go source at go1.26.12](https://github.com/golang/go/tree/go1.26.12)
