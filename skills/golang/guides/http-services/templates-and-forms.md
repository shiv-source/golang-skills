# Templates and Forms

## Read this when

Rendering server-side HTML with `html/template`, handling HTML forms, or
preventing XSS/CSP problems in a Go HTTP service.

**Version:** Go 1.27.x; `html/template` contextual escaping and `embed` are
standard library. Echo-specific rendering is in `golang-echo`.

## Hard rules

- Use `html/template`, never `text/template`, for HTML. Parse and validate
  templates at startup or build time; never parse a user-provided filename in a
  handler.
- Escape data contextually. Never cast request input to `template.HTML`,
  `template.JS`, `template.URL`, or `template.CSS`; sanitize rich HTML with an
  allowlist sanitizer and a separate policy.
- Use `embed` or a fixed template map for built-in templates, and isolate
  tenant/theme templates so one can never select another's file.
- Form mutations are POST/PUT/PATCH with CSRF protection, bounded bodies, and
  server-side validation; do not trust hidden fields or client-side checks.
- Write rendered output to a buffer before committing headers. A template
  execution error must not leave half a page committed.
- Set CSP and other security headers centrally; do not rely on escaping alone
  for script injection prevention.

## Rendering safely

```go
func renderPage(w http.ResponseWriter, t *template.Template, data PageData) error {
	var buf bytes.Buffer
	if err := t.Execute(&buf, data); err != nil {
		return fmt.Errorf("render page: %w", err)
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, err := buf.WriteTo(w)
	return err
}
```

- Precompile the template set once and clone per request only if needed;
  `html/template` templates are safe for concurrent execution after parsing.
- Keep presentation helpers free of side effects. A helper that returns
  `template.HTML` must justify its trust boundary and have tests.
- Render user-visible errors without echoing raw input. Log template errors with
  the template name and request ID, not the data payload.
- For Markdown-to-HTML, sanitize the resulting HTML; Markdown is not a
  sanitizer. Treat raw HTML disabled by default unless explicitly allowed.

## Forms and uploads

- Parse forms with a bounded body (`http.MaxBytesReader`); use
  `ParseForm`/`ParseMultipartForm` only after validating `Content-Type` and
  size. For large uploads, stream with `MultipartReader` (`uploads.md`).
- Validate field presence vs zero value, types, lengths, enums, and cross-field
  rules on the server; re-render with safe error messages and retained
  non-secret values.
- Include a CSRF token in state-changing forms and verify it before any mutation
  (`../auth-and-sessions/sessions-and-csrf.md`).
- Use `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, and
  frame-ancestors policy deliberately; test with browser CSP violations.
- Avoid reflecting query parameters into HTML attributes/URLs without contextual
  escaping and validation.

## Checklist

- [ ] Templates are precompiled/fixed-name and rendered with `html/template`.
- [ ] No untrusted input reaches trusted-type casts or sanitizer bypasses.
- [ ] Render errors are handled before headers are committed.
- [ ] Forms are bounded, CSRF-protected, and validated server-side.
- [ ] CSP/security headers and error rendering are tested.

## Related references

- Read `../security/trust-boundaries.md` for XSS, headers, and input validation.
- Read `requests-and-responses.md` for bounded request decoding and errors.

## Sources

- [`html/template`](https://pkg.go.dev/html/template)
- [`embed`](https://pkg.go.dev/embed)
- [OWASP XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)
- [MDN: Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP)
