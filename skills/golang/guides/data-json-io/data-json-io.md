# Data, JSON, and I/O

## Read this when

Handling JSON, UUIDs, streaming decoders, or untrusted input. Files, paths, and process execution are in
`../os-and-files/os-and-files.md`; SQL, transactions, pools, migrations, and database drivers are in
`../database/database.md`. Compression, archives, and byte encodings (base64, base32, hex, PEM, gob, binary) are in
`../encoding-and-archives/encoding-and-archives.md`.

**Version:** Go 1.27.x. `encoding/json/v2`, `encoding/json/jsontext`, and `uuid` are Go 1.27 APIs.

## Hard rules

- Bound every read from an untrusted source with `io.LimitReader` or `http.MaxBytesReader`, one byte over the limit so
  overflow is an error.
- JSON: keep existing v1 code on `encoding/json` until tested migration; for new Go 1.27 code, prefer `encoding/json/v2`
  when its stricter defaults, options, or `jsontext` streaming fit. Decode into a concrete struct; use `json.Decoder`
  for a stream, and `DisallowUnknownFields` (v1) or `RejectUnknownMembers` (v2) when the API contract is strict.
- Never rely on duplicate object names: v1 keeps the last value; v2 rejects the document. v2 also rejects invalid UTF-8,
  matches field names case-sensitively, and marshals nil slices/maps as `[]`/`{}` instead of `null`.
- Close what you open, keep secrets out of logs and error messages, and route file/path work through
  `../os-and-files/os-and-files.md` and `../security/security.md`.

## I/O

- Accept `io.Reader` and `io.Writer`, not concrete files, when the caller does not need more.
- Always bound a read from an untrusted source:

```go
const maxBytes = 1 << 20

data, err := io.ReadAll(io.LimitReader(r, maxBytes+1))
if err != nil {
	return err
}
if len(data) > maxBytes {
	return fmt.Errorf("input exceeds %d bytes", maxBytes)
}
```

- Read one byte past the limit so overflow is an error, not silent truncation. For HTTP bodies, `http.MaxBytesReader`
  returns `*http.MaxBytesError`.
- `bufio.Scanner` has a token limit; raise `Scanner.Buffer` deliberately or use `bufio.Reader`. Close what you open and
  check `Close` when writes matter. Prefer `io.Copy`; allocation improvements do not remove the need for limits.

## JSON

`encoding/json` (v1) remains supported under the Go compatibility promise and need not be migrated; in Go 1.27 it is
implemented on top of v2. Choose v1 for existing behavior or compatibility; choose v2 for new code when its stricter
semantics or new APIs help.

```go
type Sample struct {
	ID      string    `json:"id"`
	Items   []string  `json:"items"`
	Created time.Time `json:"created"`
	Note    string    `json:"note,omitzero"`
}
```

- Use `omitzero` for a `time.Time` or struct that should disappear at its zero value. `omitzero` omits only the Go zero
  value; a non-nil empty slice/map is not zero. v1 `omitempty` keeps its legacy meaning; v2 redefines `omitempty` around
  empty JSON values (`null`, `""`, `[]`, `{}`).
- Decode into a concrete type; do not use `map[string]any` as an internal model.
- Reject unknown fields when strict; accept them for forward compatibility and document the contract. Do not log decoded
  payloads that may contain secrets.

### `encoding/json/v2`

Go 1.27 adds stable `encoding/json/v2` and `encoding/json/jsontext`. v1 remains supported and is implemented in terms of
v2; `GOEXPERIMENT=nojsonv2` restores the old implementation if a compatibility issue appears (expected temporary).

```go
// Partial: Sample is defined above.
import jsonv2 "encoding/json/v2"

func encodeSample(sample Sample) ([]byte, error) {
	return jsonv2.Marshal(sample, jsonv2.Deterministic(true), jsonv2.OmitZeroStructFields(true))
}
```

v2 behavior changes to check before migrating:

| Behavior               | v1                         | v2 default              |
| ---------------------- | -------------------------- | ----------------------- |
| Invalid UTF-8          | accepted/replaced          | error                   |
| Duplicate object names | last value wins            | error                   |
| Nil slice/map          | `null`                     | `[]` / `{}`             |
| Struct field matching  | case-insensitive           | case-sensitive          |
| `omitempty`            | legacy Go zero/empty rules | empty JSON value rules  |
| `time.Duration`        | integer nanoseconds        | error unless configured |

- Use v2 when you need stricter semantics, its `Options` (`Deterministic`, `RejectUnknownMembers`,
  `MatchCaseInsensitiveNames`, `WithMarshalers`, ...), or `jsontext` streaming.
- For incremental migration, v2 functions accept v1 compatibility options such as `jsonv1.DefaultOptionsV1()`; v1
  accepts new v2 tags/methods where safe. Test the wire format; a v1-to-v2 swap is tested, not a drive-by import swap.
