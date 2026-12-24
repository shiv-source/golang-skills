# Review Checklist

## Read this when

Before handing off code or a review.

**Version:** Go 1.27.x only.

## Hard rules

- Review hand-written first-party code. Generated/vendored/module-cache scope is
  owned by `style-and-design.md#scope`; report to the generator/upstream owner,
  do not edit it.
- Every finding names severity, `path:line`, observed problem, consequence,
  fix, and proof; a claim without evidence is a draft.
- Ignore style preferences, missing abstraction as a defect, unmeasured
  micro-optimizations, and duplicate findings. Load one deep dive unless a
  finding demands another.

## Order

1. **Version gate.** The module's `go` line is 1.27.x. If older, recommend an
   upgrade; in review-only mode label it an upgrade prerequisite and review
   changed code against 1.27 without mass-rewriting untouched code. Run
   `go vet`/`go test` so `stdversion` checks symbols; use a current 1.27.x patch.
2. **Scope and layout.** Apply generated/vendor boundaries; `cmd/`, `internal/`,
   and `pkg/` are used by audience; no `pkg/util` or `internal/common`; existing
   deliberate layout wins.
3. **Naming and comments.** MixedCaps, consistent initialisms (`URL`, `ID`,
   `HTTP`), short consistent receivers, no `Get` prefix, no package stutter,
   lowercase unpunctuated error strings. Exported identifiers have
   behavior-focused doc comments starting with the name; package comment is
   adjacent to `package`; concurrency safety and units are documented.
4. **Language and idioms.** Values, pointers, zero values, slices, maps,
   strings, generics, embedding, range, assertions use 1.27 idiom (generic
   methods, promoted literal fields, generalized inference); no pre-1.27
   workaround. Nil map write, unchecked assertion, retained subslice, or
   `x := x` loop copy is a finding.
5. **Design and functions.** Magic values named, functions do one thing,
   constructors validate, zero values useful, dependencies point inward.
   Boolean mode flags and long parameter lists are findings.
6. **Interfaces and patterns.** Consumer-side small interfaces; composition
   over inheritance; optional options; middleware calls `next` once; strategy
   chosen once; bounded, canceled, waited worker pool; panic and interface method
   sets checked.
7. **Dependency injection.** Constructors take dependencies, one composition
   root wires the graph, resources have one owner and close in reverse order,
   no context dependency lookup or package global.
8. **Errors.** Wrapped with `%w`, operation context, no `%w` operand `*E` when
   value `E` implements `error`, inspected with `errors.Is`/`AsType`; no panic
   for expected failures; boundary maps sentinels without leaking details.
9. **Context.** First parameter `ctx`, not stored in a struct (except interface
   compatibility), never nil, canceled on every derived path, values only for
   request-scoped cross-API data with typed keys.
10. **Concurrency.** Every goroutine has owner, cancellation, and wait;
    channels closed by sender once; locks not held across I/O; `WaitGroup.Go`
    panic contract respected; bounded fan-out; no goroutine leak.
11. **Testing.** Named table tests/subtests, `t.Helper`, `t.Cleanup`,
    `t.TempDir`, no sleep synchronization, `synctest` rules, parser fuzzing,
    race/shuffle runs, clean output, no leaked goroutine, `NewTestServer` where
    appropriate.
12. **Benchmarks.** `B.Loop` with setup outside, `b.ReportAllocs`/`b.SetBytes`
    when relevant, `-count=10` plus `benchstat` before/after, profile matches
    question, PGO/GOGC/GOMEMLIMIT re-measured, environment recorded; no claim
    without evidence.
13. **Troubleshooting.** Reproduction and metric first; profiles/traces match
    symptom; `goroutineleak` limits respected; FlightRecorder/GODEBUG/Delve
    evidence recorded; no guessed fixes.
14. **Observability.** Structured `slog` with stable keys/levels, validated
    request ID, no secrets/PII, bounded metric labels, latency histograms, W3C
    trace context, separate liveness/readiness, pprof internal only.
15. **HTTP server.** Explicit `ServeMux`, `http.Server` timeouts, `MaxHeaderBytes`,
    `MaxHeaderValueCount` (1.27 default 500), body limits, graceful shutdown,
    stable error shape, `CrossOriginProtection`, `ResponseController`, HTTP/2
    priority default; 499/504 mapping for cancellation/timeout.
16. **HTTP client.** Shared timeout client/transport, response body closed,
    Go 1.27 automatic HTTP/1 drain (no manual drain loop), status checked before
    decode, bounded body, caller context, idempotent retries with jitter/deadline/
    `Retry-After`, SSRF validation at dial time and redirects, `ReverseProxy.
    Rewrite`, TLS PQC/verification preserved.
