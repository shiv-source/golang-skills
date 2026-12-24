# Review Checklist

## Read this when

Before handing off code or a review.

**Version:** Go 1.27.x only.

## Scope

Review hand-written first-party code. The generated, vendored, and module-cache
boundary is owned by `style-and-design.md#scope`.

## Order

1. **Version gate.** The module's `go` line is 1.27.x. If it is older, stop and
   recommend an upgrade. Run `go vet`/`go test` so `stdversion` checks symbols.
2. **Scope.** Apply the boundary in `style-and-design.md#scope`.
3. **Language and idioms.** Values, pointers, zero values, slices, maps,
   strings, generics, embedding, range, and assertions use the 1.27 idiom. A
   nil map write, an unguarded assertion, or a retained slice of a large buffer
   is a finding.
4. **Design.** Magic values are named, functions do one thing, constructors
   validate, and dependencies point inward.
5. **Layout.** `cmd/`, `internal/`, and `pkg/` are used by audience, not by
   file type. No `pkg/util`.
6. **Interfaces.** Defined at the consumer, small, and justified by a real
   test seam or a second implementation.
7. **Patterns.** Composition over embedding for reuse; options only for optional
   settings; middleware calls the next layer once; the strategy is chosen once;
   the worker pool is bounded and canceled.
8. **Dependency injection.** Constructors take their dependencies, one
   composition root wires the graph, resources have one owner, and no DI
   framework is used without a large graph to justify it.
9. **Naming and comments.** MixedCaps, initialisms, no `Get` prefix, no
   stutter. Exported identifiers have behavior-focused doc comments.
10. **Errors.** Wrapped with `%w`, no `*E` operand where `E` implements
    `error`, inspected with `errors.Is`/`AsType`, and never panicked for
    expected failures.
11. **Context.** `ctx` is the first parameter and is not stored. Derived
    contexts are canceled, and cancellation and deadlines propagate to every
    call.
12. **Concurrency.** Every goroutine has a cancellation and wait path. Channels
    are closed by the sender. Locks are not held across I/O.
13. **Troubleshooting.** A hang, leak, or CPU or memory regression has runtime
    evidence: a goroutine dump, profile, or trace, taken from a reproduced case
    and named with its command.
14. **Observability.** Logs are structured with stable keys and levels, carry a
    request ID, and contain no secrets or personal data. Metric labels are
    bounded, latency is a histogram, spans take the request context, liveness is
    separate from readiness, alerts are symptom-based, and pprof is internal.
15. **Tests.** Table tests with named cases, `t.Parallel` where safe, no sleeps
    for synchronization, fuzz for parsers, race detector for concurrency.
16. **Benchmarks.** `B.Loop` with setup outside the loop, `b.ReportAllocs` and
    `b.SetBytes` where relevant, and a before/after `benchstat` comparison for
    any claim. Profiles match the question asked.
17. **HTTP server.** Read, write, and idle timeouts, body limits, graceful
    shutdown, `ServeMux`, `MaxBytesReader`, and `httptest` coverage.
18. **HTTP client.** A timeout, body close and drain, status checked before
    decoding, a bounded body, the caller's context, idempotent retries with a
    budget, and proxy safety.
19. **Echo.** One `HTTPErrorHandler`, handlers return errors, `StartConfig` sets
    timeouts and shutdown, binding and validation are typed, and handlers have
    `httptest` coverage. Middleware order puts `Recover` first and cheap rejects
    before auth; HEAD on a GET-only route is 405 unless `e.HEAD` or
    `AutoHandleHEAD` is explicit; HEAD/204/304 write no body; proxy IP and
    scheme trust only configured ranges; request IDs come from a trusted
    overwrite or UUIDv7, never `math/rand`.
20. **Database.** SQL uses context-aware calls, `rows.Close`/`rows.Err`, and
    parameters; `sql.ErrNoRows` maps to a domain error; the pool is sized; and
    migrations are immutable and locked.
21. **Data.** JSON decoding is bounded and deliberate, `os.Root` confines user
    paths.
22. **Safety.** Typed values over `any`, checked assertions, no `unsafe`
    without isolation, bounds and conversions checked, no slice/string
    retention leak.
23. **Dependencies.** Standard library first; if it does not fit, a
    well-reputed, maintained package rather than a hand-rolled solution. The
    package is the latest stable release compatible with Go 1.27.x. New
    packages are justified, maintenance and license are checked, and
    `govulncheck` is clean.
