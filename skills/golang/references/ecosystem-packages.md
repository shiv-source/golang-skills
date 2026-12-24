# Ecosystem Packages

## Read this when

Choosing a dependency or replacing an abandoned one.

**Version:** Go 1.27.x; **Reviewed:** 2026-11-24. Verify the current version,
maintenance, license, and security on pkg.go.dev before adding.

## Hard rules

- Standard library first; add a dependency only when it solves a problem the
  standard library cannot.
- Use the latest stable release compatible with Go 1.27.x — never a pre-release,
  a pseudo-version, or a habitual old pin.
- Prefer a maintained, well-reputed package: releases, a security policy, a
  clear license, API stability, and a small dependency tree.
- One choice per job: follow the repository's existing framework and never add a
  second for the same job.
- Record why a dependency exists, and remove it when it no longer earns its
  place.

## Dependency versions

Use the latest **stable** release that supports the project's Go 1.27.x line.

- Check available updates with `go list -m -u all`.
- List a module's versions with `go list -m -versions <module>`.
- Read the module's `go.mod` and release notes. A latest release that requires
  Go 1.28 is not compatible with a 1.27 project.
- If the latest major changes the import path, update the import path and the
  code together.
- Do not adopt a pre-release, a pseudo-version, or an old familiar pin by
  default.
- If the newest compatible release is not the newest overall, record why in the
  commit or an ADR.
- After updating: `go mod tidy`, tests, `go vet`, and `govulncheck`.

## Selection checklist

1. Does the standard library already do it well? Use it.
2. For a new project with no existing choice, start with the default choices
   below: Echo v5 for web, Cobra for CLI, Viper for config.
3. Does the module already depend on a package that solves it? Reuse it.
4. Check the latest release and commit activity. A popular package with no
   release in years is a risk. Prefer a package with recent maintenance, a
   security policy, and a clear license.
5. Check the license, security policy, and open vulnerability reports. A
   well-reputed package is not the same as a popular package.
6. Count the transitive dependencies. A large tree is a supply-chain cost.
7. Check the module's `go` line; the package must support Go 1.27.
8. Check API stability and the major-version import path.
9. Add it with `go get`, run `go mod tidy`, tests, and `govulncheck`.
10. Record why it was chosen in the commit or an ADR.
11. Do not replace a reputable package with a home-grown implementation unless
    the package cannot meet a measured requirement.

Three rules sit above the list:

- **Use the latest compatible release.** The newest stable version that supports
  the project's Go 1.27.x line, not an older familiar pin and not a pre-release
  by default.
- **Use well-reputed packages.** Reputation means active maintenance, releases,
  a security policy, a clear license, adoption, API stability, and a small
  dependency tree — not stars alone.
- **Do not reinvent a solved problem.** If the standard library does not cover
  it, use a reputable package rather than hand-rolling JWT, UUID, password
  hashing, validation, migrations, CLI parsing, retries, WebSocket, or JSON
  Schema. Do not add a dependency for a trivial helper either.

Popularity is not a quality signal. The list below is a starting point, not an
endorsement.

## Default choices

For a **new project with no existing choice**, start here. An existing
repository choice wins; never add a second framework for the same job.

| Task | First choice | Import | If the repo already uses |
| --- | --- | --- | --- |
| Web / HTTP service | Echo v5 | `github.com/labstack/echo/v5` | `net/http`, chi, Gin, Fiber — follow the repo; v4 only for an existing v4 repo |
| CLI | Cobra | `github.com/spf13/cobra` | `flag`, urfave/cli, kong — follow the repo |
| Configuration | Viper | `github.com/spf13/viper` | koanf, env-only, a custom loader — follow the repo |

Caveats:

- Echo v5 is the current line. Use v4 only if the repository already does.
- Cobra is feature-rich. A single-command tool may be clearer with `flag`.
- Viper is powerful and heavy; its precedence is subtle. Document the order
  (flag > env > file > default) and test it.
- Echo does not include validation. Use `github.com/go-playground/validator/v10`
  when you need struct validation.
- These are defaults, not a mandate. A small library or a single handler may
  still be better on `net/http`.
