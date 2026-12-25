# HTTP Services: Requests and Responses

## Read this when

Decoding and validating request bodies, rejecting trailing JSON, mapping
errors/cancellations, writing JSON responses, or handing a response to a
streaming handler.

**Version:** Go 1.27.x. `encoding/json/v2` and `jsontext` are Go 1.27;
`http.MaxBytesReader` is standard-library; `http.ResponseController` is Go
1.20+.

## Hard rules

- Bound every request body with `http.MaxBytesReader` before decoding; reject
  oversized or malformed input with a stable error shape.
- Decode into a concrete DTO, never `map[string]any`; reject unknown fields when
  strict and reject trailing JSON when one object is required.
- Validate before calling the service. Return one stable JSON error shape; log
  detail, never expose internal error text.
- Map `context.Canceled` to 499 and `context.DeadlineExceeded` to 504 before the
  generic 500.
- Set `Content-Type` before writing; check write/flush errors; never write a
  normal error response after headers are sent.

## Requests and responses

```go
// 499: not in net/http; the client went away.
const statusClientClosedRequest = 499

func createOrder(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)

	var req CreateOrderRequest
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	if err := dec.Decode(&struct{}{}); err != io.EOF {
		writeError(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request")
		return
	}

	order, err := service.Create(r.Context(), req)
	if err != nil {
		switch {
		case errors.Is(err, context.Canceled):
			writeError(w, statusClientClosedRequest, "request canceled")
		case errors.Is(err, context.DeadlineExceeded):
			writeError(w, http.StatusGatewayTimeout, "request timed out")
		default:
			writeError(w, http.StatusInternalServerError, "internal error")
		}
		return
	}
	writeJSON(w, http.StatusCreated, order)
}
```

- The second decode must return `io.EOF`; any other result means extra JSON or
  malformed input. Do not echo decoder error strings to clients.
- Bound the body with `http.MaxBytesReader` (`../security/security.md`);
  validate before calling the service; return a stable JSON error shape and set
  `Content-Type` before writing.
- Use `http.NewResponseController(w).Flush()` for streaming and check its error
  instead of asserting `http.Flusher`. The server closes the request body;
  clients close response bodies.
- Example uses v1; new code prefers `encoding/json/v2` with strict options where
  fitting (`../data-json-io/data-json-io.md`).

## Error mapping

| Condition                                    | Status                  | Response rule                                   |
| -------------------------------------------- | ----------------------- | ----------------------------------------------- |
| Malformed/oversized JSON, validation failure | 400 (or documented 413) | Stable machine-readable error; generic message. |
| `context.Canceled`                           | 499                     | No retry; stop work.                            |
| `context.DeadlineExceeded`                   | 504                     | Retry only by client policy.                    |
| Unexpected service/storage failure           | 500                     | Log details server-side; generic body.          |

## Bad to good

```go
// Partial: CreateOrderRequest, service, writeError, and writeJSON are app-owned.
// Bad: no body limit, unchecked decode, no validation, and leaked error text.
func createOrder(w http.ResponseWriter, r *http.Request) {
	var req CreateOrderRequest
	_ = json.NewDecoder(r.Body).Decode(&req)
	if err := service.Create(r.Context(), req); err != nil {
		http.Error(w, err.Error(), 500)
	}
}
```

```go
// Partial: CreateOrderRequest, service, writeError, and writeJSON are app-owned.
// Good: bound, validate, map errors, and write the response once.
func createOrder(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	var req CreateOrderRequest
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request")
		return
	}
	if err := dec.Decode(&struct{}{}); err != io.EOF {
		writeError(w, http.StatusBadRequest, "invalid request")
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request")
		return
	}
	order, err := service.Create(r.Context(), req)
	if err != nil {
		switch {
		case errors.Is(err, context.Canceled):
			writeError(w, statusClientClosedRequest, "request canceled")
		case errors.Is(err, context.DeadlineExceeded):
			writeError(w, http.StatusGatewayTimeout, "request timed out")
		default:
			writeError(w, http.StatusInternalServerError, "internal error")
		}
		return
	}
	writeJSON(w, http.StatusCreated, order)
}
```

## Checklist

- [ ] Body is bounded and decoded into a concrete DTO; trailing JSON rejected.
- [ ] Validation runs before service calls; no unknown fields on strict APIs.
- [ ] Error shape is stable; cancellation/timeout map to 499/504, never 500.
- [ ] `Content-Type`, status, and response body are written once; write errors
      are handled.
- [ ] JSON v1/v2 choice and wire contract are tested.

## Verify

```bash
go vet ./...
go test ./...
go test -race ./...
```

## Related references

- Read `routing-and-server.md` for the configured server and shutdown wiring.
- Read `../errors/errors.md` for wrapping errors and mapping
  cancellation/timeouts.

## Sources

- [`net/http`](https://pkg.go.dev/net/http)
- [A new Go API for JSON](https://go.dev/blog/jsonv2)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.22 routing enhancements](https://go.dev/blog/routing-enhancements)