- v2 adds `MarshalWrite`/`UnmarshalRead`, `jsontext` streaming, and `MarshalJSONTo`/`UnmarshalJSONFrom` for custom
  streaming types. Use `jsontext` for token/value syntax; struct decode for semantic values.

## JSON edge cases

- Use `json.Decoder.UseNumber` or `json.Number` when a 64-bit integer may exceed `float64` precision; use
  `json.RawMessage`/`jsontext.Value` to defer a union or variant until its type is known.
- `Encoder.SetEscapeHTML(false)` changes the wire output; decide once and test.
- `null` and the zero value differ. Use a pointer, `omitzero`, or a custom type to preserve the contract.
- The `,string` tag option changes the wire type; test it against a real client.
- Custom `MarshalJSON`/`UnmarshalJSON` must round-trip and reject invalid input; prefer streaming hooks for large
  values.
- Cap nesting depth and document size for untrusted JSON.

## Files and paths

File operations, `os.Root`/`os.OpenInRoot`, permissions, atomic writes, and processes are owned by
`../os-and-files/os-and-files.md`. For JSON on disk, bound size, close files on every path, and use `0600` for secret
files (`../security/security.md`).

## CSV, XML, and other encodings

- `encoding/csv` handles quoting, not schema: set `FieldsPerRecord`, cap rows/fields/record size, and reject
  inconsistent headers. Guard exported spreadsheet cells against formula injection (`=`, `+`, `-`, `@`).
- `encoding/xml` needs explicit structs or a streaming `Decoder`: reject unexpected elements/attributes, bound
  input/depth, never resolve untrusted entities/DTDs. Namespaces and duplicate elements need an explicit contract.
- YAML is not stdlib; config/Viper live in `../configuration/configuration.md`; package libraries belong in future
  package skills. Protobuf/other schemas are package-specific; core owns bounded decode, schema/version, and
  unknown-field policy.

## Time, money, and UUID

Time, zone, and calendar rules live in `../time/time.md`. Store/transmit `time.Time` in UTC; convert only for display
and handle `time.LoadLocation` errors. Use `time.Duration`, not unitless `int`; document JSON RFC 3339 zone/precision
and never mix seconds/milliseconds. Never use `float64` for money—use minor units or a decimal type and round
explicitly. Test DST boundaries and leap days where local calendars matter.

Go 1.27 has a standard `uuid` package:

```go
id := uuid.New()
v7 := uuid.NewV7()
parsed, err := uuid.Parse("018f2b3c-...")
```

Use `NewV7()` for time-ordered IDs, `NewV4()` for random, and `MustParse` only for constants/tests. Prefer standard
`uuid` for new/changed 1.27 code; remove `github.com/google/uuid` only in a deliberate tested migration, not untouched
code.

## Bad to good

```go
// Partial: imports and Sample are app-supplied.
// Bad: unbounded JSON, ignored body size, loose decode contract.
func decode(r io.Reader) (Sample, error) {
	data, _ := io.ReadAll(r)
	var sample Sample
	err := json.Unmarshal(data, &sample)
	return sample, err
}
```

```go
// Partial: imports and Sample are app-supplied.
// Good: bounded v2 decode into a typed DTO with strict unknown-member policy.
const maxBytes = 1 << 20

func decode(r io.Reader) (Sample, error) {
	data, err := io.ReadAll(io.LimitReader(r, maxBytes+1))
	if err != nil {
		return Sample{}, fmt.Errorf("read sample: %w", err)
	}
	if len(data) > maxBytes {
		return Sample{}, fmt.Errorf("sample exceeds %d bytes", maxBytes)
	}
	var sample Sample
	if err := jsonv2.Unmarshal(data, &sample,
		jsonv2.RejectUnknownMembers(true)); err != nil {
		return Sample{}, fmt.Errorf("decode sample: %w", err)
	}
	return sample, nil
}
```

## Verify

```bash
go vet ./...
go test ./...
go test -race ./...
```

Add negative tests for oversized bodies, duplicate JSON names, invalid UTF-8, and malformed JSON. For a v2 migration,
add wire-format tests covering nil slices/maps, `omitempty`/`omitzero`, field case, and durations. Path traversal tests
belong to `../os-and-files/os-and-files.md`.

## Related references

- Read `../security/security.md` for trust boundaries, input limits, and crypto rules.
- Read `../os-and-files/os-and-files.md` for path confinement, atomic writes, and file permissions.

## Sources

- [`encoding/json`](https://pkg.go.dev/encoding/json)
- [`encoding/json/v2`](https://pkg.go.dev/encoding/json/v2)
- [`encoding/json/jsontext`](https://pkg.go.dev/encoding/json/jsontext)
- [A new Go API for JSON](https://go.dev/blog/jsonv2)
- [Migrating to encoding/json/v2](https://go.dev/doc/jsonv2-migration)
- [`uuid`](https://pkg.go.dev/uuid)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
