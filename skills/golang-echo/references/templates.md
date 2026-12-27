# Echo v5 templates

## Read this when

Rendering HTML templates with Echo's `Renderer`, `echo.TemplateRenderer`, or `Context.Render`.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0, published 2026-12-12; module declares `go 1.25.0`).

## Hard rules

- Precompile templates at startup; never parse templates per request.
- Use `html/template` for HTML so contextual auto-escaping is applied. Do not use `text/template` for HTML responses
  unless output is not HTML.
- Set `Echo.Renderer` once before serving. `c.Render` returns `echo.ErrRendererNotRegistered` when no renderer is set
  and returns renderer errors without committing partial HTML.
- Treat template names/paths from requests as untrusted; allowlist names or choose from a fixed set. Do not expose
  filesystem paths in client errors.
- Keep view models typed (`PageData`) or controlled `map[string]any` values. Never mutate shared package-level maps from
  a renderer.
- Return render errors to the central `HTTPErrorHandler`; do not write raw fallback HTML after a failed render.

## Registering a renderer

```go
// Partial: templateFS is an embed.FS or other fs.FS containing templates;
// parse once during startup.
templates := template.Must(template.ParseFS(templateFS, "templates/*.html"))
e := echo.New()
e.Renderer = &echo.TemplateRenderer{Template: templates}
```

- `echo.TemplateRenderer` accepts any implementation of `ExecuteTemplate(wr io.Writer, name string, data any) error`; it
  is a convenience for `html/template` and `text/template`, not required.
- Prefer `template.ParseFS` for embedded templates or `template.ParseGlob` for on-disk templates. Use `template.Must`
  only when parse failure should stop startup; otherwise return the parse error and fail initialization cleanly.
- Template names resolve inside the precompiled set. A missing template returns an error (500 by default) unless the
  handler maps it deliberately; test unknown names and malformed data.
- Keep template loading out of handlers so request latency, races, and partial parses are not possible. Parse templates
  once in `main`/`NewServer`.

## Custom renderer

```go
// Partial: templates is precompiled; Render implements echo.Renderer using
// Echo's *Context for request-scoped helpers.
type Renderer struct {
	templates *template.Template
}

func (r *Renderer) Render(c *echo.Context, w io.Writer, name string, data any) error {
	return r.templates.ExecuteTemplate(w, name, data)
}
```

Register it the same way: `e.Renderer = &Renderer{templates: templates}`.

- The renderer signature is `Render(c *echo.Context, w io.Writer, templateName string, data any) error`. Write only to
  `w`, never directly to `c.Response()`, so Echo can buffer the output and map render errors correctly.
- If you augment `map[string]any` data with helpers, create a new map per request rather than mutating shared data or a
  package-level template map.
- Custom renderers can expose request-scoped helpers (for example CSRF tokens or route reversal); keep helper access
  read-only and thread-safe.

## Rendering and links

```go
// Partial: PageData, c, and the renderer come from the application.
type PageData struct {
	Title string
	URL   string
}

func renderPage(c *echo.Context) error {
	data := PageData{
		Title: "Example",
		URL:   c.RouteInfo().Reverse("42"),
	}
	return c.Render(http.StatusOK, "page.html", data)
}
```

- `c.Render(code, name, data)` calls the registered renderer, buffers output, and writes it as `text/html` with `code`.
  A render failure returns the error before committing the response.
- For links, use `c.RouteInfo().Reverse(values...)` for the matched route (positional path values only; e.g.
  `Reverse("42")`) or `Routes.Reverse(name, values...)` for named routes (returns `(string, error)`). Do not hardcode
  paths; the v5 API has no router-wide reverse helper.
- Escaping: `html/template` escapes `<`, `>`, quotes, attributes, URLs, and JS contexts. Do not mark untrusted data as
  `template.HTML`; sanitize rich HTML separately if the product genuinely allows it.
- Template names should be constants or an allowlist. Never concatenate a request value into a filename or template
  path.
- For forms protected by CSRF middleware, read the token from `c.Get("csrf")` or the configured `CSRFConfig.ContextKey`
  and pass it in the template data. Keep template token names aligned with the client and cookie configuration.

## Testing

- Cover a successful render: status, `Content-Type`, exact/escaped HTML, and link output from `RouteInfo().Reverse`.
- Cover an unknown template, a malformed value, and a renderer error: assert the central error handler produces the
  documented status/envelope and no partial HTML is committed.
- Test escaping with a value containing `<script>` or quotes; it must appear escaped, not as `template.HTML`.
- Test CSRF form rendering includes the configured token field when CSRF middleware is enabled.

## Bad to good

```go
// Partial: html/template, echo, and PageData are app-supplied.
// Bad: reparse per request, mutate the shared renderer, trust user template name/markup.
func (h *PageHandler) Render(c *echo.Context) error {
	tmpl, err := template.ParseFiles(c.QueryParam("template") + ".html")
	if err != nil {
		return err
	}
	c.Echo().Renderer = &echo.TemplateRenderer{Template: tmpl}
	return c.Render(http.StatusOK, c.QueryParam("template"), map[string]any{
		"Body": template.HTML(c.QueryParam("body")),
	})
}
```

```go
// Partial: html/template, echo, and PageData are app-supplied.
// Good: precompiled html/template, fixed name, escaped data.
func (h *PageHandler) Render(c *echo.Context) error {
	data := PageData{Title: "Example", URL: c.RouteInfo().Reverse("42")}
	return c.Render(http.StatusOK, "page.html", data)
}
```

| Do not write                                                       | Write                                                                                                        |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `text/template` for HTML or `template.ParseFiles` inside a handler | `html/template` precompiled at startup; shared `Renderer`                                                    |
| Ignoring `c.Render` errors or writing raw partial HTML             | Return `err` to the central `HTTPErrorHandler`; let Echo buffer                                              |
| `template.HTML(userInput)`                                         | Keep contextual escaping; sanitize rich HTML separately                                                      |
| Hardcoded links                                                    | `RouteInfo.Reverse` returns `string`; `Routes.Reverse` returns `(string, error)` and needs its error checked |
| Request-provided template filename used directly                   | Allowlist names or fixed map                                                                                 |
| Mutating shared renderer/template maps per request                 | Build request-local data/maps; keep renderer concurrency-safe                                                |
| Writing to `c.Response()` inside a renderer                        | Write only to the provided `io.Writer`                                                                       |

## Checklist

- [ ] Templates precompiled once; `html/template` used for HTML; parse/startup errors handled.
- [ ] `Echo.Renderer` set before serving; `c.Render` errors returned; unknown template names and escaping tested.
- [ ] Links use `c.RouteInfo().Reverse`/`Routes.Reverse`, with error handling.
- [ ] Template names allowlisted; no user-controlled filesystem paths.
- [ ] CSRF token data and renderer helpers are request-safe and tested.

## Related references

- Read `routing.md` for `RouteInfo`/`Routes.Reverse` and route names.
- Read `middleware-security.md` for CSRF configuration and context keys.

## Sources

- [Echo v5 templates guide](https://echo.labstack.com/guide/templates/)
- [Echo v5.5.0 source renderer.go](https://github.com/labstack/echo/blob/v5.5.0/renderer.go)
- [Echo v5.5.0 source route.go](https://github.com/labstack/echo/blob/v5.5.0/route.go)
- [Echo v5.5.0 source context.go](https://github.com/labstack/echo/blob/v5.5.0/context.go)
- [Go html/template package](https://pkg.go.dev/html/template)
