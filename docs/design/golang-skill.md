---
title: "golang skill design"
kind: design
status: superseded
createdAt: 2026-11-24
updatedAt: 2026-11-25
tags:
  - design
  - golang
  - skills
description: "Version-aware Go 1.27 skill for agents covering language, style, layout, concurrency, testing, services, tooling, packages, and safety."
depends_on: []
---

# golang skill design

- **Owner:** repo maintainer
- **Reviewers:** fresh builder-check agent plus black-box test agents
- **Approved:** 2026-11-24
- **Last verified:** 0751a3c

> Superseded by [golang skill v2](golang-skill-v2.md). The file list and counts
> below describe the v1 skill and are retained as history.

## Summary

- Build one reusable `golang` skill that makes agents write current Go 1.27.x
  code instead of pre-1.18, pre-1.22, or pre-1.27 idioms.
- Keep `SKILL.md` as a thin routing and judgment layer; put the depth in
  focused reference files that an agent loads only for the task at hand.
- Make version awareness the core rule: the module's `go` line decides which
  language and standard-library features are legal.
- Enforce modular code and focused functions: one responsibility per function
  and per package, with clear Go naming.
- Place commands in `cmd/`, private code in `internal/`, and genuinely reusable
  packages in `pkg/`, without turning `pkg/` into a dumping ground.
- Provide a dated, curated catalog of popular packages so an agent can choose a
  dependency without inventing an import path or reaching for an abandoned
  package.
- Require type-safe and memory-safe code: typed domain values, checked
  assertions, bounded input, no data races, and no `unsafe` or cgo without a
  measured need, isolation, and tests.

## Context and problem

Agents trained on older Go reliably produce code that compiles but is stale:

- `interface{}` instead of `any`, `ioutil` instead of `os` and `io`, manual
  loop-variable copies that Go 1.22 made unnecessary.
- `sort.Slice` instead of `slices.SortFunc`, `errors.As` instead of
  `errors.AsType`, `for i := 0; i < b.N; i++` instead of `b.Loop()`.
- `github.com/google/uuid` when Go 1.27 has `uuid`, pointer helper functions
  where Go 1.26 `new(expr)` works, `WaitGroup.Add` plus `go` where
  `WaitGroup.Go` exists.
- `runtime.SetFinalizer` instead of `runtime.AddCleanup`, `ReverseProxy.Director`
  instead of `Rewrite`, `math/rand.Seed` instead of `math/rand/v2`.
- Large functions that parse, validate, persist, and format in one body;
  boolean flag parameters that switch behavior; packages named `util` or
  `common`; and names such as `GetUser` that hide intent.
- Service code without server timeouts, request-body limits, client timeouts,
  or a goroutine lifetime, and tests that use `time.Sleep` instead of
  `testing/synctest`.
- Dependency choices that are stale or arbitrary: `github.com/pkg/errors`,
  `github.com/dgrijalva/jwt-go`, `github.com/satori/go.uuid`,
  `github.com/golang/mock`, `github.com/lib/pq` for new Postgres work, or a
  framework added when the standard library already covers the task.
- Type and memory safety eroded for convenience: `map[string]any` as an
  internal model, unchecked type assertions, reflection where a typed struct
  would do, `unsafe` pointer tricks, unbounded reads, and data races.
- Packages in the wrong place: reusable code buried under `internal/`, private
  application code exposed under `pkg/`, and a single `pkg/util` that everything
  imports.

The official material that answers these questions is spread across the release
notes for Go 1.27, Effective Go, Go Code Review Comments, Go Doc
Comments, Organizing a Go Module, the GC Guide, the security guide, and
Google's Go Style Decisions and Best Practices. No single page is current, and
some community-maintained pages still teach pre-1.22 loop semantics.

Go 1.27 also adds a trap that a naive skill would miss: `go mod init` writes the
running toolchain's version into the `go` line, and that value can be newer than
the compatibility target the repository actually supports. The toolchain
version is not the language version, so the skill must read the module, not the
binary on `PATH`.

