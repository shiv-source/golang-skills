# Encoding, Compression, and Archives

## Read this when

Encoding base64, base32, hex, PEM, gob, or `encoding/binary`; compressing gzip, zlib, or flate; or creating and
extracting zip/tar archives from untrusted input. JSON, CSV, XML, and UUID are in `../data-json-io/data-json-io.md`;
paths, permissions, and atomic writes are in `../os-and-files/os-and-files.md`.

**Version:** Go 1.27.x. Go 1.27's `compress/flate` encoder changes compressed bytes in zip, gzip, zlib, and PNG;
re-baseline golden files (`../modern-go/go-1.27.md`).

## Hard rules

- Bound compressed input, decompressed output, entry count, headers, and total extracted bytes; read one byte past each
  limit and reject overflow (`../safety/bounds-and-limits.md`, `../security/trust-boundaries.md`).
- Validate entry names, types, and link targets before extraction; reject traversal, absolute/volume paths, and
  unexpected links, devices, or FIFOs. `archive/zip`/`archive/tar` flag non-local names only with
  `GODEBUG=zipinsecurepath=0`/`tarinsecurepath=0` (a future default), and tar skips link-target checks; confine writes
  with `os.Root` (`../os-and-files/paths-and-confinement.md`).
- Set explicit least-privilege modes; never restore archive setuid, setgid, sticky, or group/world-writable bits
  (`../os-and-files/file-io-and-atomicity.md`).
- Base64, base32, hex, PEM, and compression are not encryption or authentication (`../security/security.md`); gob is
  only for trusted Go-to-Go streams; never parse binary wire data with `NativeEndian` or `unsafe` casts.

## Compression

`compress/gzip` (RFC 1952) and `compress/zlib` (RFC 1950) add framing and checksums to raw `compress/flate` (RFC 1951);
`compress/bzip2` is decompression-only. Match the container the wire format specifies. Close writers (`gzip.Writer`,
`zlib.Writer`, `flate.Writer`) with an error check: `Close` writes the trailer; `Flush` does not.

```go
const maxCompressed, maxUncompressed = 8 << 20, 32 << 20

zr, err := gzip.NewReader(io.LimitReader(r, maxCompressed+1))
if err != nil {
	return fmt.Errorf("gzip: %w", err)
}
defer func() { _ = zr.Close() }()
out, err := io.ReadAll(io.LimitReader(zr, maxUncompressed+1))
if err != nil {
	return fmt.Errorf("decompress: %w", err)
}
if len(out) > maxUncompressed {
	return fmt.Errorf("decompressed data exceeds limit")
}
```

- Bound compressed bytes (`io.LimitReader`, `http.MaxBytesReader`) and decompressed bytes by length; never trust a
  header or compressed size as the decompressed bound.
- Gzip/zlib validate length and checksum only at `io.EOF`; treat bytes as tentative until the read ends cleanly. Raw
  flate has no checksum or original-size field.
- Go 1.27 flate output bytes differ; re-baseline compressed goldens and hashes (`../modern-go/go-1.27.md`).

## Zip and tar archives

- Zip is random-access: `zip.NewReader`/`zip.OpenReader` read a central directory; close every `zip.File.Open` reader.
  Tar is sequential: `tar.NewReader`/`Next`, then read exactly `Header.Size` bytes per regular file.
- Treat names, modes, sizes, and links as untrusted metadata; enforce per-entry and total caps because declared sizes
  are hints. Zip CRC-32 and tar header checksums detect corruption, not tampering; verify a trusted digest or signature
  (`../security/trust-boundaries.md`).

```go
for {
	h, err := tr.Next()
	if errors.Is(err, io.EOF) {
		break
	}
	if err != nil {
		return err
	}
	if !filepath.IsLocal(h.Name) || (h.Typeflag != tar.TypeReg && h.Typeflag != tar.TypeDir) {
		return fmt.Errorf("unsupported tar entry %q", h.Name)
	}
}
```

- Validate names/link targets and extract through `os.Root` (`MkdirAll`, `OpenFile`) so entries cannot pick an absolute
  destination or escape via symlink (`../os-and-files/paths-and-confinement.md`); allow links only with an explicit
  target check, never devices or FIFOs.
- Never restore archive mode bits; choose modes explicitly (`0o600` for private data) and reject setuid/setgid/sticky.
- Create archives with `tar.Writer.WriteHeader` or `zip.Writer.CreateHeader`, relative slash names, exact sizes, and
  checked `Close`. For reproducibility, sort entries and normalize timestamps, ownership, and modes; never archive
  secrets.

## Text encodings: base64, base32, hex, and PEM

- Match exact alphabet and padding: `base64.StdEncoding`/`RawStdEncoding` vs `URLEncoding`/`RawURLEncoding`;
  `base32.StdEncoding`/`HexEncoding` with `WithPadding(base32.NoPadding)` for unpadded; lowercase `hex` output.
