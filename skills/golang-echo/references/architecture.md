# Echo v5 architecture and design patterns

## Read this when

Structuring or reviewing an Echo v5 application: app/handler constructors,
dependency injection, service/repository boundaries, project layout, config,
slog, customization hooks, error design, observability, or code-quality review.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0 on 2026-12-25;
module declares `go 1.25.0`). General Go policy is in the companion `golang`
skill.

## Hard rules

- Keep handlers thin: bind DTO, validate, call a service with
  `c.Request().Context()`, map the result/error. No DB/SQL/filesystem work in
  handlers.
- Build the app with constructors and injected dependencies; tests construct a
  fresh app instead of sharing mutable package-level state.
- Domain/service packages do not import Echo or HTTP types. Convert DTOs
  explicitly at the boundary and return domain/application errors.
- Input DTOs, domain models, and output DTOs are separate. Never bind DB/domain
  entities; never expose sensitive fields in output DTOs.
- Configure `Echo` fields, routes, middleware, and validators once before
  serving; never mutate an `Echo` instance or route tree concurrently after
  start.
- Use `slog` with request IDs and allowlisted attributes; never log secrets,
  cookies, auth headers, query strings, or full bodies.

## Request and dependency flow

```text
HTTP request
  -> Echo router + global/group/route middleware
  -> handler: Bind DTO -> Validate -> call Service(ctx, input)
  -> service/use case -> repository/domain (no Echo imports)
  -> handler maps result to response DTO or returns a domain error
  -> one HTTPErrorHandler maps errors to one response envelope
```

Use `main.go` at module root for one binary; use `cmd/server/main.go` for
several. Keep feature packages under `internal/<feature>/` (handler, service,
repository) or thin transport/service/store packages. Align packages with
ownership; do not split a small service into layers to imitate a large app.

```text
cmd/server/main.go             wiring, signal context, StartConfig
internal/orders/               feature: handler + service + repository
internal/http/                 shared middleware, error envelope, request ID
internal/config/               typed env/config loading and validation
internal/platform/             DB, telemetry, logger setup
```

## Constructors and dependency injection

```go
// Partial: OrderService, logger, and config come from the application.
type OrderService interface {
	Create(ctx context.Context, in CreateOrderInput) (Order, error)
}

type OrderHandler struct {
	svc OrderService
}

func NewServer(orders OrderService, logger *slog.Logger) *echo.Echo {
	e := echo.NewWithConfig(echo.Config{
		Logger: logger,
		Router: echo.NewRouter(echo.RouterConfig{
			AllowOverwritingRoute: false,
		}),
	})
	h := &OrderHandler{svc: orders}
	api := e.Group("/api/v1")
	api.POST("/orders", h.Create)
	return e
}
```

- Prefer consumer-side interfaces (`OrderHandler` only needs `Create`, tests
  use a fake). Do not create one giant `Store` interface for every type.
- Constructors return fresh routers with closed-over dependencies; avoid
  package variables for routes, validators, or loggers.
- Use `e.Group` for privilege/version boundaries (public, auth, admin); apply
  auth to the protected group, not globally with handler exclusions.
- `main` builds dependencies, loads typed config, creates the router, runs
  `StartConfig.Start(ctx, e)`, and handles errors.

## Handler and DTO boundary

```go
type CreateOrderRequest struct {
	CustomerID string   `json:"customer_id" validate:"required"`
	Items      []string `json:"items" validate:"required,min=1,dive,required"`
}

func (h *OrderHandler) Create(c *echo.Context) error {
	var req CreateOrderRequest
	if err := c.Bind(&req); err != nil {
		return err // preserves 400/413/415
	}
	if err := c.ValidateCtx(&req); err != nil {
		return err
	}
	order, err := h.svc.Create(c.Request().Context(), CreateOrderInput{
		CustomerID: req.CustomerID,
		Items:      req.Items,
	})
	if err != nil {
		return err
	}
	return c.JSON(http.StatusCreated, toOrderResponse(order))
}
```

- `c.Bind` errors carry 400/413/415; return them unchanged and write no
  response in the handler. Register one validator at startup (`requests.md`).
- Handlers may return `*echo.HTTPError` for transport-only failures; map
  application/domain errors in `HTTPErrorHandler` (`responses-and-errors.md`).
- For background work copy values and the request context first; never capture
  or access `c` after the handler returns.

