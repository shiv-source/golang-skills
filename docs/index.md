---
title: "Documentation index"
kind: overview
status: stable
createdAt: 2026-12-24
updatedAt: 2026-12-25
tags:
  - overview
  - index
description: "Index of the golang-skill design records that support the root README."
depends_on: []
---

# Documentation index

## Product overview

The [root README](../README.md) is the entry point: positioning, skill catalog,
supported versions, installation, usage, documentation, and license. Read the
skill's design record before changing its behavior.

## Repository documents

| Document | Purpose |
| --- | --- |
| [README](../README.md) | Product overview, skill catalog, install, usage, documentation |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Contribution workflow, skill conventions, and verification |
| [AGENTS.md](../AGENTS.md) | Contributor and agent instructions, verification rules, Git workflow |
| [SECURITY.md](../SECURITY.md) | Trust model and vulnerability reporting |
| [LICENSE](../LICENSE) | Apache License 2.0 |
| [NOTICE](../NOTICE) | Copyright attribution |

## Documents

| # | Document | Status | Summary |
| --- | --- | --- | --- |
| 1 | [golang skill design](design/golang-skill.md) | superseded | Version-aware Go 1.27 skill with combined topic references; superseded by the v2 dedicated-reference design. |
| 2 | [golang skill v2 design](design/golang-skill-v2.md) | superseded | 22 dedicated Go 1.27 references, `cobra/` and `echo/` library trees, a six-file package catalog, one-concern routing, token budgets, and official sources; superseded by the v3 modernization design. |
| 3 | [Echo v5 library tree design](design/echo-skill-tree.md) | superseded | Splits the 8,983-character Echo reference into a routed index and five v5-only topic files covering routing, requests, responses and errors, middleware, and operations. |
| 4 | [Split Echo and Cobra into dedicated Go skills](design/split-library-skills.md) | superseded | Moves the Echo v5 tree and Cobra reference into self-contained `golang-echo` and `golang-cobra` skills with reliable trigger descriptions and a Go baseline copy. |
| 5 | [Cobra skill v2: verified, flat, lazy-loaded CLI guidance](design/cobra-skill-v2.md) | implemented | Rewrites `golang-cobra` with five flat lazy-loaded references for architecture, flags/Viper, completion/docs, testing, and CLI UX; requires the companion `golang` skill. |
| 6 | [Echo skill v2: verified, flat, Echo-only v5.5.x guidance](design/echo-skill-v2.md) | implemented | Rewrites `golang-echo` with thirteen flat Echo-only references for architecture, routing, requests, responses/errors, JSON response envelopes and pagination, templates, cookies, middleware, redirects, Auto TLS, Gzip, operations, and testing, each with related-reference links and generic bad/good examples; requires the companion `golang` skill. |
| 7 | [golang skill v3: Go 1.27.x modernization](design/golang-skill-v3.md) | implemented | 33 top-level references, five `modernize/` tree topics, and six catalog files; adds a `modern-go.md` modernization router, `interfaces`, naming, architecture, API design, performance, auth/sessions, OS/files, networking, streaming/realtime, golangci-lint guidance, and a compact `popular-libraries` catalog router; rewrites guidance for Go 1.27.x, version-by-version modernization, deprecated APIs, JSON v2, PQC/FIPS/TLS, HTTP/1 auto-drain, `go fix`, `goroutineleak`, `os.Root`, targeted paired bad/good examples for high-impact topics, related references, and refreshed catalogs. |

## Maintaining these docs

Design records explain decisions. Update the owning record when behavior
changes, and update this index when a document is added, moved, or retired.
Follow [AGENTS.md](../AGENTS.md) for the full documentation and verification
rules.
