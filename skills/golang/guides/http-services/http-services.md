# HTTP Services

## Read this when

Building or reviewing a `net/http` service: routing, handlers, middleware,
request limits, shutdown, cross-origin protection, or handler tests.
Framework/package selection: `../ecosystem-packages/ecosystem-packages.md`;
outbound clients: `../http-operations/http-operations.md`; streaming:
`../streaming-and-realtime/streaming-and-realtime.md`.

**Version:** Go 1.27.x. `http.CrossOriginProtection` is Go 1.25+;
`http.Server.MaxHeaderValueCount`, HTTP/2 priority handling, and
`httptest.NewTestServer` are Go 1.27.

## Hard rules

- Use `http.NewServeMux()`, never `http.DefaultServeMux`.
- Never use `http.ListenAndServe`; build an `http.Server` with timeouts/header
  caps and `Serve` a listener.
- Bound request bodies with `http.MaxBytesReader` before decoding.
- Decode into a concrete request type, validate, then call the service; never
  `map[string]any`. Reject trailing JSON and map cancellation before 500.
- Return one stable JSON error shape; log detail, never expose it.
- Shut down from a signal context with `Shutdown` and a bounded timeout.
- TLS/PQC and header policy: `../security/security.md`.

## Route this topic

| Task or need                                                                   | Read                                                               |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| ServeMux patterns, server timeouts/header caps, graceful shutdown              | [routing-and-server.md](routing-and-server.md)                     |
| Middleware order, request IDs, cross-origin protection, logging/redaction      | [middleware.md](middleware.md)                                     |
| Request limits/decoding/validation, error mapping, responses, Bad/Good         | [requests-and-responses.md](requests-and-responses.md)             |
| Handler contract tests: success/error/size/cancellation matrix, shutdown/smoke | [server-testing.md](server-testing.md)                             |
| Server-rendered HTML, escaping, forms, CSP                                     | [templates-and-forms.md](templates-and-forms.md)                   |
| Multipart uploads, temp files, content sniffing, safe downloads                | [uploads.md](uploads.md)                                           |
| HTTP API contracts, versioning, Problem Details, OpenAPI                       | [api-contracts-and-versioning.md](api-contracts-and-versioning.md) |

Load the hub plus one leaf; add a second leaf only for a cross-layer review.

## Related references

- Read `../security/security.md` for TLS/PQC, headers, and trust-boundary rules.
- Read `../streaming-and-realtime/streaming-and-realtime.md` for SSE, WebSocket,
  flushing, and backpressure.

## Sources

- [`net/http`](https://pkg.go.dev/net/http)
- [`net/http/httptest`](https://pkg.go.dev/net/http/httptest)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Go 1.25 release notes: `CrossOriginProtection`](https://go.dev/doc/go1.25)