This repository already uses the core-plus-references pattern for
`writing-docs-and-plans`, so the structure is proven here.

## Goals

- One skill, `golang`, usable in any Go repository, with a default target of Go
  1.27.x.
- Support Go 1.27.x only. If the module's `go` line is below 1.27, stop and
  recommend an upgrade; do not write compatibility code or older-version
  fallbacks.
- Detect the containing module's language version from its `go.mod`; never emit
  a language feature or standard-library symbol newer than that version.
- Route a task to the smallest useful reference set instead of loading
  everything.
- Cover language and design quality: no magic values, named constants and typed
  configuration structs, small consumer-side interfaces, clear naming, useful
  zero values, explicit dependencies.
- Cover the production surface agents actually touch: errors and context,
  concurrency, testing and benchmarks, `net/http` services, JSON and
  `database/sql`, modules and tooling, performance, and security.
- Provide a dated package catalog with standard-library alternatives, popular
  third-party choices by task, maintenance caveats, and known replacements.
- Prefer the standard library when it fits; otherwise use a well-reputed,
  maintained package rather than reinventing a solved problem.
- Default package choices for a new project with no existing convention:
  Echo v5 for web, Cobra for CLI, Viper for configuration. An existing repository
  choice wins, and a second framework for the same job is not added.
- Use the latest stable third-party release that supports Go 1.27.x; do not pin
  an older familiar version or adopt a pre-release by default.
- Require type-safe and memory-safe code: typed domain values, checked
  assertions, bounded input, no data races, and no `unsafe` or cgo without a
  measured need, isolation, and tests.
- Place commands in `cmd/`, private code in `internal/`, and reusable packages
  in `pkg/`, with one responsibility per package.
- Provide one outdated-to-current table with the Go 1.27 replacement for each
  old pattern.
- Require verification with real commands and a final self-review.

## Non-goals

- Teaching Go from zero; the skill assumes an agent that can already write Go.
- Full framework tutorials for Echo, Gin, Fiber, gRPC, sqlc, GORM, or similar.
  The skill states the default choice and the minimum production setup; the
  framework's own documentation remains the reference.
- An exhaustive package directory, a popularity ranking, or an endorsement.
  The catalog is a dated starting point that must be verified before use.
- A memory-model or cgo tutorial. The safety reference states the rules and
  boundaries; it does not teach C interop from scratch.
- A universal layout dogma. `cmd/`, `internal/`, and `pkg/` are the defaults;
  an existing repository layout wins when it is deliberate and documented.
- Replacing the language spec, `go doc`, or pkg.go.dev as reference material.
- Enforcing repository-specific conventions; those belong in `AGENTS.md`.
- Upgrading a module's `go` directive automatically.
- Exhaustive coverage of every standard-library package.

## Requirements

- `SKILL.md` must route by task and stay small enough to read on every use.
- A dedicated style-and-design reference must state, with examples:
  - no magic numbers or strings inside functions; use named constants, typed
    constants, or a configuration struct;
  - define interfaces at the consumer, keep them small, accept interfaces and
    return concrete types, and do not abstract before a second implementation
    exists;
  - keep functions focused and small: one responsibility per function, split
    parsing, validation, persistence, and formatting into separate functions,
    target roughly one screen, avoid boolean flag parameters, and group related
    parameters into an input struct;
  - keep packages modular and cohesive: one responsibility per package, no
    `util` or `common` dumping grounds, and split a growing file by
    responsibility;
  - use Go naming rules: MixedCaps, initialisms, short receivers, no `Get`
    prefix, no `util` or `common` package names, lowercase error strings;
  - make the zero value useful, validate in constructors, and pass dependencies
    explicitly instead of using package globals or `init`.
- Every coding reference targets Go 1.27.x. Do not include compatibility
  fallbacks, older-version branches, or minimum-version tables for a module
  below 1.27; the correct response there is an upgrade recommendation.
