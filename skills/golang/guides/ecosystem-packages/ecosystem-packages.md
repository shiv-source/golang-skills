# Ecosystem Packages

## Read this when

Choosing a dependency or replacing an abandoned one.

**Version:** Go 1.27.x; **Reviewed:** 2026-12-25. Verify the current version, maintenance, license, and security on
pkg.go.dev before adding.

## Hard rules

- Standard library first; add a dependency only when it solves a problem the standard library cannot.
- Use the latest stable release compatible with Go 1.27.x — never a pre-release, pseudo-version, or habitual old pin.
- Prefer a maintained, well-reputed package: releases, security policy, clear license, API stability, and small
  dependency tree.
- One choice per job: follow the repository's existing framework and never add a second for the same job.
- Record why a dependency exists, and remove it when it no longer earns its place.
- Use standard packages where they replace a dependency: Go 1.27 adds `uuid`, `encoding/json/v2`/`jsontext`, and
  `crypto/mldsa`; `errors.AsType` (1.26) and `os.Root` (1.24) are also available in 1.27. Do not keep a third-party UUID
  package by habit.
- Use `../popular-libraries/popular-libraries.md` to choose one catalog file; never load all six.

## Dependency versions

Use the latest **stable** release that supports the project's Go 1.27.x line.

- Check updates with `go list -m -u all`; list versions with `go list -m -versions <module>`.
- Read the module's `go.mod` and release notes. A latest release requiring Go 1.28 is incompatible with a 1.27 project.
- If the latest major changes the import path, update import path and code together.
- Do not adopt a pre-release, pseudo-version, or old familiar pin by default.
- If the newest compatible release is not newest overall, record why in the commit or an ADR.
- After updating: `go mod tidy`, tests, `go vet`, and `govulncheck`.

## Selection checklist

1. Does the standard library already do it well? Use it.
2. For a new project with no existing choice, start with the defaults below: Echo v5 for web, Cobra for CLI, Viper for
   config.
3. Does the module already depend on a package that solves it? Reuse it.
4. Check latest release and commit activity. A popular package with no release in years is a risk; prefer recent
   maintenance, security policy, clear license.
5. Check license, security policy, and open vulnerability reports.
6. Count transitive dependencies; a large tree is a supply-chain cost.
7. Check the module's `go` line; it must support Go 1.27.
8. Check API stability and major-version import path.
9. Add with `go get`, run `go mod tidy`, tests, and `govulncheck`.
10. Record why it was chosen in the commit or an ADR.
11. Do not replace a reputable package with a home-grown implementation unless the package cannot meet a measured
    requirement.

Popularity is not a quality signal. The list below is a starting point, not an endorsement.

## Default choices

For a **new project with no existing choice**:

| Task               | First choice | Import                        | If repo already uses                                                    |
| ------------------ | ------------ | ----------------------------- | ----------------------------------------------------------------------- |
| Web / HTTP service | Echo v5      | `github.com/labstack/echo/v5` | `net/http`, chi, Gin, Fiber — follow repo; v4 only for existing v4 repo |
| CLI                | Cobra        | `github.com/spf13/cobra`      | `flag`, urfave/cli, kong — follow repo                                  |
| Configuration      | Viper        | `github.com/spf13/viper`      | koanf, env-only, custom loader — follow repo                            |

Caveats:

- Echo v5 is the current line; use v4 only if the repository already does.
- Cobra is feature-rich; a single-command tool may be clearer with `flag`.
- Viper is powerful and heavy; document precedence (explicit override > flag > env > file > default;
  `../configuration/precedence.md`) and test it.
- Echo does not include validation; use `github.com/go-playground/validator/v10` when struct validation is needed.
- These are defaults, not mandates; a small library or single handler may be better on `net/http`.
- Configuration/Viper are in `../configuration/configuration.md`; framework APIs belong to the `golang-cobra` and
  `golang-echo` skills.

## Standard library first

