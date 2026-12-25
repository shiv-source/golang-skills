# Popular Libraries

## Read this when

Choosing a popular third-party Go library or deciding whether the standard
library is enough. Dependency policy and version rules are in
`../ecosystem-packages/ecosystem-packages.md`; detailed package lists are the
sibling catalog guides in this directory.

**Version:** Go 1.27.x; **Reviewed:** 2026-12-25.

## Hard rules

- Standard library first. Go 1.27 adds `encoding/json/v2`, `jsontext`, `uuid`,
  and `crypto/mldsa`; `os.Root` and `errors.AsType` are also available. Do not
  add a package for what these cover.
- IDs: `uuid` (`New`, `NewV4`, `NewV7`, `Parse`, `MustParse`).
- JSON: `encoding/json/v2` and `jsontext` for new Go 1.27 code when stricter
  defaults fit; keep existing v1 until a tested migration
  (`../data-json-io/data-json-io.md`).
- Signatures: `crypto/mldsa`; docs recommend `MLDSA44` for most applications.
- File confinement: `os.Root`/`os.OpenInRoot`; lexical checks use
  `filepath.IsLocal`/`Localize`.
- Errors: `errors.AsType`, `errors.Is`, `errors.Join`. Logging: `log/slog`.
- This reference is a router, not a package list. Read
  `../ecosystem-packages/ecosystem-packages.md` for dependency policy,
  selection, version, maintenance, license, and security rules before adding
  anything.
- Load only one catalog file for the matching task; do not load all six.
- Verify the current stable release, import major, maintenance, license, and
  security on pkg.go.dev before adding. Catalog entries are a reviewed snapshot.
- One framework per job: follow an existing repository choice; never add a
  second framework for the same task.

## Route this topic

| Task or need                                                                | Read                                                           |
| --------------------------------------------------------------------------- | -------------------------------------------------------------- |
| CLI commands, terminal UI, config loading, env/TOML/YAML/HCL                | [`cli-and-config.md`](cli-and-config.md)                       |
| HTTP servers/clients, CORS, validation, OpenAPI/gRPC, auth/OIDC/JWT         | [`http-and-auth.md`](http-and-auth.md)                         |
| SQL drivers, migrations, Redis/Mongo/search, queues, jobs                   | [`data-and-messaging.md`](data-and-messaging.md)               |
| Logging, metrics, tracing, assertions, mocks, test containers               | [`observability-and-testing.md`](observability-and-testing.md) |
| Serialization, concurrency helpers, retries, templates, Markdown, IDs/dates | [`language-and-runtime.md`](language-and-runtime.md)           |
| Watchers, archives, compression, MIME, cloud/S3/Stripe/GitHub SDKs          | [`files-and-cloud.md`](files-and-cloud.md)                     |

## Related references

- Read `../security/security.md` for supply-chain, trust-boundary, and
  vulnerability rules.
- Read `../ecosystem-packages/ecosystem-packages.md` for dependency policy,
  defaults, and selection.

## Sources

- [pkg.go.dev](https://pkg.go.dev)
- [Go module index](https://index.golang.org)
- [Go security best practices](https://go.dev/doc/security/best-practices)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- Each catalog's package repositories and release notes
- [Awesome Go](https://github.com/avelino/awesome-go) (community list; not
  curated for stability)
