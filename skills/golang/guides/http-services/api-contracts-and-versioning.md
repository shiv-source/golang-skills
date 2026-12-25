# HTTP API Contracts and Versioning

## Read this when

Choosing an HTTP API contract, versioning endpoints, deprecating fields,
returning Problem Details, or keeping generated clients and servers compatible.

**Version:** Go 1.27.x, standard library; OpenAPI/generator APIs belong in
future package skills.

## Hard rules

- Define one machine-readable contract (OpenAPI, protobuf, or a tested schema)
  and treat it as the source of truth for paths, status codes, headers,
  request/response bodies, and validation constraints.
- Version the compatibility boundary you actually change: media type, path
  prefix, or resource schema. Do not add `/v2` for a backward-compatible
  addition or silently change an existing field's meaning.
- Adding a field is not automatically compatible: old clients may reject it,
  unkeyed formats/logs may change, and enum values need documented handling.
  Define unknown-field/enum policy and test old/new clients.
- Return RFC 9457 Problem Details (or one documented error envelope) with a
  stable `type`/`code`; never leak internal errors, stack traces, or driver
  text.
- Deprecate with a timeline: announce, keep old behavior, add replacement
  headers/docs, monitor usage, then remove only after the support window.
- Generated clients/servers are artifacts: regenerate in CI, check drift, and
  never hand-edit generated files.

## Evolution rules

- Prefer additive, optional fields with useful zero values; distinguish
  explicitly absent from zero. Never reuse a removed field name for a new
  meaning.
- Avoid changing status codes, auth requirements, pagination defaults, or error
  shapes in place. Version or introduce a negotiation contract.
- Use stable identifiers and opaque cursors; document ordering, limits, and
  retry/idempotency semantics (`../http-operations/retries-and-pagination.md`).
- For content negotiation, define accepted `Accept`/media types and `406`
  behavior; do not silently return a different representation.
- Keep Problem Details `type` URIs/codes stable; include field errors only when
  client-safe and avoid revealing whether hidden resources exist.

## Contract tests

- Validate requests/responses against the schema in tests and CI; reject
  undocumented fields in strict internal APIs, tolerate them in public ones by
  policy.
- Run consumer-driven or golden compatibility tests for the previous release
  when changing a shared API.
- Test every documented status (success, validation, auth, conflict, rate limit,
  cancellation, timeout, server error) and headers (`Location`, `Retry-After`,
  `ETag`, `Content-Type`).
- Include generated-client compile tests and a diff check so schema drift is a
  failing CI step.

## Compatibility policy

- Public APIs need a real deprecation window; internal APIs can move faster but
  still need a contract for independently deployed services.
- Version documentation alongside examples; remove stale versions rather than
  keeping contradictory guides.
- Record migrations in the changelog and make the new behavior observable before
  turning off the old path.

## Checklist

- [ ] Contract is machine-readable, reviewed, and tested in CI.
- [ ] Versioning covers path/media/schema changes and deprecation timeline.
- [ ] Error shape/status codes are stable and client-safe.
- [ ] Unknown fields/enums have an explicit compatibility policy.
- [ ] Generated artifacts are regenerated and drift-tested.

## Related references

- Read `../api-design/api-design.md` for Go package API compatibility.
- Read `requests-and-responses.md` for bounded decoding and error mapping.

## Sources

- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [OpenAPI Specification](https://spec.openapis.org/oas/latest.html)
- [Google API Design Guide](https://cloud.google.com/apis/design)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
