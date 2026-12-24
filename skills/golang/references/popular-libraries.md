# Popular Libraries

## Read this when

Choosing a popular third-party Go library or deciding whether the standard
library is enough. Dependency policy and version rules are in
`ecosystem-packages.md`; detailed package lists are in `catalog/`.

**Version:** Go 1.27.x; **Reviewed:** 2026-12-25.

## Hard rules

- Standard library first. Go 1.27 provides `encoding/json/v2`, `jsontext`,
  `uuid`, `crypto/mldsa`, `os.Root`, and `errors.AsType`; do not add a package
  for what these cover.
- This reference is a router, not a package list. Read `ecosystem-packages.md`
  for dependency policy, selection, version, maintenance, license, and security
  rules before adding anything.
- Load only one catalog file for the matching task; do not load all six.
- Verify the current stable release, import major, maintenance, license, and
  security on pkg.go.dev before adding. Catalog entries are a reviewed snapshot.
- One framework per job: follow an existing repository choice; never add a
  second framework for the same task.

## Catalog router

| Task or need | Read |
| --- | --- |
| CLI commands, terminal UI, config loading, env/TOML/YAML/HCL | [`catalog/cli-and-config.md`](catalog/cli-and-config.md) |
| HTTP servers/clients, CORS, validation, OpenAPI/gRPC, auth/OIDC/JWT | [`catalog/http-and-auth.md`](catalog/http-and-auth.md) |
| SQL drivers, migrations, Redis/Mongo/search, queues, jobs | [`catalog/data-and-messaging.md`](catalog/data-and-messaging.md) |
| Logging, metrics, tracing, assertions, mocks, test containers | [`catalog/observability-and-testing.md`](catalog/observability-and-testing.md) |
| Serialization, concurrency helpers, retries, templates, Markdown, IDs/dates | [`catalog/language-and-runtime.md`](catalog/language-and-runtime.md) |
| Watchers, archives, compression, MIME, cloud/S3/Stripe/GitHub SDKs | [`catalog/files-and-cloud.md`](catalog/files-and-cloud.md) |

## Standard-library checkpoints

- IDs: `uuid` (`New`, `NewV4`, `NewV7`, `Parse`, `MustParse`).
- JSON: `encoding/json/v2` and `jsontext` for new Go 1.27 code when stricter
  defaults fit; keep existing v1 until a tested migration (`data-json-io.md`).
- Signatures: `crypto/mldsa`; docs recommend `MLDSA44` for most applications.
- File confinement: `os.Root`/`os.OpenInRoot`; lexical checks use
  `filepath.IsLocal`/`Localize`.
- Errors: `errors.AsType`, `errors.Is`, `errors.Join`.
- Logging: `log/slog`.

## Related references

- Read `security.md` for supply-chain, trust-boundary, and vulnerability rules.
- Read `ecosystem-packages.md` for dependency policy, defaults, and selection.

## Sources

- [pkg.go.dev](https://pkg.go.dev)
- [Go module index](https://index.golang.org)
- [Go security best practices](https://go.dev/doc/security/best-practices)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- Each catalog's package repositories and release notes
- [Awesome Go](https://github.com/avelino/awesome-go) (community list; not curated for stability)