- Cobra patterns are in `cobra/index.md`; configuration loading and
  Viper are in `configuration.md`. Echo patterns are in
  `echo/index.md`.

## Standard library first

| Task | Standard library |
| --- | --- |
| HTTP server/client | `net/http` |
| JSON | `encoding/json` (or `encoding/json/v2` deliberately) |
| CLI flags | `flag` |
| Logging | `log/slog` |
| Testing and fuzzing | `testing` |
| Database access | `database/sql` |
| Config from environment | `os.Getenv` + `encoding/json` |
| UUID | `uuid` (Go 1.27) |
| Crypto | `crypto/*` |
| Files and walking | `os`, `io/fs` |
| HTML and text templates | `html/template`, `text/template` |
| Errors | `errors`, `fmt` |
| Synchronization | `sync`, `sync/atomic` |
| Time | `time` |
| Rate limiting | `golang.org/x/time/rate` (x, not standard library) |
| Retries | No standard package. Use `github.com/cenkalti/backoff/v5` or `go-retryablehttp` for jitter, budgets, and `Retry-After`; require an idempotency key for unsafe methods |
| Compression | `compress/gzip`, `compress/zlib`, `compress/flate` |
| Archives | `archive/zip`, `archive/tar` |

## Catalog map

Load the index first, then one category file. Do not read all six.

| Category | File |
| --- | --- |
| CLI and configuration | [`catalog/cli-and-config.md`](catalog/cli-and-config.md) |
| HTTP, API, and auth | [`catalog/http-and-auth.md`](catalog/http-and-auth.md) |
| Data and messaging | [`catalog/data-and-messaging.md`](catalog/data-and-messaging.md) |
| Observability and testing | [`catalog/observability-and-testing.md`](catalog/observability-and-testing.md) |
| Language, text, and runtime | [`catalog/language-and-runtime.md`](catalog/language-and-runtime.md) |
| Files and cloud | [`catalog/files-and-cloud.md`](catalog/files-and-cloud.md) |

## Prefer or avoid

| Avoid | Prefer | Why |
| --- | --- | --- |
| `github.com/pkg/errors` | `errors`, `fmt` | The standard library has wrapping and joining |
| `github.com/dgrijalva/jwt-go` | `github.com/golang-jwt/jwt/v5` | The old module is abandoned |
| `github.com/satori/go.uuid` | `uuid` (1.27) | Standard library, maintained |
| `github.com/golang/mock` | `go.uber.org/mock` | The old module is archived |
| `github.com/lib/pq` for new Postgres work | `github.com/jackc/pgx/v5` | `lib/pq` is in maintenance mode |
| `github.com/gorilla/mux` where `net/http` fits | `net/http.ServeMux` | The standard mux handles methods and wildcards |
| `github.com/mitchellh/go-homedir` | `os.UserHomeDir` | Standard library |
| `github.com/hashicorp/go-multierror` | `errors.Join` | Standard library |
| `github.com/golang/protobuf` | `google.golang.org/protobuf` | Current protobuf runtime |
| `github.com/sirupsen/logrus` for new code | `log/slog`, `zap`, `zerolog` | Logrus is in maintenance mode |
| `github.com/samber/lo` as a default | Plain Go | Helper libraries can obscure control flow |

## Bad to good

| Bad | Good |
| --- | --- |
| `go get example.com/pkg@latest` without reading its `go.mod` | `go list -m -versions` plus the release notes first; a Go 1.28 requirement is incompatible |
| A second web or CLI framework beside the one the repo uses | Follow the repository choice; remove the duplicate |

## Verify

```bash
go list -m -u all
go list -m -versions example.com/pkg
go mod verify
go mod tidy
govulncheck ./...
```

A dependency is not accepted until `go mod tidy`, `go vet ./...`, the tests, and
`govulncheck ./...` pass. A toolchain mismatch or a failing vulnerability report
blocks the addition.

## Sources

- [pkg.go.dev](https://pkg.go.dev)
- [Go module index](https://index.golang.org)
- Each package's repository and release notes
- [Awesome Go](https://github.com/avelino/awesome-go) (community list; not curated for stability)