## Configuration, logging, and customization

- Load config into a typed struct near startup, validate it, and inject values
  into constructors. Do not read environment variables inside handlers.
  Secrets come from environment/secret stores, never defaults or logs.
- Configure `slog` once (`slog.NewJSONHandler` in production) and pass a logger
  or derive request-scoped fields through RequestID/RequestLogger. See
  `middleware.md` and `operations.md`.
- `echo.Config` fields (`Logger`, `HTTPErrorHandler`, `Router`, `OnAddRoute`,
  `Filesystem`, `Binder`, `Validator`, `Renderer`, `JSONSerializer`,
  `IPExtractor`, `SchemeExtractor`, `FormParseMaxMemory`,
  `EnablePathUnescapingStaticFiles`, `NoGroupAutoRegister404Routes`) are
  startup configuration. Set them in `NewWithConfig` or immediately after
  `New`, before serving.
- Customization points are replaceable interfaces: a custom `Binder` for a
  vendor content type, a `Validator` adapter for `go-playground/validator`, a
  custom `Renderer` for templates, a `JSONSerializer` for strict JSON, and an
  `HTTPErrorHandler` for the API error envelope. Keep them small and tested.
- `OnAddRoute` runs for each registration; use it to validate route policy
  (for example, reject unexpected methods or record route names) rather than
  to mutate request state. It is not a middleware hook.

## Design patterns and anti-patterns

- **Ports at boundaries:** repository/cache/queue interfaces live where they
  are consumed; concrete implementations live in platform packages. Wire them
  in `main`/constructors, not global singletons.
- **Context and transactions:** pass `context.Context` to
  services/repositories; never store it in a struct or use
  `context.Background()` for request work. Domain code does not know HTTP statuses.
- **One error vocabulary:** define sentinel/typed domain errors and map them to
  HTTP statuses/client-safe messages in one place; avoid scattering
  `echo.NewHTTPError` through services.
- **Small interfaces and observability:** keep handler dependencies small and
  fakes trivial; attach a request ID, log structured fields once, and propagate
  context downstream. Do not log bodies or tokens.
- **Testing seam:** a fresh `NewServer(fakeService, logger)` plus `e.ServeHTTP`
  exercises routing, middleware, binding, validation, and error mapping without
  a network or global state.

## Bad to good

| Do not write | Write |
| --- | --- |
| Package-level `var router = echo.New()` mutated by tests | `NewServer(deps)` returning a fresh router per test |
| Handler opens SQL and shapes the response | Thin handler + service/repository with context |
| `c.Bind(&dbUser)` then `db.Save` | Bind request DTO, map explicit input, save domain model |
| Service returns `echo.NewHTTPError` everywhere | Domain errors mapped once at HTTP boundary |
| Reading env vars or creating logger per request | Typed config + startup logger injected into constructors |
| One giant handler/test that only tests happy path over TCP | Handler/service unit tests + `ServeHTTP`/`echotest` route tests |
| Logging full request/body to debug | Request ID + allowlisted structured fields, 5xx cause logged once |

## Checklist

- [ ] Constructors/factories inject services; no mutable package globals.
- [ ] Handlers are thin; DTOs separate from domain/output; explicit mapping.
- [ ] Domain/service code does not import Echo or emit HTTP status codes.
- [ ] One logger/config setup, one error handler, one request-ID/latency path.
- [ ] Routes/middleware/customization configured before serving; duplicate
      routes fail unless overwrite is deliberate.
- [ ] Tested with fresh router + fakes via `ServeHTTP`/`echotest`, including
      error and security paths.
- [ ] Go-level checks follow the companion `golang` skill (errors, context,
      concurrency, security, tests, layout, tooling).

## Sources

- [Echo v5.5.0 package documentation](https://pkg.go.dev/github.com/labstack/echo/v5)
- [Echo v5 testing guide](https://echo.labstack.com/guide/testing/)
- [Echo v5 error handling guide](https://echo.labstack.com/guide/error-handling/)
- [Echo v5 customization guide](https://echo.labstack.com/guide/customization/)
- [Echo v5.5.0 source echo.go](https://github.com/labstack/echo/blob/v5.5.0/echo.go)
- [Tomoda Hinata: Go Echo production-operations guide (2026-06-28)](https://tomodahinata.com/en/blog/go-echo-framework-production-guide)