- `base64.Encoding.Strict()` rejects non-zero trailing padding bits, but base64/base32 decoders ignore CR/LF; base32 has
  no `Strict` variant. Strip or reject insignificant characters when strict; bound input and `DecodedLen`.
- Decode errors can return partial bytes (`DecodeString`, `hex.DecodeString`); ignore the result when `err != nil`.
- PEM wraps base64 DER in `Block{Type, Headers, Bytes}`. `pem.Decode` returns the next block and remainder: loop, reject
  unexpected `Type`, and parse `Bytes` with `crypto/x509` or `encoding/asn1` decoders. Treat `Type` and headers as
  unauthenticated metadata; reject trailing `asn1.Unmarshal` bytes; never hand-roll parsers for untrusted certificates,
  keys, or schemas.
- Keep private keys in `0o600` files and out of logs/errors (`../security/security.md`). Legacy `crypto/x509` PEM
  encryption (`EncryptPEMBlock`/`DecryptPEMBlock`/`IsEncryptedPEMBlock`, RFC 1423) is deprecated and unauthenticated
  (`../modern-go/deprecated-apis.md`).

## Gob and binary encoding

- `encoding/gob` is a Go-to-Go stream, not a cross-language wire format. `gob.NewDecoder` performs only basic size
  sanity checks with non-configurable limits, so untrusted input can consume significant resources; accept gob only from
  trusted peers under a byte limit.
- Register concrete interface types with `gob.Register` at initialization; nil pointers are unsupported and recursive
  values problematic. Gob tolerates added/removed fields by name, but type changes and unregistered interface types
  break; it is not a versioned external schema.
- `encoding/binary` encodes fixed-size values and varints. Choose `BigEndian` for network order and `LittleEndian` where
  specified; never `NativeEndian` for wire data. `binary.Read`/`Write` follow Go field order (blank `_` fields are
  padding) and add no alignment; for untrusted headers use explicit `Uint32`/`Uint64` after a length check, and keep
  fields exported or `Read` panics.
- `binary.Uvarint` returns `n == 0` on a short buffer and `n < 0` on overflow; cap varint lengths and reject truncation.
  Use `io.ReadFull` for fixed headers and treat `io.ErrUnexpectedEOF` as malformed; never parse wire data with `unsafe`
  casts (`../safety/safety.md`).

## Specialist formats are out of scope

Specialist object, media, and index formats (`debug/*`, `image/*`, `index/*`, `container/*`, `plugin`) are outside this
guide. Use the standard-library package directly if it fits or select a maintained parser through
`../ecosystem-packages/ecosystem-packages.md`, under the same bounds and path rules.

## Checklist

- [ ] Compressed/decompressed sizes, entry counts, headers, and totals are bounded; overflow tested.
- [ ] Entry names, types, sizes, and link targets are validated; writes use `os.Root` with explicit modes.
- [ ] Writers closed with errors checked; readers read to clean EOF and closed.
- [ ] Base encodings match the contract; PEM blocks are type-checked and DER validated; secrets redacted.
- [ ] Gob only on trusted Go-to-Go streams; binary uses explicit endian, checked lengths, and no `unsafe`.
- [ ] Tests cover traversal, zip-bomb, truncation, bad checksums, malformed encodings, and overflow varints.

## Verify

```bash
go vet ./...
go test ./...
go test -race ./...
```

Add negative tests for traversal, oversized decompression, corrupt/truncated archives, bad checksums, malformed
base64/PEM, and overflow varints. Re-baseline compressed goldens after a Go 1.27 `compress/flate` change.

## Related references

- Read `../os-and-files/paths-and-confinement.md` for entry validation, filename rules, and `os.Root` confinement.
- Read `../safety/bounds-and-limits.md` for bounds, checked sizes, aliasing, and overflow rules.

## Sources

- [`archive/zip`](https://pkg.go.dev/archive/zip), [`archive/tar`](https://pkg.go.dev/archive/tar)
- [`compress/gzip`](https://pkg.go.dev/compress/gzip), [`compress/zlib`](https://pkg.go.dev/compress/zlib),
  [`compress/flate`](https://pkg.go.dev/compress/flate), [`compress/bzip2`](https://pkg.go.dev/compress/bzip2)
- [`encoding/base64`](https://pkg.go.dev/encoding/base64), [`encoding/base32`](https://pkg.go.dev/encoding/base32),
  [`encoding/hex`](https://pkg.go.dev/encoding/hex)
- [`encoding/pem`](https://pkg.go.dev/encoding/pem), [`encoding/asn1`](https://pkg.go.dev/encoding/asn1),
  [`encoding/gob`](https://pkg.go.dev/encoding/gob), [`encoding/binary`](https://pkg.go.dev/encoding/binary)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
