# Data, JSON, and I/O

## Read this when

Handling JSON, files, streams, UUIDs, or untrusted input. SQL, transactions,
pools, migrations, and database drivers are in `database.md`.

**Version:** Go 1.27.x. `encoding/json/v2`, `encoding/json/jsontext`, and `uuid`
are Go 1.27 APIs; `os.Root`/`os.OpenInRoot` Go 1.24+.

## Hard rules

- Bound every read from an untrusted source with `io.LimitReader` or
  `http.MaxBytesReader`, one byte over the limit so overflow is an error.
- JSON: keep existing v1 code on `encoding/json` until a deliberate tested
  migration; for new Go 1.27 code, prefer `encoding/json/v2` when its stricter
  defaults, options, or `jsontext` streaming fit. Decode into a concrete
  struct; use `json.Decoder` for a stream, and `DisallowUnknownFields` (v1) or
  `RejectUnknownMembers` (v2) when the API contract is strict.
- Never rely on duplicate object names: v1 keeps the last value; v2 rejects the
  document. v2 also rejects invalid UTF-8, matches field names case-sensitively,
  and marshals nil slices/maps as `[]`/`{}` instead of `null`.
- Confine a user-controlled path with `os.Root` or `os.OpenInRoot`; clean plus a
  separator-aware prefix check blocks lexical `..` only, not symlink/TOCTOU escapes.
- Close what you open, write files atomically when a partial file is dangerous,
  and keep secrets out of logs and error messages.

## I/O

- Accept `io.Reader` and `io.Writer`, not concrete files, when the caller does
  not need more.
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

- Read one byte past the limit so overflow is an error, not silent truncation.
  For HTTP bodies, `http.MaxBytesReader` returns `*http.MaxBytesError`.
- `bufio.Scanner` has a token limit; raise `Scanner.Buffer` deliberately or use
  `bufio.Reader`. Close what you open and check `Close` when writes matter.
  Prefer `io.Copy`; allocation improvements do not remove the need for limits.

## JSON

`encoding/json` (v1) is supported indefinitely and is now implemented on top of
v2. Choose v1 for existing behavior or compatibility; choose v2 for new code
when its stricter semantics or new APIs help.

```go
type Sample struct {
	ID      string    `json:"id"`
	Items   []string  `json:"items"`
	Created time.Time `json:"created"`
	Note    string    `json:"note,omitzero"`
}
```

- Use `omitzero` for a `time.Time` or struct that should disappear at its zero
  value. `omitzero` omits only the Go zero value; a non-nil empty slice/map is
  not zero. v1 `omitempty` keeps its legacy meaning; v2 redefines `omitempty`
  around empty JSON values (`null`, `""`, `[]`, `{}`).
- Decode into a concrete type; do not use `map[string]any` as an internal model.
- Reject unknown fields when strict; accept them for forward compatibility and
  document the contract. Do not log decoded payloads that may contain secrets.

### `encoding/json/v2`

Go 1.27 adds stable `encoding/json/v2` and `encoding/json/jsontext`. v1 remains
supported and is implemented in terms of v2; `GOEXPERIMENT=nojsonv2` restores
the old implementation if a compatibility issue appears (expected temporary).

```go
import jsonv2 "encoding/json/v2"

out, err := jsonv2.Marshal(sample,
	jsonv2.Deterministic(true),
	jsonv2.OmitZeroStructFields(true),
)
```

v2 behavior changes to check before migrating:

| Behavior | v1 | v2 default |
| --- | --- | --- |
| Invalid UTF-8 | accepted/replaced | error |
| Duplicate object names | last value wins | error |
| Nil slice/map | `null` | `[]` / `{}` |
| Struct field matching | case-insensitive | case-sensitive |
| `omitempty` | legacy Go zero/empty rules | empty JSON value rules |
| `time.Duration` | integer nanoseconds | error unless configured |

- Use v2 when you need stricter semantics, its `Options` (`Deterministic`,
  `RejectUnknownMembers`, `MatchCaseInsensitiveNames`, `WithMarshalers`, ...),
  or `jsontext` streaming.
- For incremental migration, v2 functions accept v1 compatibility options such
  as `jsonv1.DefaultOptionsV1()`; v1 accepts new v2 tags/methods where safe.
  Test the wire format; a v1-to-v2 swap is tested, not a drive-by import swap.
- v2 adds `MarshalWrite`/`UnmarshalRead`, `jsontext` streaming, and
  `MarshalJSONTo`/`UnmarshalJSONFrom` for custom streaming types. Use
  `jsontext` for token/value syntax; struct decode for semantic values.

## JSON edge cases

- Use `json.Decoder.UseNumber` or `json.Number` when a 64-bit integer may exceed
  `float64` precision; use `json.RawMessage`/`jsontext.Value` to defer a union
  or variant until its type is known.