| Task                    | Standard library                                                                  |
| ----------------------- | --------------------------------------------------------------------------------- |
| HTTP server/client      | `net/http`                                                                        |
| JSON                    | `encoding/json/v2` for new code when stricter defaults fit, or `encoding/json` v1 |
| CLI flags               | `flag`                                                                            |
| Logging                 | `log/slog`                                                                        |
| Testing and fuzzing     | `testing`                                                                         |
| Database access         | `database/sql`                                                                    |
| Config from env         | `os.Getenv` plus `encoding/json`                                                  |
| UUID                    | `uuid` (Go 1.27)                                                                  |
| Post-quantum signatures | `crypto/mldsa` (Go 1.27)                                                          |
| Crypto                  | `crypto/*`                                                                        |
| Files and walking       | `os`, `io/fs`, `os.Root`                                                          |
| HTML/text templates     | `html/template`, `text/template`                                                  |
| Errors                  | `errors`, `fmt`                                                                   |
| Synchronization         | `sync`, `sync/atomic`                                                             |
| Time                    | `time`                                                                            |
| Rate limiting           | `golang.org/x/time/rate` (x, not stdlib)                                          |
| Retries                 | `github.com/cenkalti/backoff/v6` or `go-retryablehttp`; own idempotency key       |
| Compression             | `compress/gzip`, `compress/zlib`, `compress/flate`                                |
| Archives                | `archive/zip`, `archive/tar`                                                      |

## Prefer or avoid

| Avoid                                                                   | Prefer                         | Why                                       |
| ----------------------------------------------------------------------- | ------------------------------ | ----------------------------------------- |
| `github.com/pkg/errors`                                                 | `errors`, `fmt`                | Standard library has wrapping/joining     |
| `github.com/dgrijalva/jwt-go`                                           | `github.com/golang-jwt/jwt/v5` | Abandoned module                          |
| `github.com/satori/go.uuid` / `github.com/google/uuid` in new 1.27 code | `uuid`                         | Standard library, maintained              |
| `github.com/golang/mock`                                                | `go.uber.org/mock`             | Old module archived                       |
| `github.com/lib/pq` for new Postgres                                    | `github.com/jackc/pgx/v5`      | `pgx/v5` has native protocol and toolkit  |
| `github.com/gorilla/mux` where stdlib fits                              | `net/http.ServeMux`            | Methods and wildcards built in            |
| `github.com/mitchellh/go-homedir`                                       | `os.UserHomeDir`               | Standard library                          |
| `github.com/hashicorp/go-multierror`                                    | `errors.Join`                  | Standard library                          |
| `github.com/golang/protobuf`                                            | `google.golang.org/protobuf`   | Current runtime                           |
| `github.com/sirupsen/logrus` for new code                               | `log/slog`, `zap`, `zerolog`   | Logrus maintenance mode                   |
| `github.com/samber/lo` as default                                       | Plain Go                       | Helper libraries can obscure control flow |
| Custom JWT/validator/migration tool when a maintained package exists    | Reputable library              | Do not reinvent solved problems           |

## Verify

```bash
go list -m -u all
go list -m -versions example.com/pkg
go mod verify
go mod tidy
govulncheck ./...
```

A dependency is not accepted until `go mod tidy`, `go vet ./...`, tests, and `govulncheck ./...` pass. A toolchain
mismatch or failing vulnerability report blocks the addition.

## Related references

- Read `../security/security.md` for supply-chain, trust-boundary, and vulnerability rules.
- Read `../popular-libraries/popular-libraries.md` for the library router and stdlib checkpoints.

## Sources

- [pkg.go.dev](https://pkg.go.dev)
- [Go module index](https://index.golang.org)
- [Go security best practices](https://go.dev/doc/security/best-practices)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [A new Go API for JSON](https://go.dev/blog/jsonv2)
- [Go, 256-bit ECC, and Post-Quantum Cryptography](https://go.dev/blog/go-256ecc-pqc)
- Each package's repository and release notes
- [Awesome Go](https://github.com/avelino/awesome-go) (community list; not curated for stability)
