# Catalog: HTTP, API, and auth

## Read this when

Choosing an HTTP, API, or auth package for Go 1.27.

**Version:** Go 1.27.x; **Reviewed:** 2026-12-25.

## HTTP routing, middleware, clients

| Package                                 | What it does            | Use when                                     | Caveat                                                          |
| --------------------------------------- | ----------------------- | -------------------------------------------- | --------------------------------------------------------------- |
| `github.com/go-chi/chi/v5`              | Lightweight router      | You need groups and middleware on `net/http` | Stdlib mux covers many cases                                    |
| `github.com/labstack/echo/v5`           | Web framework (default) | A new service, or a team already uses Echo   | v5 is current; handler signature is `func(*echo.Context) error` |
| `github.com/labstack/echo/v4`           | Legacy Echo line        | Existing v4 repo                             | Bug/security fixes only; migrate to v5                          |
| `github.com/gofiber/fiber/v3`           | Fast web framework      | A team already uses Fiber                    | Not `net/http`-compatible                                       |
| `github.com/gin-gonic/gin`              | Web framework           | A team already uses Gin                      | Framework lock-in                                               |
| `github.com/gorilla/websocket`          | WebSocket client/server | Mature WebSocket support                     | Check maintenance                                               |
| `github.com/coder/websocket`            | Minimal WebSocket       | A modern, context-aware WebSocket            | Smaller ecosystem                                               |
| `github.com/go-resty/resty/v2`          | HTTP client helpers     | A client with retries and decoding           | `net/http` is enough for simple calls                           |
| `github.com/hashicorp/go-retryablehttp` | Retrying HTTP client    | Idempotent retries with backoff              | Do not retry non-idempotent requests                            |
| `github.com/sony/gobreaker/v2`          | Circuit breaker         | Protect a failing dependency                 | Add only with a failure budget                                  |
| `github.com/rs/cors`                    | CORS middleware         | Browser cross-origin access                  | Do not use `*` with credentials                                 |
| `github.com/unrolled/secure`            | Security headers        | A baseline header policy                     | Not a substitute for validation                                 |

## Validation and schemas

| Package                                    | What it does          | Use when                             | Caveat                            |
| ------------------------------------------ | --------------------- | ------------------------------------ | --------------------------------- |
| `github.com/go-playground/validator/v10`   | Struct-tag validation | Request validation                   | Tags not type-safe                |
| `github.com/go-ozzo/ozzo-validation/v4`    | Rule-based validation | Validation with code rules           | Check the current major           |
| `github.com/santhosh-tekuri/jsonschema/v6` | JSON Schema           | Validate a document against a schema | Schema version matters            |
| `github.com/swaggo/swag`                   | OpenAPI from comments | Generate API docs                    | A tool, not a runtime dependency  |
| `github.com/99designs/gqlgen`              | GraphQL codegen       | A schema-first GraphQL API           | Code generation workflow          |
| `google.golang.org/grpc`                   | gRPC                  | Service-to-service RPC               | Use only when the team chose gRPC |
| `google.golang.org/protobuf`               | Protobuf runtime      | gRPC or protobuf messages            | Generated code                    |

## Auth and policy

| Package                            | What it does                    | Use when              | Caveat                          |
| ---------------------------------- | ------------------------------- | --------------------- | ------------------------------- |
| `github.com/golang-jwt/jwt/v5`     | JWT parsing/signing             | JWT auth              | Validate algorithm and claims   |
| `github.com/coreos/go-oidc/v3`     | OIDC discovery and verification | OIDC login            | Pair with `golang.org/x/oauth2` |
| `golang.org/x/oauth2`              | OAuth2 client                   | OAuth2 flows          | State and PKCE required         |
| `github.com/go-jose/go-jose/v4`    | JOSE/JWE/JWS                    | JOSE interoperability | Use `golang-jose`               |
| `github.com/casbin/casbin/v2`      | Authorization policies          | RBAC/ABAC             | Policy storage                  |
| `github.com/open-policy-agent/opa` | Policy engine                   | Central policy        | Large runtime                   |

## Related references

- Read `../security/trust-boundaries.md` for trust rules.
- Read `../ecosystem-packages/ecosystem-packages.md` for package policy.

## Sources

- [pkg.go.dev](https://pkg.go.dev)
- Each package repository and release notes
