# Streaming HTTP

## Read this when

Writing chunked responses, streaming uploads or downloads, flushing at event boundaries, full-duplex HTTP, compression
interaction, `ErrAbortHandler`, or graceful shutdown of long-lived streams.

**Version:** Go 1.27.x. `http.ResponseController` provides `Flush`, `Hijack`, `SetReadDeadline`, `SetWriteDeadline`, and
`EnableFullDuplex`; check method support/errors per connection and server.

## Hard rules

- Use `http.NewResponseController(w)` for flush, hijack, read/write deadlines, and full duplex; check every returned
  error. It unwraps wrapper types instead of requiring `http.Flusher` type assertions. Do not use it after `ServeHTTP`
  returns.
- Flush at natural event boundaries, not after every byte; excessive flushes hurt throughput. Check the flush error and
  stop producing on failure.
- Set explicit per-request read/write deadlines for long-lived streams. A server `ReadTimeout`/`WriteTimeout` can kill
  streaming responses; use per-connection deadlines where appropriate and keep `ReadHeaderTimeout`/`IdleTimeout`
  bounded.
- Bound request bodies with `http.MaxBytesReader` and stream-parse large uploads incrementally with limits; never
  `io.ReadAll` an unbounded upload.
- On cancellation stop producers; do not write a normal error response after headers are sent. To abort a handler
  mid-response, panic with the sentinel `http.ErrAbortHandler` (it suppresses stack-trace logging); otherwise return.
- Compression can buffer streams; disable gzip for streaming routes or flush explicitly, and test with the deployment
  proxy.
- On shutdown, stop accepting connections, cancel streams via an application-owned shutdown signal (for example
  `RegisterOnShutdown`), wait with a bounded deadline, then call `Server.Close()` to force-close remaining connections.
  `Server.Shutdown` does not cancel active stream request contexts, and neither `Shutdown` nor `Close` waits for or
  closes hijacked connections; track and close those separately. Do not block forever on a live stream.

## Response streaming control

```go
func stream(w http.ResponseWriter, r *http.Request) {
	rc := http.NewResponseController(w)
	w.Header().Set("Content-Type", "application/octet-stream")
	w.WriteHeader(http.StatusOK)
	if err := rc.Flush(); err != nil {
		return
	}
	for chunk := range chunks(r.Context()) {
		if err := rc.SetWriteDeadline(time.Now().Add(writeTimeout)); err != nil {
			return
		}
		if _, err := w.Write(chunk); err != nil {
			return
		}
		if err := rc.Flush(); err != nil {
			return
		}
	}
}
```

- `Flush` sends buffered response data to the client; on a handler with no explicit flush, response buffering may delay
  delivery.
- `EnableFullDuplex` lets HTTP/1 handlers interleave request-body reads with response writes; HTTP/2 already allows
  this. Check its error and test your server/proxy, because not every deployment path supports full duplex.
- Write deadlines apply to the connection; refresh before each write/chunk and reset carefully. `SetDeadline` sets both
  read and write aspects where using the raw connection via `Hijack`.
- After `Hijack`, the handler owns the connection lifecycle and must close it; prefer streaming responses when HTTP
  semantics suffice.

## Streaming requests and uploads

- Wrap with `http.MaxBytesReader` before reading; stream multipart/file uploads to a bounded temp file or parser, and
  delete temporary files on every path.
- Do not use `ReadAll` for uploaded files or untrusted request streams; enforce both per-item and total limits.
- For long-running request/response conversations, read incrementally and handle client disconnects/cancel by stopping
  upstream work; avoid holding a server goroutine per stream beyond bounded limits.
- Do not write response headers before validation is complete unless the protocol requires an immediate streaming
  status; after headers, errors can only abort/close the stream.
- Keep request parsing and response writing separate so a validation failure can still return a structured error before
  the stream starts.

## Shutdown, proxies, and tests

- Graceful shutdown: flip readiness to fail, signal stream cancellation through an application-owned shutdown
  signal/`RegisterOnShutdown` (server `Shutdown` does not cancel request contexts), wait within a bounded timeout, then
  call `Server.Close()` on timeout/error; streams must observe cancellation and hijacked connections need separate
  tracking/closing.
- Reverse proxies/LBs can buffer or time out long streams; configure idle timeouts and buffering explicitly and test
  with a proxy if deployed behind one.
- Test with `httptest.NewServer`/`httptest.NewTestServer`, `synctest` for timer/heartbeat behavior, cancellation, slow
  consumers, size limits, and aborted responses; assert no goroutine leaks and run `go test -race ./...`.
- Measure connection counts, bytes, flush latency, and error rates; see `../observability/observability.md`.

## Checklist

- [ ] `ResponseController` handles flush/hijack/deadlines/full duplex with checked errors; no `http.Flusher` assertions.
- [ ] Request bodies and uploads are bounded and streamed incrementally; temp files are cleaned up.
- [ ] Headers are not written before validation; post-header errors abort/close rather than writing an error body.
- [ ] Compression and proxies are configured/tested not to buffer streams; shutdown signals stream cancellation, waits
      with a bounded deadline, then force-closes with `Server.Close()` if needed.
- [ ] Deadlines are refreshed per write; long streams cannot hang forever.
- [ ] Tests cover cancellation, slow consumers, limits, shutdown, and leaks.

## Related references

- Read `../http-services/routing-and-server.md` for server timeouts and graceful-shutdown mechanics.
- Read `reconnect-and-tests.md` for streaming test strategy, proxy assumptions, and leak checks.

## Sources

- [`net/http.ResponseController`](https://pkg.go.dev/net/http#ResponseController)
- [`net/http.ErrAbortHandler`](https://pkg.go.dev/net/http#ErrAbortHandler)
- [`net/http`](https://pkg.go.dev/net/http)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