- `Encoder.SetEscapeHTML(false)` changes the wire output; decide once and test.
- `null` and the zero value differ. Use a pointer, `omitzero`, or a custom type
  to preserve the contract.
- The `,string` tag option changes the wire type; test it against a real client.
- A custom `MarshalJSON`/`UnmarshalJSON` must round-trip and reject invalid
  input; prefer streaming hooks for large custom values.
- Cap nesting depth and document size for untrusted JSON.

## Files and paths

- Use `os.ReadFile` and `os.WriteFile` for whole-file operations.
- Write atomically when a partial file would be dangerous: write a temp file in
  the same directory, `Sync`, `Close`, then `Rename`.
- Use `os.Root` or `os.OpenInRoot` for a user-controlled path:

```go
root, err := os.OpenRoot(uploadDir)
if err != nil {
	return err
}
defer root.Close()

f, err := root.Open(name)
if err != nil {
	return err
}
defer f.Close()
```

`os.Root` blocks `..` and escaping symlink traversal. `os.OpenInRoot(dir,
name)` opens one file in a root. `filepath.IsLocal`/`Localize` are lexical
validation only: useful when local filesystem attackers are out of scope, never
a substitute for `Root` against symlink races. `Root` is not a complete sandbox:
it does not block mount points, device files, `/proc` special files, or platform
limits (`GOOS=js` symlink TOCTOU, Plan 9 lexical semantics). Combine with an
allowlist, file-type check, and size limit. Do not use `Root` for a CLI output
path intended to reach anywhere on the filesystem.

- Use `fs.WalkDir` and `io/fs` for tree traversal.
- Use `embed` for build-time assets, not runtime file reads.
- Set file permissions deliberately: `0600` for secrets, `0644` for public
  files.

## Time, money, and UUID

Store/transmit `time.Time` in UTC; convert only for display and handle
`time.LoadLocation` errors. Use `time.Duration`, not unitless `int`; document
JSON RFC 3339 zone/precision and never mix seconds/milliseconds. Never use
`float64` for money—use minor units or a decimal type and round explicitly.
Test DST boundaries and leap days where local calendars matter.

Go 1.27 has a standard `uuid` package:

```go
id := uuid.New()
v7 := uuid.NewV7()
parsed, err := uuid.Parse("018f2b3c-...")
```

Use `NewV7()` for time-ordered IDs, `NewV4()` for random, and `MustParse` only
for constants/tests. Prefer standard `uuid` for new/changed 1.27 code; remove
`github.com/google/uuid` only in a deliberate tested migration, not untouched code.

## Bad to good

```go
// Bad: unbounded JSON into a map and a path join.
func load(dir, name string) (map[string]any, error) {
	data, _ := io.ReadAll(os.Stdin)
	var v map[string]any
	err := json.Unmarshal(data, &v)
	f, _ := os.Open(filepath.Join(dir, name))
	defer f.Close()
	return v, err
}
```

```go
// Good: bounded v2 decode into a typed DTO and traversal-resistant path.
func load(dir, name string) (Sample, error) {
	var sample Sample
	if err := jsonv2.UnmarshalRead(io.LimitReader(os.Stdin, maxBytes+1), &sample,
		jsonv2.RejectUnknownMembers(true)); err != nil {
		return Sample{}, fmt.Errorf("decode sample: %w", err)
	}
	f, err := os.OpenInRoot(dir, name)
	if err != nil { return Sample{}, err }
	defer f.Close()
	return sample, nil
}
```

## Verify

```bash
go vet ./...
go test ./...
go test -race ./...
```

Add negative tests for path traversal, oversized bodies, duplicate JSON names,
invalid UTF-8, and malformed JSON. For a v2 migration, add wire-format tests
covering nil slices/maps, `omitempty`/`omitzero`, field case, and durations.

## Related references

- Read `security.md` for trust boundaries, input limits, and path/crypto rules.
- Read `database.md` for SQL, transactions, pools, and driver choices.

## Sources

- [`encoding/json`](https://pkg.go.dev/encoding/json)
- [`encoding/json/v2`](https://pkg.go.dev/encoding/json/v2)
- [`encoding/json/jsontext`](https://pkg.go.dev/encoding/json/jsontext)
- [A new Go API for JSON](https://go.dev/blog/jsonv2)
- [Migrating to encoding/json/v2](https://go.dev/doc/jsonv2-migration)
- [`os.Root`](https://pkg.go.dev/os#Root), [`os.OpenInRoot`](https://pkg.go.dev/os#OpenInRoot)
- [Traversal-resistant file APIs](https://go.dev/blog/osroot)
- [`uuid`](https://pkg.go.dev/uuid)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