- The rules apply to hand-written first-party code. Skip files marked
  `// Code generated ... DO NOT EDIT.`, `vendor/`, and the module cache; report
  issues there without editing them.
- State the JSON default: `encoding/json` remains the default in Go 1.27;
  `encoding/json/v2` is chosen for stricter semantics, options, or `jsontext`
  streaming, not merely because it exists.
- The package catalog must be dated, state its selection criteria, start with a
  standard-library-first table, and mark maintenance risk or a known
  replacement for every package that has one.
- The dependency rule must state: standard library first when it fits; if it
  does not, a well-reputed, maintained package instead of a hand-rolled
  solution; no dependency for a trivial helper; reputation is maintenance,
  releases, security policy, license, adoption, API stability, and a small
  dependency tree, not stars.
- The default-choices rule must state: Echo v5 for a new web service, Cobra for a
  new CLI, Viper for new configuration; an existing repository choice wins and
  a second framework for the same job is not added.
- The dependency-version rule must state: use the latest stable release that
  supports Go 1.27.x; check `go list -m -u all` and the module's `go.mod`; do
  not pin an older familiar version or adopt a pre-release by default.
- A dedicated safety reference must state: typed APIs over `any`; comma-ok
  assertions and type switches; generics over reflection; `unsafe` only with a
  measured need, isolation, documentation, and `-race`/checkptr tests; cgo
  pointer rules and `runtime.Pinner`; bounds and integer-conversion checks;
  slice and string retention; race and leak prevention; input limits.
- The layout rule must state: `cmd/` for binaries, `internal/` for private
  code, `pkg/` for reusable packages, root packages only for a single-package
  module, no `pkg/util` dumping ground, and the existing repository convention
  wins when it is deliberate.
- The skill must work offline once installed; source links are attribution, not
  runtime dependencies.
- The skill must be usable from `skills/golang`; this repository does not symlink it under `.agents/skills`.

## Decision

Use a thin routing skill plus fourteen focused references and a six-file
catalog:

```text
skills/golang/
  SKILL.md
  references/
    modern-go.md
    style-and-design.md
    language-and-idioms.md
    errors-and-context.md
    concurrency.md
    testing-and-benchmarks.md
    http-services.md
    data-json-io.md
    safety.md
    modules-and-tooling.md
    performance-and-security.md
    cli-and-config.md
    ecosystem-packages.md
    catalog/
      cli-and-config.md
      http-and-auth.md
      data-and-messaging.md
      observability-and-testing.md
      language-and-runtime.md
      files-and-cloud.md
    review-checklist.md
```

### File responsibilities

