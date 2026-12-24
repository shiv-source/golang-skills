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
  and central error mapping; use `echotest` for handler-focused tests without a
  router. `echotest` skips routing/global/group middleware, so use `ServeHTTP`
  for auth, CORS, middleware order, and 404 behavior.
- Assert public behavior: status, headers (including `Allow`, CORS, request ID),
  and decoded body; include negative/security cases, not just happy paths.
- Test cancellation/timeouts through context propagation; test lifecycle with a
  listener channel (`127.0.0.1:0`) and cancellation, never `time.Sleep`.
- Run `go vet`, `go test`, and `go test -race` when concurrency/goroutines are
  involved; report actual observed results.

## Full-stack handler tests with ServeHTTP

```go
func TestCreateOrderRejectsBadJSON(t *testing.T) {
	e := newTestServer(t) // fresh constructor with fake service/logger
	req := httptest.NewRequest(http.MethodPost, "/api/v1/orders",
		strings.NewReader(`{"customer":`))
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
func TestCreateOrderHandler(t *testing.T) {
	c, rec := echotest.ContextConfig{
		Headers: map[string][]string{
			echo.HeaderContentType: {echo.MIMEApplicationJSON},
		},
		JSONBody: []byte(`{"customer":"c-1","items":["a"]}`),
	}.ToContextRecorder(t)

	h := &OrderHandler{svc: fakeOrderService{}}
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
func TestPathParamValidation(t *testing.T) {
	tests := []struct {
		name   string
		path   string
		status int
	}{
		{name: "valid", path: "/orders/42", status: http.StatusOK},
		{name: "bad id", path: "/orders/nope", status: http.StatusBadRequest},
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
- Test error mapping separately: fake returns a domain error; central handler
  maps documented status/envelope; 5xx hides detail while logs contain the
  cause (capture slog with handler/buffer). Keep fixtures deterministic; no real
  network/DB unless scoped as integration. Use `t.Setenv`; `t.Parallel` only
  with isolated state/files.

## Security and middleware tests

- **Order:** append markers/headers in middleware; assert order and that an
  inner handler never runs when auth/rate limit rejects.
- **CORS:** allowed preflight returns CORS headers and 204/200; disallowed
  origin gets no allow header; wildcard+credentials rejected by `ToMiddleware`
  error/constructor panic.
- **CSRF:** unsafe request with `Sec-Fetch-Site: same-origin` passes; `cross-site`
  is rejected; absent header exercises token lookup; verify cookie flags and
  that a custom `ErrorHandler` returning nil produces documented empty 200.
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
func TestStartAndGracefulShutdown(t *testing.T) {
	e := newTestServer(t)
	ctx, cancel := context.WithCancel(context.Background())
	addr := make(chan string, 1)
	done := make(chan error, 1)
	cfg := echo.StartConfig{
		Address:          "127.0.0.1:0",
		GracefulTimeout:  time.Second,
		ListenerAddrFunc: func(a net.Addr) { addr <- a.String() },
	}
	go func() { done <- cfg.Start(ctx, e) }()

	req, _ := http.NewRequestWithContext(context.Background(),
		http.MethodGet, "http://"+<-addr+"/healthz", nil)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		cancel()
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	cancel()
	if err := <-done; err != nil {
		t.Fatalf("start returned %v", err)
	}
}
```

- Add a client timeout, close bodies, and cancel in cleanup on every failure
  path. Use `OnShutdownError`/channels for drain behavior if customized; never
  sleep for readiness. Test handler cancellation with `context.WithCancel` and
  assert prompt return/mapped 499/504 where documented.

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

- [ ] Fresh app/handler per test; fakes satisfy small interfaces.
- [ ] Route tests use `ServeHTTP`; handler helpers use `echotest` appropriately.
- [ ] 400/413/415, validation contract, 404/405/Allow, HEAD/204/304, and
      central error envelope tested.
- [ ] Middleware order, CORS, CSRF branches, rate identity, trusted proxy/scheme,
      and static path safety tested.
- [ ] Lifecycle/shutdown test uses listener channel + cancellation, no sleeps.
- [ ] `gofmt`, `go vet`, `go build`, `go test`, `go test -race` observed and
      reported.

## Sources

- [Echo v5 testing guide](https://echo.labstack.com/guide/testing/)
- [Echo v5.5.0 source echotest](https://pkg.go.dev/github.com/labstack/echo/v5/echotest)
- [Echo v5 request scheme and trusted proxies](https://echo.labstack.com/guide/request-scheme/)
- [Echo v5 graceful shutdown cookbook](https://echo.labstack.com/cookbook/graceful-shutdown/)
- [Echo v5.5.0 source server.go](https://github.com/labstack/echo/blob/v5.5.0/server.go)
