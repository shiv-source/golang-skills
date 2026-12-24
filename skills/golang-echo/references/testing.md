# Echo v5 testing

## Read this when

Writing or reviewing Echo tests: `httptest`/`ServeHTTP` route tests,
`echotest` handler helpers, table tests, middleware/security/proxy/stream
tests, lifecycle/shutdown tests, fakes/DI, or race/verification checks.

**Version:** Go 1.27.x, Echo v5.5.x (verified against v5.5.0 on 2026-12-25;
module declares `go 1.25.0`).

## Hard rules

- Construct a fresh app (or handler) per test via the production constructor;
  never share mutable routers, validators, middleware state, or globals.
- Prefer `e.ServeHTTP(rec, req)` for routing, middleware, binding, validation,
  and error mapping; use `echotest` for handler tests. `echotest` skips
  routing/global/group middleware; use `ServeHTTP` for auth/CORS/order/404.
- Assert public behavior: status, headers (including `Allow`, CORS, request ID),
  and decoded body; include negative/security cases, not just happy paths.
- Test cancellation/timeouts through context propagation; test lifecycle with a
  listener channel (`127.0.0.1:0`) and cancellation, never `time.Sleep`.
- Run `go vet`, `go test`, and `go test -race` for concurrency; report results.

## Full-stack handler tests with ServeHTTP

