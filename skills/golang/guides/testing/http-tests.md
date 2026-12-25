# Testing: HTTP Test Mechanics

## Read this when

Using `net/http/httptest` mechanics: in-memory test servers, real listeners,
response recorders, test clients/TLS, request construction, or `synctest`
integration. For service handler contract matrices and binary smoke tests, read
`../http-services/server-testing.md`.

**Version:** Go 1.27.x. `httptest.NewTestServer` is Go 1.27;
`testing/synctest.Test`/`Wait` are stable in Go 1.25; `synctest.Sleep` is Go
1.27.

## Hard rules

- Use `httptest.NewTestServer(t, handler)` for an in-memory network suitable for
  `synctest`; `httptest.NewServer` for a real local listener;
  `httptest.NewRecorder` for handler unit tests.
- For `Client.Do`, build requests with
  `http.NewRequestWithContext(t.Context(), method, target, body)`; use
  `httptest.NewRequestWithContext` only for handler/recorder unit tests
  (`recorder.ServeHTTP(handler, req)`), since it creates an incoming server
  request. Avoid `Client.Get` in new tests.
- Use `server.Client()` rather than `http.DefaultClient`; Go 1.27
  `httptest.NewTestServer` + `server.Client()` serves both HTTP and HTTPS URLs
  through the in-memory network. Use `httptest.NewUnstartedServer`/`StartTLS`
  only when a real loopback TLS socket is required.
- Close response bodies, assert status/shape, and bound reads with
  `io.LimitReader`; check close errors when they matter.
- Do not use real network, external processes, or wall-clock sleeps inside
  `synctest`; keep test servers scoped per test and never share mutable server
  state across parallel subtests.

## HTTP test mechanics

- `httptest.NewTestServer(t, handler)` (1.27) creates a fake network for
  in-memory tests and `synctest`, and registers cleanup automatically;
  `httptest.NewServer`/`NewTLSServer` open real local listeners and require
  explicit `srv.Close()` in cleanup.
- `httptest.NewRecorder` captures a handler's response without a network.
- `server.Client()` carries the test server's transport/TLS configuration.
- Bound response reads and test oversized request bodies at the handler limit;
  handler-specific expectations live in `../http-services/server-testing.md`.
- Inside `synctest.Test`, use `httptest.NewTestServer` so fake timers and HTTP
  deadlines share one bubble; use a real listener outside the bubble when
  testing actual sockets/shutdown.

## Example

```go
func TestHealth(t *testing.T) {
	srv := httptest.NewTestServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("ok"))
	}))
	req, err := http.NewRequestWithContext(
		t.Context(), http.MethodGet, "http://example.com/healthz", nil,
	)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := srv.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusOK || string(body) != "ok" {
		t.Fatalf("status=%d body=%q", resp.StatusCode, body)
	}
}
```

## Checklist

- [ ] Test server type matches the goal (in-memory, real listener, recorder).
- [ ] Requests use context; response bodies close and reads are bounded.
- [ ] `server.Client()`/TLS config is used; no real network/processes or
      wall-clock sleeps in `synctest`.
- [ ] Test server/client state is isolated per test; cleanup closes listeners
      and bodies.
- [ ] Handler contract scenarios are tested via
      `../http-services/server-testing.md`.

## Verify

```bash
go vet ./...
go test -race ./...
```

## Related references

- Read `testing.md` for the hub to tables, fuzzing, synctest, and running.
- Read `../http-services/server-testing.md` for handler contract matrices,
  cancellation/limit cases, and binary smoke tests.

## Sources

- [`net/http/httptest`](https://pkg.go.dev/net/http/httptest)
- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [Go 1.27 release notes: `httptest.NewTestServer`, `synctest.Sleep`](https://go.dev/doc/go1.27)
