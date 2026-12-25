# HTTP Services: Server Testing

## Read this when

Testing HTTP service handlers against their contract: success/invalid/oversized
cases, error mapping, cancellation/timeout, shutdown, and binary smoke tests.
For `httptest` mechanics, TLS/test clients, and `synctest` setup, read
`../testing/http-tests.md`.

**Version:** Go 1.27.x. `httptest.NewTestServer` is Go 1.27;
`testing/synctest.Test`/`Wait` are stable in Go 1.25; `synctest.Sleep` is Go
1.27.

## Hard rules

- Table-test the handler contract: status, error body, headers, happy path,
  missing/oversized body, invalid JSON, unknown/trailing fields, and
  cancellation/timeout (499/504).
- Inject a fake service that returns `context.Canceled` or
  `context.DeadlineExceeded`; assert 499/504 mapping and that internal error
  details never reach the client.
- Send malformed, oversized, and unauthorized requests and assert rejection
  without unbounded body reads or leaked detail.
- Test cross-origin/CSRF rejection per configured policy; do not duplicate
  middleware logic in handlers.
- Add a built-binary smoke test for start, bind, health, and shutdown. A unit
  test does not prove the process lifecycle.
- Never use `time.Sleep`; use `synctest` for timers and ensure goroutines
  finish.

## Test matrix

| Request case                        | What to assert                                  |
| ----------------------------------- | ----------------------------------------------- |
| Happy path                          | Status, content type, response body/shape.      |
| Invalid JSON/unknown/trailing field | 400 and stable error shape.                     |
| Oversized body                      | Rejected limit/status; body not fully buffered. |
| Missing required field              | 400/422 per contract with stable error shape.   |
| Canceled/deadline service           | 499/504, no 500 or retry.                       |
| Cross-origin/CSRF-protected request | Rejected per configured policy.                 |

## Service contract tests

- Fake the service at a consumer-owned interface; return sentinel errors for
  not-found, conflict, validation, cancellation, and deadline cases.
- Assert status and stable JSON error shape for each error class; assert logs
  contain detail while response bodies stay generic.
- Test request limits at the handler boundary: one byte over `maxBytes`, invalid
  JSON, trailing JSON, unknown fields, and missing required fields.
- Use the `httptest.NewTestServer` patterns and examples in
  `../testing/http-tests.md`; keep service-test cases in a table so each failure
  is isolated.
- Cover server lifecycle separately with a built binary: start, health request,
  signal shutdown, bounded exit. Unit tests do not prove bind/shutdown behavior.

## Checklist

- [ ] Handler contract table covers success, invalid, oversized, and canceled
      requests.
- [ ] Error mapping asserts 400/499/504/500 boundaries and generic client text.
- [ ] Cross-origin/CSRF rejection is tested according to policy.
- [ ] Built-binary smoke test covers startup, health, and shutdown.
- [ ] No sleeps; goroutines/timers are cleaned up.

## Verify

```bash
go vet ./...
go test -race ./...
```

Run a smoke request against the built binary; record status and shutdown output.

## Related references

- Read `http-services.md` for the hub to routing, middleware, and request rules.
- Read `../testing/http-tests.md` for `httptest` mechanics, TLS, and `synctest`
  integration.

## Sources

- [`net/http`](https://pkg.go.dev/net/http)
- [`net/http/httptest`](https://pkg.go.dev/net/http/httptest)
- [Go 1.25 release notes: `CrossOriginProtection`](https://go.dev/doc/go1.25)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
