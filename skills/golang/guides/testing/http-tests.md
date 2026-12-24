# Testing: HTTP Tests

## Read this when

Testing `net/http` handlers, servers, clients, middleware, or in-memory HTTP
flows with `httptest` and `testing/synctest`.

**Version:** Go 1.27.x. `httptest.NewTestServer` is Go 1.27;
`testing/synctest.Test`/`Wait` are stable in Go 1.25; `synctest.Sleep` is Go
1.27.

## Hard rules

- Use `httptest.NewTestServer(t, handler)` for an in-memory network suitable for
  `synctest`; `httptest.NewServer` for a real local listener;
  `httptest.NewRecorder` for handler unit tests.
- Build requests with `httptest.NewRequestWithContext(t.Context(), method,
  target, body)` or `http.NewRequestWithContext`; avoid `Client.Get` in new
  tests so context/timeouts are explicit.
- Close response bodies, assert status and JSON shape, and bound reads with
  `io.LimitReader`; check close errors when they matter.
- Do not use real network, external processes, or wall-clock sleeps inside
  `synctest`; use `server.Client()` and controlled request/response flow.
- Keep test servers scoped per test; do not share mutable server state across
  parallel subtests.

## HTTP test mechanics

- `httptest.NewTestServer(t, handler)` (1.27) creates a fake network for
  in-memory tests and `synctest`.
- `httptest.NewServer` opens a real local listener; call `srv.Close()` in cleanup.
- `httptest.NewRecorder` captures a handler's response without a network.
- Use `server.Client()` rather than `http.DefaultClient`; it carries the test
  server's transport/TLS configuration. For HTTPS use `httptest.NewTLSServer`
  and the server client.
- Bound test response reads and test oversized request bodies at the handler
  limit; assert the handler's documented status/error shape.

## Example

```go
func TestHealth(t *testing.T) {
	srv := httptest.NewTestServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("ok"))
	}))
	req, err := httptest.NewRequestWithContext(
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

- Table-test status/body/headers across success, invalid input, oversized body,
  canceled context, and authorization failures.
- Use `synctest.Test` when the handler or middleware uses timers/context
  deadlines; use a real test server when testing actual listeners or shutdown.
- For handler-specific request/response matrices, read
  `../http-services/server-testing.md`.

## Checklist

- [ ] Test server type matches the goal (in-memory, real listener, recorder).
- [ ] Requests use context; response bodies close and reads are bounded.
- [ ] Table tests cover success, invalid input, limits, and cancellation.
- [ ] No real network/processes or wall-clock sleeps in `synctest`.
- [ ] Test server/client state is isolated per test.

## Verify

```bash
go vet ./...
go test -race ./...
```

## Related references

- Read `testing.md` for the hub to tables, fuzzing, synctest, and running.
- Read `../http-services/server-testing.md` for handler-specific HTTP test
  matrices and cancellation/limit cases.

## Sources

- [`net/http/httptest`](https://pkg.go.dev/net/http/httptest)
- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.27 release notes: `httptest.NewTestServer`, `synctest.Sleep`](https://go.dev/doc/go1.27)
