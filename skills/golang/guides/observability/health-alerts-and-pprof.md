# Health, Alerts, and pprof Separation

## Read this when

Implementing liveness/readiness/startup probes, draining before shutdown,
designing SLO burn alerts and runbooks, or exposing pprof safely on an internal
listener.

**Version:** Go 1.27.x. `net/http/pprof` handlers all require GET since Go 1.22;
`http.Server.Shutdown` and `PingContext` are standard-library mechanics.

## Hard rules

- Liveness (`/livez`) checks the process only; a dependency outage must not
  restart every replica. Readiness (`/readyz`) checks each critical dependency
  with a short timeout, caches briefly, and fails closed.
- Flip readiness to failing before `Shutdown`, drain, then exit; server
  mechanics are in `../http-services/routing-and-server.md`. Return `200` or
  `503` with no detail and `Cache-Control: no-store`; log the cause server-side.
- Use a startup probe for slow warm-up; for readiness dependency checks, a
  `PingContext` with a deadline is enough, never an expensive query or a write.
- Alert on what users feel: error rate, p95/p99 latency, saturation, and
  availability; CPU, GC, and a single 500 are dashboard signals.
- Tie thresholds to an SLO with a multi-window burn rate: fast burn pages, slow
  burn files a ticket; a round number without a user-impact model is guessing.
- Require `for:` and a rate over a window; every page is actionable, owned, and
  runbook-linked. Keep labels bounded (`service`, `slo`, `severity`), never a
  request ID or user, and test the alert path with a synthetic failure.
- `net/http/pprof` publishes heap, goroutine, and CPU internals: a public
  endpoint is an information leak and a denial-of-service surface. Run it on a
  separate listener bound to `127.0.0.1` or a private interface, behind network
  policy or auth; never the public mux.

## Health checks

- Liveness should answer whether the process is alive and able to make progress;
  it must not check databases, caches, or downstreams. A broken dependency
  should fail readiness and stop routing traffic, not restart every replica.
- Readiness checks each critical dependency with a short per-dependency timeout;
  return 200 only when all required checks pass, otherwise 503 with no detail.
  Log the failing dependency server-side without secrets.
- Cache readiness results briefly (for example a few hundred milliseconds) with
  a bounded/stale-while-revalidate behavior to avoid probe storms and thundering
  herds on the database; ensure readiness fails closed when the cache is cold.
- Use a startup probe for slow warm-up and do not fail liveness during warm-up.
  Ready only after migrations/warm-up complete.
- Before `Shutdown`, mark not-ready, allow load balancers to drain, then stop
  accepting and cancel in-flight work within a bounded grace period.
- Health handlers are unauthenticated on internal probe paths: no version/commit
  secrets, stack traces, dependency URLs, or credentials in responses.
- For readiness DB checks, a `PingContext` with a deadline is enough; do not run
  an expensive query or write in a probe. For queues/brokers, check connection
  health, not backlog depth.

## Alerting and SLOs

- Alert on user symptoms: error rate, p95/p99 latency, saturation, availability.
  CPU, GC, and a single 500 are dashboard signals. Tie thresholds to an SLO with
  a multi-window burn rate: fast burn pages, slow burn files a ticket; a round
  number without a user-impact model is guessing.
- Require `for:` and a rate over a window; every page is actionable, owned, and
  runbook-linked. Keep labels bounded (`service`, `slo`, `severity`), never a
  request ID or user, and test the alert path with a synthetic failure.
- Define error budgets and what happens when exhausted (feature freeze, rollback
  trigger); review SLOs after incidents and update thresholds from evidence.
- Alert on `absent()`/staleness for critical metrics where a dead exporter would
  otherwise hide an outage; avoid alerts that fire on every scrape blip.
- Keep runbooks current: symptom, likely causes, dashboards, commands, rollback,
  escalation, and owner.

## pprof isolation

- `net/http/pprof` publishes heap, goroutine, and CPU internals: a public
  endpoint is an information leak and a denial-of-service surface. Run it on a
  separate listener bound to `127.0.0.1` or a private interface, behind network
  policy or auth; never the public mux.
- Register pprof only on the internal mux; all pprof handlers require GET since
  Go 1.22. Do not expose `/debug/pprof` through the app's public router,
  ingress, or service mesh without explicit access control.
- Profile endpoints can be expensive: require auth/network policy, rate-limit or
  restrict who can call them, and avoid leaving CPU/trace profiles running for
  long durations. Commands are in `../troubleshooting/profiles-and-traces.md`.
- Do not log pprof URLs/query parameters with credentials; keep pprof on a
  different port and firewall/mTLS policy from the public listener.
- Test that the public mux returns 404 for `/debug/pprof*` and the internal
  listener is reachable only from the intended network/policy.

## Checklist

- [ ] Liveness checks the process only; readiness checks dependencies with
      bounded timeouts, brief caching, and fail-closed behavior.
- [ ] Readiness drains before shutdown; startup probe covers warm-up.
- [ ] Health responses reveal no details/secrets and use no-store headers.
- [ ] Alerts are symptom/SLO-based with `for:`/rate windows, owned,
      runbook-linked, bounded labels, and tested with synthetic failures.
- [ ] SLO burn/error-budget policy and runbooks are documented and reviewed.
- [ ] pprof is on an internal listener/mux behind auth/network policy, never the
      public router; public mux returns 404 for `/debug/pprof*`.

## Related references

- Read `../http-services/routing-and-server.md` for server timeouts, readiness
  during shutdown, and HTTP server construction.
- Read `../troubleshooting/profiles-and-traces.md` for profile/trace commands
  and evidence collection.

## Sources

- [Google SRE: monitoring](https://sre.google/sre-book/monitoring-distributed-systems/)
- [Google SRE: alerting on SLOs](https://sre.google/workbook/alerting-on-slos/)
- [`net/http/pprof`](https://pkg.go.dev/net/http/pprof)
- [`net/http.Server.Shutdown`](https://pkg.go.dev/net/http#Server.Shutdown)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
