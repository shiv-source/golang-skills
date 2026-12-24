# HTTP Services: Server Testing

## Read this when

Adding HTTP handler tests, using `httptest.NewTestServer`/`httptest.Server`/
`httptest.ResponseRecorder`, testing cancellation or oversized bodies, or
combining `net/http` tests with `testing/synctest`.

**Version:** Go 1.27.x. `httptest.NewTestServer` and `testing/synctest.Sleep`
are Go 1.27; `testing/synctest.Test`/`Wait` are stable in Go 1.25.

## Hard rules

- Use `httptest.NewTestServer(t, handler)` for an in-memory network that works
  with `testing/synctest`; use `httptest.NewServer` for a real listener and
  `httptest.NewRecorder` for unit tests.
- Build requests with `http.NewRequestWithContext(t.Context(), ...)` and call
  `client.Do(req)`; avoid `Client.Get` in new tests so timeouts/cancellation are
  explicit.
- Table-test status, error body, headers, happy path, missing/oversized body,
  invalid JSON, and cancellation/timeout (`499`/`504`).
- Never use `time.Sleep` to wait for handlers/timers; use channels,
  `synctest.Wait`, or `synctest.Sleep`.
- Close response bodies and assert close errors when they matter; no real
  network, live clock, or shared test server across parallel tests.

## Test matrix

| Request case | What to assert |
| --- | --- |
| Happy path | Status, content type, response body/shape. |
| Invalid JSON/unknown/trailing field | 400 and stable error shape. |
| Oversized body | Rejected limit/status; body not fully buffered. |
| Missing required field | 400/422 per contract with stable error shape. |
| Canceled/deadline service | 499/504, no 500 or retry. |
| Cross-origin/CSRF-protected request | Rejected per configured policy. |

## In-memory server test

```go
func TestCreateOrder(t *testing.T) {
	srv := httptest.NewTestServer(t, http.HandlerFunc(createOrder))
	req, err := http.NewRequestWithContext(
		t.Context(), http.MethodPost, "http://example.com/orders", strings.NewReader(`{}`),
	)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := srv.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d", resp.StatusCode)
	}
}
```

- Use `httptest.NewTestServer` inside `synctest.Test` to control timers and
  deadlines in the same fake-clock bubble.
- Test handler behavior through a real request/response; reserve recorders for
  middleware/handler units that do not need a network.
- Test `server.Client()` with `http.NewRequestWithContext` to verify redirects,
  headers, and timeouts.

## Cancellation and limits

- Inject a fake service that returns `context.Canceled` or
  `context.DeadlineExceeded` and assert the handler's 499/504 mapping.
- Send a body one byte over the configured limit and assert the handler rejects
  it without reading unbounded data.
- Test malformed/trailing JSON and unknown fields to lock the wire contract.
- Add a smoke test against the built binary for start, bind, health, and
  shutdown; a unit test does not prove the process lifecycle.

## Checklist

- [ ] Test server type matches the goal (in-memory, real listener, recorder).
- [ ] Requests use context and bodies/response bodies close cleanly.
- [ ] Matrix covers success, invalid, oversized, and cancellation paths.
- [ ] Timers/goroutines use `synctest` or explicit synchronization.
- [ ] Built-binary smoke test covers startup, health, and shutdown.

## Verify

```bash
go vet ./...
go test -race ./...
```

Run a smoke request against the built binary; record status and shutdown output.

## Related references

- Read `http-services.md` for the hub to routing, middleware, and request rules.
- Read `../testing/testing.md` for table tests, fuzzing, synctest, and artifacts.

## Sources

- [`net/http/httptest`](https://pkg.go.dev/net/http/httptest)
- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.25 release notes: stable `testing/synctest`](https://go.dev/doc/go1.25)
