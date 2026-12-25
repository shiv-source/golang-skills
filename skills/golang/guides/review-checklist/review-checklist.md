# Review Checklist

## Read this when

Before handing off code or a review.

**Version:** Go 1.27.x only.

## Hard rules

- Review hand-written first-party code; generated/vendored/module-cache scope is
  owned by `../style-and-design/style-and-design.md#scope`; report to the
  generator/upstream owner.
- Every finding names severity, `path:line`, problem, consequence, fix, and
  proof; no evidence means no claim.
- Ignore style preferences, missing abstraction as a defect, unmeasured
  micro-optimizations, and duplicate findings.

## Order

1. **Version gate.** `go` 1.27.x; older module is an upgrade prerequisite;
   current patch; review changed code against 1.27; run `go vet`/`go test` for
   `stdversion`. Ref: `../modern-go/modern-go.md`.
2. **Scope/layout.** Generated/vendor boundary; `cmd/`/`internal/`/`pkg/` by
   audience; existing layout wins. Ref:
   `../style-and-design/style-and-design.md#scope`,
   `../modules-and-tooling/modules-and-dependencies.md#versions-and-layout`.
3. **Naming/comments.** Follow `../naming-conventions/naming-conventions.md`;
   doc comments start with the name; package comment adjacent; document units
   and concurrency. Ref: `../naming-conventions/naming-conventions.md`,
   `../style-and-design/style-and-design.md`.
4. **Language/idioms.** 1.27 values, pointers, slices, maps, strings, generics,
   range; no pre-1.27 shims; flag nil map write, retained subslice, `x := x`.
   Ref: `../language-and-idioms/language-and-idioms.md`.
5. **Design/functions.** Named magic values; one job per function; validating
   constructors; useful zero values; no mode flags or long parameter lists. Ref:
   `../style-and-design/style-and-design.md`.
6. **Interfaces/patterns.** Consumer-side small interfaces; method sets,
   embedding, assertions; composition, options, middleware `next` once, strategy
   once, bounded/canceled/waited pool, panic policy. Ref:
   `../interfaces/interfaces.md`, `../design-patterns/design-patterns.md`.
7. **Architecture/API.** Dependencies inward and acyclic; domain free of
   transport/DB/framework; consumer ports; minimal public API; docs/error
   contracts; semver/deprecation. Ref: `../architecture/architecture.md`,
   `../api-design/api-design.md`.
8. **DI.** Constructor injection; one composition root; one resource owner;
   reverse-order close; no global/context lookup. Ref:
   `../dependency-injection/dependency-injection.md`.
9. **Errors.** `%w` + operation; no `%w` `*E` when value `E` implements error;
   `Is`/`AsType`; no panic for expected failures; boundary mapping. Ref:
   `../errors/errors.md`.
10. **Context.** `ctx` first; not stored (except interface compatibility); never
    nil; canceled derived paths; typed request-scoped values. Ref:
    `../context/context.md`.
11. **Concurrency.** Owner/cancel/wait per goroutine; sender closes channels
    once; no lock across I/O; `WaitGroup.Go` panic contract; bounded fan-out; no
    leak. Ref: `../concurrency/concurrency.md`.
12. **Testing.** Table/subtests; `t.Helper`/`t.Cleanup`/`t.TempDir`; no sleep
    sync; `synctest`; fuzz parsers; race/shuffle; `NewTestServer`. Ref:
    `../testing/testing.md`.
13. **Benchmarks/performance.** `B.Loop`, setup outside,
    `ReportAllocs`/`SetBytes`, `-count=10` + `benchstat`, profile matches
    question, environment recorded; optimization measured; PGO/GC re-measured.
    Ref: `../benchmarking/benchmarking.md`, `../performance/performance.md`.
14. **Troubleshooting.** Repro/metric first; profiles/traces match symptom;
    `goroutineleak` limits; FlightRecorder/GODEBUG/Delve evidence; no guessed
    fix. Ref: `../troubleshooting/troubleshooting.md`.
15. **Security.** Trust boundary; bounded input; parameterized SQL; `os.Root`;
    `rand`/`subtle`; TLS verification, PQC defaults, FIPS choice; redacted
    secrets; `govulncheck`; parser fuzzing. Ref: `../security/security.md`.
16. **Auth/sessions.** `argon2id`/`bcrypt`; JWT/OIDC validates
    alg/signature/iss/aud/exp; opaque rotated timed-out sessions; cookie flags;
    CSRF tokens; CORS allowlist; per-object authz; generic errors. Ref:
    `../auth-and-sessions/auth-and-sessions.md`.