24. **Security.** TLS is not weakened, secrets are not logged, input is
    validated, and reachable vulnerabilities are fixed.
25. **CLI.** Commands use `RunE` with `ExecuteContext`, `SilenceUsage` and
    `SilenceErrors` are deliberate, flags are typed and correctly local or
    persistent, positional args are validated, output goes through injected
    writers, help/completion/version are generated, and `main` owns the exit
    code.
26. **Configuration.** One typed struct, documented precedence of flags over
    environment over file over defaults, validation after decoding, secrets
    outside the repository and redacted, and a missing optional file accepted.
27. **Evidence.** Every command and its output are recorded. A claim without
    output is not evidence.

## Deep dives

Load the checklist plus at most one deep dive from this table. Load a second
only when a finding requires it. Each check has exactly one owning reference;
the Echo tree map is navigation and adds one topic file, not a second deep dive.

| Check | Reference |
| --- | --- |
| 1 Version gate | `modern-go.md` |
| 2 Scope | `style-and-design.md#scope` |
| 3 Language and idioms | `language-and-idioms.md` |
| 4 Design | `style-and-design.md` |
| 5 Layout | `modules-and-tooling.md#layout` |
| 6 Interfaces | `design-patterns.md#interfaces` |
| 7 Patterns | `design-patterns.md` |
| 8 Dependency injection | `dependency-injection.md` |
| 9 Naming and comments | `style-and-design.md#naming` |
| 10 Errors | `errors.md` |
| 11 Context | `context.md` |
| 12 Concurrency | `concurrency.md` |
| 13 Troubleshooting | `troubleshooting.md` |
| 14 Observability | `observability.md` |
| 15 Tests | `testing.md` |
| 16 Benchmarks | `benchmarking.md` |
| 17 HTTP server | `http-services.md` |
| 18 HTTP client | `http-operations.md` |
| 19 Echo | `echo/index.md` + one topic (tree map) |
| 19a Echo middleware order (owner file) | `echo/middleware.md` |
| 19b Echo HEAD/204/304 (owner file) | `echo/responses-and-errors.md` |
| 19c Echo proxy trust (owner file) | `echo/operations.md` |
| 19d Echo request IDs (owner file) | `echo/middleware.md` |
| 20 Database | `database.md` |
| 21 Data | `data-json-io.md` |
| 22 Safety | `safety.md` |
| 23 Dependencies | `ecosystem-packages.md` |
| 24 Security | `security.md` |
| 25 CLI | `cobra/index.md` |
| 26 Configuration | `configuration.md` |
| 27 Evidence | `../SKILL.md#verify` |

## Output

For each finding:

```text
severity: critical | important | minor
location: path:line
what: the observed problem
why: the consequence
fix: the concrete change
evidence: the command, test, or check that proves it
```

Order by severity, then by file. Do not repeat the same finding for each call
site; name the call sites under one finding.

## False positives

- Do not report a style preference the repository does not follow.
- Do not report a generated file as hand-written code.
- Do not report a missing abstraction as a defect; abstraction is not a goal.
- Do not report a micro-optimization without a measurement.
- Do not report a finding twice.

## Sources

- [`modern-go.md`](modern-go.md)
- [`style-and-design.md`](style-and-design.md)
- [`language-and-idioms.md`](language-and-idioms.md)
- [`errors.md`](errors.md)
- [`context.md`](context.md)
- [`concurrency.md`](concurrency.md)
- [`testing.md`](testing.md)
- [`benchmarking.md`](benchmarking.md)
- [`security.md`](security.md)
- [`design-patterns.md`](design-patterns.md)
- [`dependency-injection.md`](dependency-injection.md)
- [`database.md`](database.md)
- [`data-json-io.md`](data-json-io.md)
- [`configuration.md`](configuration.md)
- [`http-services.md`](http-services.md)
- [`http-operations.md`](http-operations.md)
- [`troubleshooting.md`](troubleshooting.md)
- [`observability.md`](observability.md)
- [`safety.md`](safety.md)
- [`modules-and-tooling.md`](modules-and-tooling.md)
- [`ecosystem-packages.md`](ecosystem-packages.md)
- [`echo/index.md`](echo/index.md)
- [`cobra/index.md`](cobra/index.md)
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [Google Go Style](https://google.github.io/styleguide/go)