| File | Contents | Load when |
| --- | --- | --- |
| `SKILL.md` | Version policy, task routing, hard rules, top outdated patterns, verification, self-review loop | Always |
| `modern-go.md` | Go 1.27 feature set, outdated-to-1.27 replacements, deprecations, `go fix` modernizers | The code may be old, or the 1.27 idiom is unclear |
| `style-and-design.md` | Magic values, constants and config structs, function size and modularity, interfaces, naming, doc comments, constructors and options, zero values, package boundaries, dependency injection | Writing or reviewing any package |
| `language-and-idioms.md` | Types, value versus pointer receivers, slices, maps, strings, generics including 1.27 generic methods, type assertions, embedding, range forms | Writing ordinary Go code |
| `errors-and-context.md` | Error creation and wrapping, `Is`/`As`/`AsType`/`Join`, custom errors, panic and recover, context propagation, cancellation, deadlines, request-scoped values | Any function that returns an error or takes a context |
| `concurrency.md` | Goroutine lifetimes, channels, `select`, mutexes, atomics, `WaitGroup.Go`, `errgroup`, worker pools, leak prevention, race detector, `synctest`, goroutine-leak profile | Any goroutine, channel, lock, or background job |
| `testing-and-benchmarks.md` | Table tests, subtests, helpers, `t.Context`, `t.Chdir`, `t.Setenv`, `t.TempDir`, fuzzing, `B.Loop`, examples, `synctest`, `httptest`, golden files, race and shuffle runs | Writing or fixing tests and benchmarks |
| `http-services.md` | Echo v5 default, `ServeMux` method and wildcard patterns for existing stdlib code, middleware, server and client timeouts, body limits, graceful shutdown, CSRF, reverse proxies, status and error responses | Building or reviewing an HTTP service or client |
| `data-json-io.md` | Readers and writers, streaming, `encoding/json` versus `json/v2`, `jsontext`, struct tags, `database/sql`, `os.Root`, file writes, `embed`, UUIDs | Handling JSON, files, streams, or a database |
| `safety.md` | Type-safe APIs over `any`, comma-ok assertions, generics over reflection, `unsafe` and cgo rules, bounds and integer conversions, slice and string retention, races, input limits | Using `any`, `reflect`, `unsafe`, cgo, binary parsing, or reviewing a public boundary |
| `modules-and-tooling.md` | `go` and `toolchain` lines, workspaces, `cmd/`/`internal/`/`pkg/` layout, `go fix`, `go vet`, `gofmt`, build tags, cross-compilation, dependency and vulnerability checks | Creating a module, choosing a layout, changing dependencies, or modernizing a tree |
| `performance-and-security.md` | Measurement first, pprof profiles, allocation reduction, PGO, GC tuning, `govulncheck`, `crypto/rand`, TLS defaults, post-quantum packages, injection and path traversal, secrets, fuzzing | A performance or security claim must be made |
| `cli-and-config.md` | Cobra command trees, `RunE`/`ExecuteContext`, exit codes, Viper precedence, validation, secrets, tests | Building a CLI or loading configuration |
| `ecosystem-packages.md` | Dependency policy: default choices, latest-compatible-version rule, standard-library-first table, no-reinvention rule, selection checklist, prefer/avoid list, catalog map | Choosing a dependency or replacing an abandoned package |
| `catalog/` | Six dated category lists: CLI/config, HTTP/auth, data/messaging, observability/testing, language/runtime, files/cloud | After the index, load one category |
| `review-checklist.md` | Ordered self-review, deep-dive map, finding format, false positives | Before handing off code or a review |

### `SKILL.md` contract

The entry point contains only:

1. A core principle: **the module's `go` line is law; write the newest code
   that line allows, and nothing newer.**
2. A project-check step: read `go.mod`, `go.work`, the existing package style,
   and the repository's commands before writing.
3. A task routing table that maps a request to one to three reference files,
   including dependency choice (`ecosystem-packages.md`) and low-level safety
   (`safety.md`).
4. The hard rules that apply to every file: no magic values, small focused
   functions, cohesive packages, `cmd/`/`internal/`/`pkg/` placement, small
   interfaces, Go naming, wrapped errors, context first, no unbounded
   goroutines, timeouts on I/O, typed values over `any`, checked assertions, no
   `unsafe` without justification, no data races, bounded input, tests with the
   race detector, standard library first.
5. The ten most common outdated patterns with their replacements and minimum
   versions, linking to `modern-go.md` for the full table.
6. The verification commands and the condition for claiming they passed.
7. A red-flags list for rationalizations such as "it compiles, so it is fine"
   and "the newer API is probably available".

### Version policy

- Target: Go 1.27.x only; latest patch at design time is 1.27.4.
- The `go` directive in the module that contains the file is the language
  version. The `toolchain` directive only suggests a toolchain.
- `go mod init` writes the running toolchain's version (verified with Go 1.27.0
  and 1.27.3); earlier releases used a different rule. Never rely on the
  initializer: read the `go` line and set it deliberately.
- In a workspace, the containing module's `go` line is the compatibility floor.
  A higher `go.work` line does not authorize a feature the module cannot
  compile.
- Check `go version` and the `go` line before writing. The module must declare
  `go 1.27.x`. If it declares an older line, stop and recommend an upgrade;
  do not produce code for that module.
- Bumping the `go` line to 1.27 is a deliberate, reviewed migration, not a side
  effect of writing a feature.