17. **Database.** Context-aware queries, `rows.Close`/`rows.Err`, `sql.ErrNoRows`
    mapped, pool sized/closed, transactions with deferred rollback and checked
    commit, `sql.Conn` session state reset, immutable locked migrations.
18. **Data, JSON, and paths.** Bounded I/O; v1/v2 JSON policy deliberate and
    tested (invalid UTF-8, duplicate names, nil slice/map, case sensitivity,
    `omitzero`/`omitempty`, duration); `os.Root`/`OpenInRoot` paths;
    `filepath.IsLocal` lexical-only distinction; atomic writes; `uuid` standard.
19. **Safety.** Typed values over `any`, checked assertions/reflection, no
    `unsafe` without isolation/documentation/tests, bounds and integer
    conversions checked, no cgo pointer violations, no slice/string retention
    leak, input limits on every boundary.
20. **Dependencies and security.** Standard library first; latest stable
    compatible release; maintenance/license/security checked; one framework per
    job; PQC 1.27.x TLS defaults not disabled, FIPS choice recorded, secrets
    redacted, `govulncheck` clean, parsers fuzzed.
21. **Configuration.** One typed config struct, fixed documented precedence,
    validation after decode, optional missing file allowed, malformed file
    error, secrets from env/secret manager, redacted errors/logs.
22. **Tooling and evidence.** `go`/`toolchain` correct, layout follows
    convention, `go fix` diff reviewed, `gofmt`/`go vet`/`go build`/`go test`/
    `go mod verify`/`govulncheck` outputs recorded; a claim without output is not
    evidence.

## Deep dives

Load the checklist plus at most one deep dive; a second only when needed. Two
links mark boundary checks.

| Check | Reference |
| --- | --- |
| 1 Version gate | `modern-go.md` |
| 2 Scope and layout | `style-and-design.md#scope`, `modules-and-tooling.md#layout` |
| 3 Naming and comments | `style-and-design.md#naming` |
| 4 Language and idioms | `language-and-idioms.md` |
| 5 Design and functions | `style-and-design.md` |
| 6 Interfaces and patterns | `interfaces.md`, `design-patterns.md` |
| 7 Dependency injection | `dependency-injection.md` |
| 8 Errors | `errors.md` |
| 9 Context | `context.md` |
| 10 Concurrency | `concurrency.md` |
| 11 Testing | `testing.md` |
| 12 Benchmarks | `benchmarking.md` |
| 13 Troubleshooting | `troubleshooting.md` |
| 14 Observability | `observability.md` |
| 15 HTTP server | `http-services.md` |
| 16 HTTP client | `http-operations.md` |
| 17 Database | `database.md` |
| 18 Data/JSON/paths | `data-json-io.md` |
| 19 Safety | `safety.md` |
| 20 Dependencies/security | `ecosystem-packages.md`, `security.md` |
| 21 Configuration | `configuration.md` |
| 22 Tooling/evidence | `modules-and-tooling.md`, `../SKILL.md#verify` |

## Bad to good

```go
// Bad: Get prefix, no context, ignored wrapping, and non-idiomatic name.
func (service *Service) GetUser(id string) (*User, error) {
	var u User
	err := service.db.QueryRow("SELECT id, name FROM users WHERE id = $1", id).Scan(&u.ID, &u.Name)
	return &u, err
}
```

```go
// Good: idiomatic name, first context parameter, checked query, wrapped error.
func (s *Service) User(ctx context.Context, id string) (*User, error) {
	var u User
	err := s.db.QueryRowContext(ctx,
		"SELECT id, name FROM users WHERE id = $1", id).Scan(&u.ID, &u.Name)
	if err != nil {
		return nil, fmt.Errorf("get user %q: %w", id, err)
	}
	return &u, nil
}
```

## Checklist

- [ ] Version 1.27.x, current patch, and scope/layout verified.
- [ ] Naming, language, design, errors, context, concurrency, tests, HTTP,
      database, data/safety, security, config, and tooling reviewed.
- [ ] Findings ordered by severity/file with `path:line`, fix, evidence, and
      commands/output recorded.

## Related references

- Read `modern-go.md` for the Go 1.27 version gate and change table.
- Read `style-and-design.md` for scope, naming, comments, and design rules.

## Sources

- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [Google Go Style Decisions](https://google.github.io/styleguide/go/decisions)
- [Google Go Style Best Practices](https://google.github.io/styleguide/go/best-practices)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go security best practices](https://go.dev/doc/security/best-practices)
