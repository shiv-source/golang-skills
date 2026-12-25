# Webhooks

## Read this when

Receiving third-party webhooks, sending signed callbacks, rotating webhook
secrets, or handling retries, replays, and delivery order.

**Version:** Go 1.27.x, standard library concepts; provider SDKs belong in their
own `skills/golang-<package>/` skills.

## Hard rules

- Read the raw request body once before parsing; verify the provider signature
  over the exact bytes, using constant-time comparison and a timestamp
  tolerance.
- Reject stale or replayed deliveries by event ID/timestamp; persist the event
  ID after durable enqueueing so retries are idempotent.
- Acknowledge quickly and process asynchronously. Do not hold the provider
  request open for business work; enqueue durably before returning `2xx`.
- Bound body size, header count, and processing time. Validate content type,
  signature algorithm, and event type; unknown events are accepted/ignored only
  by explicit policy.
- Never trust a webhook payload as proof of a user action beyond the signed
  event contract. Look up tenant/resource authorization from your own state.
- Outbound webhooks are signed per delivery with a rotated secret, have a
  bounded retry policy, and record delivery attempts for operators.

## Inbound delivery

```go
func handleWebhook(w http.ResponseWriter, r *http.Request, wh WebhookVerifier) {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	body, err := io.ReadAll(r.Body)
	if err != nil {
		http.Error(w, "invalid request", http.StatusBadRequest)
		return
	}
	if !wh.Verify(r.Header, body, time.Now()) {
		http.Error(w, "invalid signature", http.StatusUnauthorized)
		return
	}
	if err := wh.EnqueueDurably(r.Context(), r.Header.Get("X-Event-ID"), body); err != nil {
		http.Error(w, "try again", http.StatusServiceUnavailable)
		return
	}
	w.WriteHeader(http.StatusAccepted)
}
```

- `WebhookVerifier` is an app-owned boundary; verification checks signature,
  timestamp tolerance, algorithm allowlist, and constant-time comparison.
- Read raw bytes before any JSON decode. If parsing first, reserialization can
  change whitespace and break the signature.
- Return `401` for invalid signatures, `400` for malformed requests, and
  `5xx`/`503` only when the sender should retry. Do not leak validation details
  that help forgery.
- Put the enqueue implementation in `../background-jobs/jobs-and-queues.md`; the
  HTTP handler must not do the full job inline.

## Outbound delivery

- Sign canonical event ID, timestamp, and raw body; include key ID to support
  rotation. Document the exact canonicalization.
- Retry transient failures with bounded backoff and jitter; stop on permanent
  `4xx` responses except documented provider behavior. Use a DLQ after the
  attempt budget.
- Give each delivery a stable event/delivery ID and let consumers dedupe; do not
  promise ordered delivery unless the receiver implements it.
- Protect the destination URL from SSRF: allowlist schemes/hosts, resolve and
  validate addresses at dial time, and recheck redirects. See
  `../security/trust-boundaries.md`.
- Keep secrets out of URLs, logs, and error bodies; redact headers and signature
  values. Rotate with overlap and verify both old and new keys for a bounded
  window.

## Verification

- Test valid/invalid signatures, tampered bytes, timestamp skew, replay,
  oversized bodies, duplicate delivery, enqueue failure, retry exhaustion, and
  secret rotation.
- Test the receiver’s `2xx` only after durable enqueue; a queue outage must
  return a retryable response without partial state.
- Alert on signature failures, delivery failures, DLQ depth, and oldest pending
  delivery.

## Checklist

- [ ] Raw-body signature verification uses constant-time comparison and a
      timestamp tolerance.
- [ ] Event IDs dedupe replays and are durable before acknowledgement.
- [ ] Processing is asynchronous with bounded body/time limits.
- [ ] Secrets rotate with overlap and never appear in logs/URLs.
- [ ] Outbound URLs are SSRF-checked and retries/DLQ are observable.

## Related references

- Read `../background-jobs/jobs-and-queues.md` for durable enqueueing and
  retries.
- Read `../security/trust-boundaries.md` for SSRF, secret, and input rules.

## Sources

- [Standard Webhooks specification](https://www.standardwebhooks.com/)
- [GitHub webhook security](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries)
- [RFC 2104: HMAC](https://www.rfc-editor.org/rfc/rfc2104)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