- `go test` runs the `stdversion` vet check by default in Go 1.27; use it as
  evidence that a symbol is legal for the module.
- Every example in the references compiles under `go 1.27.0`.

### Scope

The skill supports one version line: Go 1.27.x. There is no 1.21–1.26 support
matrix and no fallback branch. A module below 1.27 receives an upgrade
recommendation, not a compatibility patch. This is a deliberate simplification:
the repository has migrated to 1.27 and the skill should not preserve old
idioms.

### Generated and vendored code

The rules apply to hand-written first-party code. Do not edit files marked
`// Code generated ... DO NOT EDIT.`, `vendor/`, or the module cache. A review
may report a finding there but must name the generator or upstream source as
the place to fix it.

### JSON default

`encoding/json` remains the default for new and existing Go 1.27 code. Use
`encoding/json/v2` when its stricter defaults, options, or `jsontext` streaming
are needed; a v1-to-v2 migration is a separate, tested change.

### Style and design policy

These rules are normative, not suggestions:

- **No magic values.** A repeated literal, a status code, a timeout, a limit, a
  retry count, a header name, or a domain value gets a named constant. A group
  of related settings gets a typed configuration struct with validation in the
  constructor.
- **Functions do one thing.** Split by responsibility, not by line count. A
  function that parses, validates, persists, and formats is four functions.
  Roughly one screen (about 40–50 lines) is a warning sign, not a mechanical
  cap. Prefer early returns to deep nesting. Do not add a boolean flag that
  switches behavior; write two functions. When related parameters grow past
  three or four, group them into an input struct.
- **Packages are cohesive.** One responsibility per package, helpers near their
  use, no `util`/`common`/`helpers` dumping grounds. Split a file that has
  grown to serve several responsibilities.
- **Place packages by audience.** `cmd/` holds binaries, `internal/` holds
  private implementation, and `pkg/` holds code genuinely intended for reuse
  outside this module. Application-specific code does not go in `pkg/`, and
  `pkg/util` is still a rejected name. A deliberate existing layout wins.
- **Interfaces belong to the consumer.** Define the smallest interface the
  caller needs, near the caller. Accept interfaces and return concrete types.
  Do not create an interface for a single implementation or for mocking alone.
- **Names follow Go.** Package names are short, lowercase, and meaningful;
  `util`, `common`, `helpers`, and `models` are rejected. Initialisms keep
  consistent case. Receivers are short and consistent. Getters drop `Get`.
  Error strings are lowercase and unpunctuated.
- **Constructors validate.** `NewX` returns a usable value or an error. The zero
  value is useful when it can be. Dependencies are fields or parameters, not
  package globals. `init` is reserved for registration that cannot be explicit.
- **Comments are documentation.** Exported identifiers get doc comments that
  start with the identifier and describe behavior, not implementation.
- **The standard library wins when it fits.** A new dependency needs a reason
  the standard library cannot meet. If the standard library stops, use a
  well-reputed, maintained package instead of reinventing JWT, UUID, password
  hashing, validation, migrations, CLI parsing, retries, WebSocket, or JSON
  Schema. Do not add a dependency for a trivial helper. Reputation is active
  maintenance, releases, a security policy, a clear license, adoption, API
  stability, and a small dependency tree — not stars alone.
- **Defaults for a new project.** When the repository has no existing choice,
  use Echo v5 for web, Cobra for CLI, and Viper for configuration. An existing
  repository choice wins; never add a second framework for the same job.
- **Latest compatible dependency.** Use the latest stable release that supports
  the project's Go 1.27.x line. Do not pin an older familiar version or adopt a
  pre-release by default; check `go list -m -u all` and the module's `go.mod`.

### Outdated-code policy

`modern-go.md` owns one table with outdated patterns and their Go 1.27
replacement, plus the caveat. `SKILL.md` repeats only the highest-frequency
entries. The review checklist verifies the table was applied.

### Verification policy

The skill requires these commands, adjusted to the repository:

