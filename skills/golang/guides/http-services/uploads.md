# File Uploads and Downloads

## Read this when

Handling multipart uploads, storing user files, streaming downloads, or
preventing upload bombs and path traversal.

**Version:** Go 1.27.x; `mime/multipart`, `os.Root`, and `io.LimitReader` are
standard library.

## Hard rules

- Bound the whole request with `http.MaxBytesReader` before multipart parsing,
  and separately cap each file and the number of parts. Never call `FormFile` or
  `ReadAll` on an unbounded stream.
- Choose bounded memory parsing only for small forms; stream large files with
  `MultipartReader` and copy to a confined temp location with a byte limit.
- Never use the client filename as a path. Generate a server-side ID, store
  under `os.Root`, and keep only sanitized display metadata separately.
- Sniff/validate content from actual bytes, not `Content-Type` or extension, and
  enforce the allowed types before decryption/decoding/rendering.
- Treat archives and images as untrusted: cap decompressed size/ratio, entry
  count, dimensions, and nesting; reject zip bombs and parser amplification.
- Delete temp files on every path and return a safe error; do not expose local
  paths or underlying parser details.

## Multipart flow

```go
func upload(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 16<<20)
	mr, err := r.MultipartReader()
	if err != nil {
		http.Error(w, "invalid upload", http.StatusBadRequest)
		return
	}
	for {
		part, err := mr.NextPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			http.Error(w, "invalid upload", http.StatusBadRequest)
			return
		}
		if part.FormName() != "file" {
			part.Close()
			continue
		}
		if err := storePart(r.Context(), part); err != nil {
			part.Close()
			http.Error(w, "invalid upload", http.StatusBadRequest)
			return
		}
		part.Close()
	}
	w.WriteHeader(http.StatusCreated)
}
```

- `storePart` must enforce a per-file limit, validate magic bytes, and close the
  part; never trust `part.FileName()` for the destination.
- `ParseMultipartForm` has a memory threshold and spills to temp files; set it
  explicitly and still bound the total request. Use `MultipartReader` for large
  files or many parts.
- Store temporary files in a per-request directory or a root-confined path; use
  `os.CreateTemp` and remove on failure and at shutdown.
- If uploads are stored in object storage, return a presigned/streamed URL only
  after authorization; never expose bucket credentials or internal keys.

## Downloads

- Authorize the resource and tenant before opening/streaming; do not rely on an
  unguessable filename as authorization.
- Stream with `io.Copy` and set `Content-Type`, `Content-Length` when known, and
  a safe `Content-Disposition` using an RFC 5987 filename encoding.
- Set a download timeout/size policy at the proxy/server; do not buffer a large
  file in memory to compute a hash unless required and bounded.
- For user-provided HTML/SVG downloads, use `Content-Disposition: attachment`
  and a restrictive `Content-Type`; never render them inline on your origin.

## Verification

- Test oversized total/file, too many parts, missing file, wrong magic bytes,
  crafted/zip-bomb archive, traversal filename, client disconnect, and temp
  cleanup.
- Test authorization on download, `Content-Disposition` encoding, and that
  uploads cannot overwrite each other or escape the root.
- Run fuzz tests for the multipart/archive parsing boundary and `-race` for
  concurrent uploads.

## Checklist

- [ ] Whole request and per-file/part limits are enforced before parsing.
- [ ] Destination paths are server-generated and root-confined.
- [ ] Magic bytes/type and archive decompression bounds are verified.
- [ ] Temp files clean up on every path.
- [ ] Downloads authorize first and stream safely.

## Related references

- Read `../streaming-and-realtime/streaming-http.md` for upload streaming and
  limits.
- Read `../security/trust-boundaries.md` for path, content, and parser safety.

## Sources

- [`mime/multipart`](https://pkg.go.dev/mime/multipart)
- [`http.MaxBytesReader`](https://pkg.go.dev/net/http#MaxBytesReader)
- [`os.Root`](https://pkg.go.dev/os#Root)
- [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