```go
// Partial: newTestServer builds a fresh router.
func TestCreateResourceRejectsBadJSON(t *testing.T) {
	e := newTestServer(t) // fresh constructor with fake service/logger
	req := httptest.NewRequest(http.MethodPost, "/api/v1/resources",
		strings.NewReader(`{"name":`))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	rec := httptest.NewRecorder()

	e.ServeHTTP(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400; body=%s", rec.Code, rec.Body.String())
	}
}
```

- `e.ServeHTTP` runs the same routing, middleware, binding, and error handler
  without opening a socket. Use it for 404/405 + `Allow`, CORS, CSRF, rate
  limits, auth, proxy trust, and static guards.
- Decode JSON with `json.NewDecoder(rec.Body).Decode(&got)` and assert fields;
  assert `Content-Type`, cache/security headers, and `Allow`. For handler tests
  use `e.NewContext(req, rec)` or `echotest`; assert returned error and response.

## echotest helpers

```go
// Partial: app handler/fakes/validatorAdapter; echotest starts a bare echo.New.
func TestCreateResourceHandler(t *testing.T) {
	c, rec := echotest.ContextConfig{
		Headers: map[string][]string{
			echo.HeaderContentType: {echo.MIMEApplicationJSON},
		},
		JSONBody: []byte(`{"name":"example","tags":["a"]}`),
	}.ToContextRecorder(t)
	c.Echo().Validator = validatorAdapter{v: validator.New()}

	h := &ResourceHandler{svc: &fakeResourceService{}}
	if err := h.Create(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201", rec.Code)
	}
}
```

- `echotest.ContextConfig` builds request/recorder; set `Headers`, `JSONBody`,
  `FormValues`, `QueryValues`, `PathValues`/`RouteInfo`, or `MultipartForm`.
  `ServeWithHandler(t, h)` runs one handler and returns the recorder.
- `echotest` skips routing/global/group middleware; pair with `ServeHTTP` when
  order or auth matters. Multipart tests should assert fields/files and call
  `RemoveAll` when parsing directly.

## Table tests and fakes

```go
// Partial: newTestServer is an app test helper.
func TestPathParamValidation(t *testing.T) {
	tests := []struct {
		name   string
		path   string
		status int
	}{
		{name: "valid", path: "/resources/42", status: http.StatusOK},
		{name: "bad id", path: "/resources/nope", status: http.StatusBadRequest},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			e := newTestServer(t)
			req := httptest.NewRequest(http.MethodGet, tc.path, nil)
			rec := httptest.NewRecorder()
			e.ServeHTTP(rec, req)
			if rec.Code != tc.status {
				t.Fatalf("status = %d, want %d", rec.Code, tc.status)
			}
		})
	}
}
```

- Use interfaces at service/repository boundaries and small fakes; assert the
  handler passes `c.Request().Context()` and request DTO values to the fake.
- Test error mapping separately: central handler maps status/envelope; 5xx
  hides detail while logs contain the cause (capture slog). Keep fixtures
  deterministic; no real network/DB unless integration-scoped; `t.Parallel`
  only with isolated state/files.

## Security and middleware tests

- **Order:** append markers/headers in middleware; assert order and that an
  inner handler never runs when auth/rate limit rejects.
- **CORS:** allowed preflight returns CORS headers and 204/200; disallowed
  origin gets no allow header; wildcard+credentials rejected by `ToMiddleware`
  error/constructor panic.
- **CSRF:** test `Sec-Fetch-Site` same-origin/cross-site, missing header/token
  lookup, cookie flags, and custom `ErrorHandler` nil -> empty 200.
- **Rate limit:** inject a small store/clock or assert 429 + identity; configure
  `IPExtractor` and verify spoofed `X-Forwarded-For` does not change buckets.
- **Proxy/scheme:** `httptest.NewRequest` sets untrusted `RemoteAddr`; set
  `req.RemoteAddr = "10.0.0.1:1234"` or configure `TrustIPRange` and assert
  `/`/`X-Forwarded-Proto` behavior; add a direct/untrusted test that headers are
  ignored. Use `LegacySchemeExtractor()` only to pin legacy behavior.
- **Static/path safety:** assert encoded separators/dot segments do not reach
  guarded files; test `middleware.Static` versus guarded `Echo.Static` boundary.

## Lifecycle and shutdown tests

```go
// Partial: newTestServer builds a fresh router.
func TestStartAndGracefulShutdown(t *testing.T) {
	e := newTestServer(t)
	ctx, cancel := context.WithCancel(t.Context())
	t.Cleanup(cancel)
	addr := make(chan string, 1)
	done := make(chan error, 1)
	cfg := echo.StartConfig{
		Address:          "127.0.0.1:0",
		GracefulTimeout:  time.Second,
		ListenerAddrFunc: func(a net.Addr) { addr <- a.String() },
	}
	go func() { done <- cfg.Start(ctx, e) }()

	var base string
	select {
	case base = <-addr:
	case err := <-done:
		t.Fatalf("start failed: %v", err)
	case <-time.After(2 * time.Second):
		cancel()
		t.Fatal("server did not start")
	}
	req, err := http.NewRequestWithContext(t.Context(),
		http.MethodGet, "http://"+base+"/healthz", nil)
	if err != nil {
		cancel()
		t.Fatal(err)
	}
	client := &http.Client{Timeout: 2 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		cancel()
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	cancel()
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("start returned %v", err)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("server did not shut down")
	}
}
```

- Use a client timeout, close bodies, and bound startup/shutdown waits with
  channels/timeouts; never sleep. Use `OnShutdownError` for drain failures and
  test cancellation/499/504 where documented.

## Verification commands and traps

```bash
gofmt -l .
go vet ./...
go build ./...
go test ./...
go test -race ./...
```

- A recorder may retain a HEAD body even though production `net/http` drops it;
  assert the handler writes no body for HEAD/204/304.
- `echotest` bypassing middleware is the most common false confidence: use
  `ServeHTTP` when auth/CORS/order matters.
- `httptest.NewRequest`'s default `RemoteAddr` is untrusted; set a private
  address for forwarded scheme tests. Never call `t.Fatal` in a goroutine; send
  errors on channels. Run `-race` for lifecycle/concurrency tests.

## Bad to good

| Do not write | Write |
| --- | --- |
| One shared package-level router mutated by tests | Fresh constructor per test |
| Only `echotest` handler test for auth/CORS changes | `ServeHTTP` full-stack test |
| Assert only status, not body/headers | Assert status, headers (`Allow`, CORS), decoded body |
| `time.Sleep` waiting for server start | `ListenerAddrFunc` channel + client timeout |
| Test forwarded headers with default `RemoteAddr` | Trusted private peer or explicit extractor test |
| Skip race tests around server shutdown/goroutines | `go test -race ./...` and channel-based lifecycle test |

## Checklist

- [ ] Fresh app/handler per test; small fakes satisfy interfaces.
- [ ] Route tests use `ServeHTTP`; handler helpers use `echotest` appropriately.
- [ ] 400/413/415, validation contract, 404/405/Allow, HEAD/204/304, and
      central error envelope tested.
- [ ] Middleware order, CORS/CSRF branches, rate identity, trusted proxy/scheme,
      and static safety tested.
- [ ] Lifecycle/shutdown test uses listener channel + cancellation, no sleeps.
- [ ] `gofmt`, `go vet`, `go build`, `go test`, `go test -race` observed and
      reported.

## Sources

- [Echo v5 testing guide](https://echo.labstack.com/guide/testing/)
- [Echo v5.5.0 source echotest](https://pkg.go.dev/github.com/labstack/echo/v5/echotest)
- [Echo v5 request scheme and trusted proxies](https://echo.labstack.com/guide/request-scheme/)
- [Echo v5 graceful shutdown cookbook](https://echo.labstack.com/cookbook/graceful-shutdown/)
- [Echo v5.5.0 source server.go](https://github.com/labstack/echo/blob/v5.5.0/server.go)