```bash
gofmt -l .
go vet ./...
go build ./...
go test ./...
go test -race ./...
```

When the repository has them, also run its lint, integration, and vulnerability
commands. `go fix ./...` is a review tool: run it on a branch, read the diff,
and keep it only when tests pass. Never claim a command passed without its
output.

## Options and trade-offs

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| Topic references plus a routing layer | Precise loading, deep coverage, one owner per rule, easy to update for a new release | Agent must read the routing table; more files to maintain | **Chosen** |
| Task playbooks: write, review, upgrade, debug | Directly shapes behavior; fewer files | Duplicates topic detail, and a task often needs two playbooks | Rejected |
| One comprehensive reference | One load, simplest packaging | Large context cost, poor retrieval, exactly the shape the user rejected | Rejected |
| Generated from official docs | Always current | Docs are not structured for extraction; examples and judgment would be lost | Rejected |

## Architecture and data flow

```mermaid
flowchart LR
    request[Go task] --> profile[Read go.mod, go.work, and repo style]
    profile --> route[Route by task]
    route --> refs[Load one to three references]
    refs --> write[Write or review code]
    write --> verify[gofmt, vet, build, test, race]
    verify --> checklist[review-checklist]
    checklist --> handoff[Handoff with evidence]
```

The routing step is the only global decision. Examples:

| Request | References |
| --- | --- |
| "Add an endpoint that creates an order" | `http-services`, `data-json-io`, `style-and-design` |
| "This worker leaks goroutines" | `concurrency`, `review-checklist` |
| "Review this package" | `review-checklist`, then the topic files it names |
| "Upgrade this old module" | `modern-go`, `modules-and-tooling` |
| "Why is this slow?" | `performance-and-security`, then `testing-and-benchmarks` |
| "Write a table test for this parser" | `testing-and-benchmarks` |

## Interfaces and contracts

- **Frontmatter:** `name: golang`; `description` starts with "Use when" and
  names Go code, review, refactor, test, benchmark, service, module, and upgrade
  tasks. It stays under 1024 characters.
- **Reference entry:** each file starts with a one-sentence "Read this when"
  scope and a version line, for example "Go 1.27.x only". The package catalog
  also carries a reviewed date.
- **Reference exit:** each coding reference ends with a short "Verify" block of
  commands or checks relevant to that topic.
- **No duplicated rules:** `modern-go.md` owns version gates,
  `style-and-design.md` owns design, layout, and naming, `safety.md` owns type
  and memory safety, `ecosystem-packages.md` owns package choice,
  `modules-and-tooling.md` owns module layout and tooling, and
  `review-checklist.md` owns the review order. Other files link instead of
  restating.
- **Examples:** short, compilable, one language only, no placeholder
  `TODO` values, and no external dependency unless the text says why.
- **Citations:** each reference ends with the official URLs it was derived from,
  so a future agent can re-check a release.

## Testing and evidence

The skill is built with the writing-skills RED-GREEN-REFACTOR cycle. Before
the RED run, every version claim is checked against the release notes and the
installed toolchain; a claim that does not reproduce is corrected, not repeated.

1. **RED:** run five prompts without the skill and record the exact output:
   an HTTP handler with JSON, a leaking worker pool, a package review with
   magic values, a one-implementation interface, a 120-line function, and a
   boolean flag, a table test for a parser, and a modernization request on a
   `go 1.27.0` module.
2. **GREEN:** run the same prompts with the skill. Check that the agent reads
   `go.mod`, loads the routed references, uses version-legal APIs, applies the
   style rules, and runs verification.
3. **REFACTOR:** run a fresh review for contradictions, missing version gates,
   and rules that appear in two files. Fix and re-test.
4. **Retrieval:** ask questions answerable only from the references: minimum
   version for `errors.AsType`, when to use `json/v2`, the difference between
   `go` and `toolchain`, the server timeout set, the magic-value rule, when
   `any` is acceptable, what `unsafe` requires, how to prevent slice retention,
   and which package to use for JWT, Postgres, and UUIDs.
