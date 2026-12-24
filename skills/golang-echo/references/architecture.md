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
- Configure fields, routes, middleware, and validators before serving; never
  mutate an `Echo` instance or route tree concurrently after start.
- Use `slog` with request IDs and allowlisted attributes; never log secrets,
  cookies, auth headers, queries, or bodies.

## Request and dependency flow

```text
HTTP request
  -> Echo router + global/group/route middleware
  -> handler: Bind DTO -> Validate -> call Service(ctx, input)
  -> service/use case -> repository/domain (no Echo imports)
  -> handler maps result to response DTO or returns a domain error
  -> one HTTPErrorHandler maps errors to one response contract
```

Use `main.go` for one binary and `cmd/server/main.go` for several; keep features
under `internal/<feature>/` or aligned transport/service/store packages.

```text
cmd/server/main.go             wiring, signal context, StartConfig
internal/resources/            feature: handler + service + repository
internal/http/                 shared middleware, error envelope, request ID
internal/config/               typed env/config loading and validation
internal/platform/             DB, telemetry, logger setup
```

## Constructors and dependency injection

```go
// Partial: domain types/dependencies are app-owned; helpers are in response-envelope.md.
type ResourceService interface {
	Create(ctx context.Context, in CreateResourceInput) (Resource, error)
}

type ResourceHandler struct {
	svc ResourceService
}

func NewServer(resources ResourceService, logger *slog.Logger, validator echo.Validator) *echo.Echo {
	e := echo.NewWithConfig(echo.Config{
		Logger:           logger,
		Validator:        validator,
		HTTPErrorHandler: newErrorHandler(logger),
		Router: echo.NewRouter(echo.RouterConfig{
			AllowOverwritingRoute: false,
		}),
	})
	h := &ResourceHandler{svc: resources}
	api := e.Group("/api/v1")
	api.POST("/resources", h.Create)
	return e
}
```

- Prefer consumer-side interfaces (`ResourceHandler` only needs `Create`, tests
  use a fake). Do not create one giant `Store` interface for every type.
- Constructors return fresh routers with closed-over dependencies; avoid
  package variables for routes, validators, or loggers.
- Use `e.Group` for privilege/version boundaries (public, auth, admin); apply
  auth to the protected group, not globally with handler exclusions.
- `main` builds dependencies, loads typed config, creates the router, runs
  `StartConfig.Start(ctx, e)`, and handles errors (`operations.md`).

## Handler and DTO boundary

```go
// Partial: ResourceHandler, CreateResourceInput, toResourceResponse, and
// respondData are application/shared response types.
type CreateResourceRequest struct {
	Name string   `json:"name" validate:"required"`
	Tags []string `json:"tags" validate:"required,min=1,dive,required"`
}

func (h *ResourceHandler) Create(c *echo.Context) error {
	var req CreateResourceRequest
	if err := c.Bind(&req); err != nil {
		return err // preserves 400/413/415
	}
	if err := c.ValidateCtx(&req); err != nil {
		return err
	}
	resource, err := h.svc.Create(c.Request().Context(), CreateResourceInput{
		Name: req.Name, Tags: req.Tags,
	})
	if err != nil {
		return err
	}
	return respondData(c, http.StatusCreated, toResourceResponse(resource))
}
```

- `c.Bind` errors carry 400/413/415; return them unchanged and write no
  response in the handler. Register one validator at startup (`requests.md`).
- Handlers may return `*echo.HTTPError` for transport-only failures; map
  application/domain errors in `HTTPErrorHandler` (`responses-and-errors.md`).
  Handlers use the shared success responder so success/error shapes match
  (`response-envelope.md`); do not write JSON or error bodies ad hoc.
- In-request goroutines may receive copied values + `c.Request().Context()` and
  must stop on cancellation; detached work uses `context.WithoutCancel` plus its
  own bounded timeout. Never retain or access a pooled `c` after return.

## Configuration, logging, and customization

- Load config into a typed struct near startup, validate it, and inject values
  into constructors. Do not read environment variables inside handlers.
  Secrets come from environment/secret stores, never defaults or logs.
- Configure `slog` once (JSON handler in production), pass a logger, or derive
  request fields via RequestID/RequestLogger (`middleware.md`, `operations.md`).
- `echo.Config` (`Logger`, `HTTPErrorHandler`, `Router`, `OnAddRoute`,
  `Filesystem`, `Binder`, `Validator`, `Renderer`, `JSONSerializer`,
  `IPExtractor`, `SchemeExtractor`, `FormParseMaxMemory`,
  `EnablePathUnescapingStaticFiles`, `NoGroupAutoRegister404Routes`) is startup
  configuration; set it before serving.
- Customization points are replaceable interfaces: a custom `Binder` for a
  vendor content type, a `Validator` adapter for `go-playground/validator`, a
  custom `Renderer` for templates, a `JSONSerializer` for strict JSON, and an
  `HTTPErrorHandler` for the API error contract. Keep them small and tested.
- `OnAddRoute` receives `Route` before insertion and can return an error to
  reject policy (for example, require explicit HEAD routes or record names); it
  is not a middleware hook.
- Observability: structured `slog` fields, request ID/path/latency, bounded
  metric labels, context-propagated traces, and separate liveness/readiness.
  Never log bodies, tokens, cookies, or query strings (`golang` observability).

## Related references

- Read `requests.md` for DTO binding, validation, and limits.
- Read `response-envelope.md` for success/error shapes and responders.

## Bad to good

```go
// Bad: binds a domain model, mixes persistence in the handler, leaks errors.
func (h *ResourceHandler) Create(c *echo.Context) error {
	var model Resource
	if err := c.Bind(&model); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": err.Error()})
	}
	if err := h.store.Save(c.Request().Context(), model); err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	return c.JSON(http.StatusCreated, model)
}
```

```go
// Good: bind DTO, validate, call service, one shared responder.
func (h *ResourceHandler) Create(c *echo.Context) error {
	var req CreateResourceRequest
	if err := c.Bind(&req); err != nil {
		return err
	}
	if err := c.ValidateCtx(&req); err != nil {
		return err
	}
	resource, err := h.svc.Create(c.Request().Context(), CreateResourceInput{
		Name: req.Name, Tags: req.Tags,
	})
	if err != nil {
		return err
	}
	return respondData(c, http.StatusCreated, toResourceResponse(resource))
}
```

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
