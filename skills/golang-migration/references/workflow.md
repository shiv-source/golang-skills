# Shared migration workflow

## Read this when

Performing any hop in `golang-migration`; load it with exactly one hop `index.md`. It defines the version-independent
baseline, inventory, coverage, readiness, apply, verification, exit-gate, and checkpoint procedure. Never use it to
combine hops; for a direct jump, return to `SKILL.md` and refuse the combined plan.

**Version:** Shared Go migration procedure v1 (retrieved 2026-12-26); hop destinations are Go 1.26.12 and Go 1.27.5.
Re-verify the latest stable destination patch before executing each hop. The workflow is standalone.

## Hard rules

- Run one hop at a time; the source `go` line must match the active hop. Combine no hops and produce no direct
  cross-minor plan.
- Baseline, inventory, and the hop's `coverage.md` come before edits. Every source item is action-classified; `optional`
  never blocks, and `no-action` cites evidence.
- A dependency/framework requiring a later minor blocks the hop; it never authorizes skipping or combining hops.
- Apply required and recommended changes in dependency order; keep optional adoption separate; review automated fixes
  and update `go` line, toolchain, CI, containers, and docs as one coherent change set.
- Exit only when every coverage row is done or justified no-action with evidence, the hop checklist is complete, and a
  checkpoint is recorded.

## Step sequence

1. **Baseline (source patch).** Record the delivered Go toolchain (`go version`, `GOTOOLCHAIN`), source patch, module
   `go` line, and clean baseline for `gofmt`, `go vet`, build, tests, race/integration, golden/behaviour tests, and
   CI-equivalent commands. Note existing failures before changing anything.
2. **Inventory.** Map Go code, build tags, generated/vendored code, `go.mod`/`go.work`, toolchain pins, CI workflows,
   containers, lint config, dependency floors, and release/packaging inputs to the hop leaves. Record which platforms
   and tags are in scope.
3. **Coverage ledger.** Read the active hop's `coverage.md`. Classify every source item as
   `required|recommended|optional|no-action`, with an owning leaf and a verification method; confirm all six dimensions
   exist. Add missing evidence to the ledger rather than silently skipping an item; no-action rows must cite the
   authoritative source. Check dependency readiness for the destination here (step 4).
4. **Dependency and framework readiness.** Check direct and indirect dependencies, frameworks, code generators, and
   build tooling for destination support before editing. A dependency requiring a later minor blocks the hop; record the
   blocking item, do not skip the hop, and report it. Package-specific migration steps belong to the owning package
   skill; neither copy them nor claim readiness without evidence.
5. **Apply required and recommended changes.** Work in dependency order on a clean tree. Use the destination toolchain
   and the owning leaf; apply required changes first, then recommended changes. Preview automated fixes (`go fix -diff`
   or the repository's modernizer), review every diff, and keep only test-passing changes. Keep optional adoption
   separate and non-blocking. Update the `go` line, toolchain pins, CI, containers, and docs together; never downgrade
   the `go` line or add build-tag shims or dual implementations.
6. **Verify and sweep.** Run destination-toolchain formatting, `go vet`, build, unit tests, race/integration checks
   where applicable, golden/behaviour checks, and affected cross-builds. Sweep for stale toolchain pins, removed
   GODEBUGs in environment/`go.mod`/`//go:debug`, build-tag shims, and deprecated APIs outside explicit
   source/removal/do-not-write sections using destination tooling (`go doc`, `go fix`, `go vet`, `stdversion` where
   applicable). Validate destination `After` examples on the destination toolchain and record exact commands/results.
7. **Exit gate and checkpoint.** Verify every coverage row is done or justified no-action with evidence, every
   required/recommended item is verified, optional decisions are recorded, the hop checklist is complete, and a
   checkpoint records the destination toolchain, changed files, commands/results, remaining risks, and rollback
   boundary. Only then re-enter `SKILL.md` for the next version check; never start the next hop automatically.

## Coverage and checkpoint records

- Use the coverage action classes consistently: `required` (must land for the destination), `recommended` (expected
  migration work; record completion or justified deferral), `optional` (documented adoption; never an exit blocker), and
  `no-action` (no code change; cite source evidence and explain why).
- A checkpoint record names the hop, source and destination patches, baseline and final command outputs, completed
  coverage rows, optional/no-action decisions, dependency-readiness evidence, and the rollback point (last good source
  state). It is the handoff to the next hop, not a commit instruction.

## Checklist

- [ ] Source `go` line matches the active hop; no combined or cross-minor plan; latest stable destination patch
      verified.
- [ ] Baseline and inventory recorded; dependency/framework readiness completed; blocking dependency stops the hop.
- [ ] Every coverage row action-classified with owning leaf and verification; six dimensions present; no-action evidence
      cited; optional decisions recorded.
- [ ] Required/recommended changes applied in dependency order; automated fixes reviewed; `go` line, toolchains, CI,
      containers, and docs updated together; no shims/downgrades.
- [ ] Destination-toolchain verification and deprecation/GODEBUG sweep passed with recorded results; `After` examples
      compile and are gofmt-clean.
- [ ] Hop checklist complete and checkpoint recorded before re-entering `SKILL.md` for the next version check.

## Related references

- Read `../SKILL.md` to select the single next adjacent hop and re-enter version detection after a checkpoint.

## Sources

- [Go release history](https://go.dev/doc/devel/release)
- [GODEBUG history](https://go.dev/doc/godebug)
- [Go 1.26 release notes](https://go.dev/doc/go1.26)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Using go fix to modernize Go code](https://go.dev/blog/gofix)