5. **Structure:** every relative link resolves; frontmatter parses; every
   reference has scope, version, and sources; no example uses a banned pattern.
6. **Version gate:** a throwaway fixture at `go 1.27.0` compiles every snippet;
   the same fixture at `go 1.26.0` is refused with an upgrade recommendation,
   not patched with compatibility code.
7. **Compile fixture:** a throwaway module with `go 1.27.0` containing the
   reference snippets, checked with `gofmt`, `go vet`, and `go test`.
8. **Safety fixture:** a review of code using `map[string]any`, an unchecked
   assertion, an unbounded read, and an unsafe slice cast must find and fix
   every issue, with `go test -race` and `checkptr` evidence.
9. **Catalog check:** a dependency-choice prompt must return a current package
   with a maintenance caveat, not an abandoned one, and must prefer the
   standard library where it fits.
10. **Layout check:** a fixture with reusable code under `internal/`, private
    code under `pkg/`, and a `pkg/util` dumping ground must be rearranged into
    `cmd/`, `internal/`, and `pkg/` with one responsibility per package.

Acceptance: all five scenarios pass, retrieval answers are correct, the
version-gate matrix behaves as labeled, the safety fixture passes, the layout
fixture passes, and the structural checks are clean.

## Risks

- Official guidance drifts; release notes are the source of truth and the skill
  must say so.
- Go 1.28 will invalidate parts of `modern-go.md`; the version matrix makes the
  update narrow.
- Too many references can cause an agent to load none; the routing table and
  the "always read `SKILL.md`" rule are the mitigation.
- Examples can rot. Keep them short and compile-check them in a fixture.
- `go fix` can change more than expected; the skill requires a reviewed diff
  and a passing test run.
- Safety rules can conflict with a measured hot path. `unsafe` is allowed only
  with isolation, documentation, and evidence, not banned outright.
- The package catalog ages fastest. Its date and verification rule are
  mandatory, and a popular package is not automatically a good dependency.
- `pkg/` can become a dumping ground. The rule limits it to code intended for
  reuse and keeps application-specific code in `internal/`.
- Framework users may find the standard-library focus incomplete; that is a
  deliberate boundary, not an accident.

## Open questions

None. The builder-check pass raised five questions, now resolved in this
record:

- **Supported range:** Go 1.27.x only; older modules get an upgrade
  recommendation, not compatibility code.
- **Workspace rule:** the containing module's `go` line is the floor; a higher
  `go.work` line does not authorize newer features.
- **Generated and vendored code:** the rules cover hand-written first-party
  code only.
- **Version-gate evidence:** gates are machine-checked with a fixture matrix
  that varies the `go` line, not just reviewed.
- **JSON default:** `encoding/json` stays the default; `json/v2` is an
  opt-in choice for its stricter semantics, options, or streaming.

## References

- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.27 release blog](https://go.dev/blog/go1.27)
- [Generic Methods](https://go.dev/blog/generic-methods)
- [Effective Go](https://go.dev/doc/effective_go)
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [Go Doc Comments](https://go.dev/doc/comment)
- [Organizing a Go Module](https://go.dev/doc/modules/layout)
- [A Guide to the Go Garbage Collector](https://go.dev/doc/gc-guide)
- [Security Best Practices for Go Developers](https://go.dev/doc/security/best-practices)
- [Google Go Style Decisions](https://google.github.io/styleguide/go/decisions)
- [Google Go Style Best Practices](https://google.github.io/styleguide/go/best-practices)
- [The Go Memory Model](https://go.dev/ref/mem)
- [cgo pointer passing rules](https://pkg.go.dev/cmd/cgo#hdr-Passing_pointers)
- [unsafe package](https://pkg.go.dev/unsafe)
- [pkg.go.dev](https://pkg.go.dev)
- [writing-docs-and-plans design](https://github.com/shiv-source/agent-skills/blob/main/docs/design/writing-docs-and-plans.md)
