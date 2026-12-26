# Shared Echo migration workflow

## Read this when

Performing any hop in `golang-echo-migration`; load with exactly one hop index. Defines the shared baseline, inventory,
coverage, readiness, apply, verification, exit-gate, and checkpoint procedure. Never combine hops; for a combined or
non-adjacent plan, return to the skill router and refuse it.

**Version:** Shared Echo migration procedure v1 (retrieved 2026-12-26); destination stack Go 1.27.x + Echo v5.5.0.
Re-verify the latest stable destination pins before executing each hop. Standalone; links depth only.

## Hard rules

- One adjacent Echo major hop at a time (Echo v4 → v5.5.0); no v4 → v6 or combined Echo hops.
- Go 1.27.x precondition; below Go 1.27 use `golang-migration` stepwise first; never combine Go/Echo migrations or add
  compatibility shims.
- Echo v4 is source/removal/paired source-only `Before` data only; never recommend v4 APIs or staying on v4.
- Baseline, inventory, and the hop's `coverage.md` precede edits; every row is action-classified, `optional` never
  blocks, and `no-action` cites evidence.
- A dependency/framework requiring a later Go or unsupported Echo blocks the hop; never skip/combine.
- Apply required and recommended changes in dependency order; keep optional adoption separate; review automated fixes;
  update module/imports, code, CI, containers, and docs as one coherent change set.
- Exit only when every coverage row is done or justified `no-action` with evidence, the hop checklist is complete, and a
  checkpoint is recorded.

## Step sequence

1. **Baseline (source).** Confirm Go 1.27.x and Echo `/v4` (below Go 1.27: stop; `golang-migration` stepwise first);
   record actual v4 version, module/replaces, clean baseline (`gofmt`/`vet`/build/tests/race/behaviour/templates/static)
   and existing failures before editing.
2. **Inventory.** Map module/imports, `Context`, `Router`, `Logger`, `Config`, binders/validators, renderers, errors,
   responses, middleware configs/order, static, startup/TLS/trust, tests, CI, containers, and docs to the hop leaves.
   Use the pinned v4.16.6 source inventory; record deltas for older v4 versions.
3. **Coverage ledger.** Read the hop's `coverage.md`; classify every row `required|recommended|optional|no-action` with
   owning leaf and verification. Confirm all six Echo dimensions exist. Add missing evidence rather than skipping; cite
   the authoritative source for every `no-action` row; keep `optional` documented but non-blocking.
4. **Dependency and framework readiness.** Check Echo v5.5.0, `echo-jwt/v5` v5.0.2 (if used), autocert
   `golang.org/x/crypto` v0.62.0 (if used), direct/indirect modules, generators, and tooling. A dependency requiring a
   later Go or unsupported Echo blocks the hop; record and report it; never skip or combine hops.
5. **Apply required and recommended changes.** Work in dependency order on a clean tree: update module/import `/v4` →
   `/v5`, then migrate Context/Router/logging/errors/binding/renderers/middleware/startup/TLS/trust/static/tests per the
   owning leaves. Preview automated fixes, review every diff, keep only test-passing changes, and keep optional adoption
   separate. Update CI, containers, pins, and docs together; never downgrade the Go line, keep v4 APIs, or add dual
   implementations.
6. **Verify and sweep.** Run destination verification on Go 1.27.5 + Echo v5.5.0: `gofmt -l .`, `go vet ./...`,
   `go build ./...`, `go test ./...`, race/integration where applicable, template/static/proxy/TLS/shutdown behaviour,
   affected cross-builds, and `go mod tidy -diff`. Sweep removed v4 APIs, deprecated middleware/config names, legacy
   extractors, and core `middleware.JWT` outside explicit `Before`/removal data. Confirm custom binders/renderers/
   validators/extractors compile and every `After` example validates on Go 1.27.5 + Echo v5.5.0. Report exact
   commands/results; missing fixtures/toolchains are not run, not passed.
7. **Exit gate and checkpoint.** Verify every coverage row is done or justified `no-action` with evidence, every
   required/recommended item is verified, optional decisions are recorded, and the hop checklist is complete. Record a
   checkpoint with destination pins, changed files, commands/results, risks, and rollback boundary. Only then re-enter
   the skill router for the next version check; never start another hop automatically.

## Coverage and checkpoint records

- Classes: `required` must land; `recommended` is expected migration work (record completion or justified deferral);
  `optional` is documented adoption and never an exit blocker; `no-action` means no code change and must cite source
  evidence explaining why.
- A checkpoint names the hop, source/destination Echo and Go pins, baseline and final command outputs, completed
  coverage rows, optional/no-action decisions, dependency-readiness evidence, and the rollback point (last good source
  state). It is the handoff to the next version check, not a commit instruction.
- Source-only v4 code is evidence only; destination examples and new code target Go 1.27.x + Echo v5.5.0. Current v5.5.0
  API depth is in `golang-echo`; Go-level rules are in `golang`; do not copy either baseline here.

## Checklist

- [ ] Go 1.27.x precondition and Echo v4/v5.5.0 pins verified; no combined/non-adjacent plan; no pre-releases.
- [ ] Baseline/inventory recorded (actual v4 version and v4.16.x deltas); dependency/framework readiness complete; any
      blocker stops the hop.
- [ ] Every coverage row classified with leaf/verification; six dimensions present; no-action evidence cited; optional
      decisions recorded.
- [ ] Required/recommended changes applied in dependency order; automated fixes reviewed; optional separate; module/CI/
      containers/docs updated together; no Go downgrade, v4 shim, or dual implementation.
- [ ] Go 1.27.5 + Echo v5.5.0 verification and v4/deprecation sweep passed with recorded output; After examples compile
      and are gofmt-clean.
- [ ] Hop checklist complete and checkpoint recorded before re-entering the skill router.

## Related references

- Read `../SKILL.md` to select the single next adjacent hop and re-enter version detection after a checkpoint.
- Read `hops/echo-v4-to-v5/index.md` for the active Echo v4 to v5.5 hop boundary and leaf routing.

## Sources

- [Echo v4.16.6 release](https://github.com/labstack/echo/releases/tag/v4.16.6),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v4.16.6/CHANGELOG.md)
- [Echo v5.5.0 release](https://github.com/labstack/echo/releases/tag/v5.5.0),
  [CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md),
  [API changes](https://raw.githubusercontent.com/labstack/echo/v5.5.0/API_CHANGES_V5.md),
  [SECURITY.md](https://raw.githubusercontent.com/labstack/echo/v5.5.0/SECURITY.md)
- [`echo-jwt/v5`](https://pkg.go.dev/github.com/labstack/echo-jwt/v5@v5.0.2),
  [autocert](https://pkg.go.dev/golang.org/x/crypto/acme/autocert),
  [security advisories](https://api.github.com/repos/labstack/echo/security-advisories)
- Pins retrieved 2026-12-26.