17. **Safety.** Typed values over `any`; checked assertions/reflection;
    isolated/documented/tested `unsafe`; bounds/integer conversions; cgo
    pointers; no retention leak; input limits. Ref: `../safety/safety.md`.
18. **OS/files/processes.** Close FDs; bounded reads; atomic writes; explicit
    perms; `os.Root`; `exec.CommandContext` with arg slices/bounded output;
    graceful signals. Ref: `../os-and-files/os-and-files.md`.
19. **Data/JSON.** v1/v2 policy tested (UTF-8, duplicate names, nil slice/map,
    case, `omitzero`/`omitempty`, duration); bounded decode; standard `uuid` in
    new code. Ref: `../data-json-io/data-json-io.md`.
20. **Database.** Context queries; `rows.Close`/`Err`; `ErrNoRows`; sized/closed
    pool; tx rollback/commit; `sql.Conn` reset; locked migrations. Ref:
    `../database/database.md`.
21. **Configuration.** One typed struct; documented precedence; validate after
    decode; optional missing file; malformed error; secrets env/manager;
    redacted logs. Ref: `../configuration/configuration.md`.
22. **Networking.** Context/deadlines for dial/listen/I/O; close listener/conn;
    bounded connections/goroutines/buffers; partial I/O/`ErrClosed`;
    `netip`/`JoinHostPort`; dial-time DNS/SSRF; verified TLS. Ref:
    `../networking/networking.md`.
23. **HTTP server.** Explicit `ServeMux`; server timeouts; `MaxHeaderBytes`;
    `MaxHeaderValueCount`; body limits; graceful shutdown; stable errors;
    `CrossOriginProtection`; `ResponseController`; HTTP/2 priority; 499/504.
    Ref: `../http-services/http-services.md`.
24. **HTTP client.** Shared timeout client/transport; body close; no manual
    drain (1.27 auto); status before decode; bounded body; caller ctx;
    idempotent retry with jitter/deadline/`Retry-After`; SSRF; `Rewrite`; TLS
    preserved. Ref: `../http-operations/http-operations.md`.
25. **Streaming/realtime.** Bounds message/queue/connection/duration;
    `ResponseController` flush + write deadlines; auth/origin before stream;
    backpressure; heartbeats; cleanup/shutdown; proxy/compression buffering;
    bounded reconnect. Ref:
    `../streaming-and-realtime/streaming-and-realtime.md`.
26. **Observability.** Structured `slog` stable keys/levels; validated request
    ID; no secrets/PII; bounded metric labels; latency histograms; W3C trace
    context; separate liveness/readiness; internal pprof. Ref:
    `../observability/observability.md`.
27. **Dependencies/ecosystem.** Stdlib first;
    `../popular-libraries/popular-libraries.md` route; latest stable compatible
    release; maintenance/license/security; one framework per job. Ref:
    `../ecosystem-packages/ecosystem-packages.md`,
    `../popular-libraries/popular-libraries.md`.
28. **Lint and static analysis.** `.golangci.yml` has `version: "2"` and passes
    `config verify`; `default: standard` plus explicit high-signal linters (no
    `default: all` or global disable of errcheck/govet/staticcheck/gosec); v2
    binary pinned; truncation off; exclusions/`//nolint` specific with reasons;
    generated/vendor excluded, tests linted; formatter/fix diffs reviewed;
    legacy baselined. Ref: `../lint/lint.md`.
29. **Tooling/evidence.** `go`/`toolchain`; layout; `go fix` diff reviewed;
    `gofmt`/`go vet`/`go build`/`go test`/`go mod verify`/`govulncheck` output
    recorded; no output = no claim. Ref:
    `../modules-and-tooling/modules-and-tooling.md`, `../../SKILL.md#verify`.

## Checklist

- [ ] Version 1.27.x, current patch, and scope/layout verified.
- [ ] All owners reviewed; findings ordered by severity/file with `path:line`,
      fix, evidence, and commands/output recorded.

## Related references

- Read `../modern-go/modern-go.md` for the Go 1.27 version gate, modernization
  router, and 1.27 change list.
- Read `../naming-conventions/naming-conventions.md` for naming rules and
  call-site examples.

## Sources

- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [Google Go Style Decisions](https://google.github.io/styleguide/go/decisions)
- [Google Go Style Best Practices](https://google.github.io/styleguide/go/best-practices)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go security best practices](https://go.dev/doc/security/best-practices)
