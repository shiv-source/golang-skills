# Data, JSON, and I/O

## Read this when

Handling JSON, files, streams, UUIDs, or untrusted input. SQL, transactions,
pools, migrations, and database drivers are in `database.md`.

**Version:** Go 1.27.x. `encoding/json/v2` and the standard `uuid` package are
Go 1.27 APIs; v1 `encoding/json` continues to work.

## Hard rules

- Bound every read from an untrusted source with `io.LimitReader` or
  `http.MaxBytesReader`, one byte over the limit so overflow is an error.
- Decode JSON into a concrete struct; use `json.Decoder` for a stream, and
  `DisallowUnknownFields` when the API contract is strict.
- Never rely on duplicate object names: v1 keeps the last value and v2 rejects
  the document.
- Confine a user-controlled path with `os.Root`; `filepath.Clean` plus a prefix
  check does not stop `..` or symlink escapes.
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

- `io.ReadAll` without a bound is a memory-exhaustion vector.
- Read one byte past the limit so an oversized input is an error, not a silent
  truncation. For HTTP bodies, `http.MaxBytesReader` returns
  `*http.MaxBytesError`.
- `bufio.Scanner` has a token limit; raise `Scanner.Buffer` deliberately or use
  `bufio.Reader`.
- Close what you open. Check the error from `Close` when the write matters.
- Prefer `io.Copy` over a manual read/write loop.
- Recent Go releases make `io.ReadAll` faster and return a minimally sized
  slice; that does not remove the need for a limit.

## JSON

`encoding/json` is the default. Decode into a concrete type.

```go
type Order struct {
	ID       string    `json:"id"`
	Customer string    `json:"customer"`
	Items    []Item    `json:"items"`
	Created  time.Time `json:"created"`
	Note     string    `json:"note,omitzero"`
}

var order Order
dec := json.NewDecoder(r.Body)
dec.DisallowUnknownFields()
if err := dec.Decode(&order); err != nil {
	return err
}
```

- Use `omitzero` instead of `omitempty` for a `time.Time` or a struct that
  should disappear when it is the zero value.
- `omitzero` omits only the zero value. An empty non-nil slice or map is not
  zero and will still be emitted. Keep `omitempty` for a string, slice, or map
  where empty-but-present must disappear, and add a wire-format test for any
  tag change.
- Use `json.Decoder` for a stream and `json.Marshal` for a value.
- Reject unknown fields when the API contract is strict; accept them when
  forward compatibility matters, and say which in the API docs.
- Do not use `map[string]any` as an internal model. Decode into a struct.
- Do not log a decoded payload that may contain secrets.

### `encoding/json/v2`

Go 1.27 adds `encoding/json/v2` and `encoding/json/jsontext`. The v2 **API** is
opt-in; the v1 API remains supported and is now implemented on top of v2.
`GOEXPERIMENT=nojsonv2` restores the old implementation if a compatibility
issue appears. The v2 package is stricter: it rejects invalid UTF-8 and
duplicate object names, and it exposes options.

```go
import jsonv2 "encoding/json/v2"

out, err := jsonv2.Marshal(order,
	jsonv2.Deterministic(true),
	jsonv2.OmitZeroStructFields(true),
)
```

- Use v2 when you need its stricter semantics, its options, or `jsontext`
  streaming.
- Keep v1 when the existing code and tests depend on its exact behavior.
- A v1-to-v2 migration is a tested change, not a drive-by import swap.
- `jsontext` is for token-level streaming; do not use it when a struct decode
  is enough.

## JSON edge cases

- Use `json.Decoder.UseNumber` or `json.Number` when a 64-bit integer may exceed
  `float64` precision.
- Use `json.RawMessage` to defer decoding a union or variant until its type is
  known.
- v1 accepts duplicate object names and keeps the last one; v2 rejects them. Do
  not rely on duplicate keys.
- `Encoder.SetEscapeHTML(false)` changes the wire output; decide once and test
  it.
- `null` and the zero value are different. Use a pointer, `omitzero`, or a
  custom type to preserve the contract.
- The `,string` tag option changes the wire type; test it against a real client.
- A custom `MarshalJSON`/`UnmarshalJSON` must round-trip and reject invalid
  input.
- Cap nesting depth and document size for untrusted JSON.

## Files

- Use `os.ReadFile` and `os.WriteFile` for whole-file operations.
- Write atomically when a partial file would be dangerous: write a temp file in
  the same directory, `Sync`, `Close`, then `Rename`.
- Use `os.Root` for a user-controlled path:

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

`os.Root` prevents `..` and symlink escapes from the directory.
`filepath.Clean` plus a prefix check does not. It is not a complete sandbox:
it does not block a bind mount, a device file, `/proc` special files, or a
filesystem boundary, and some metadata operations have Unix races. Combine it
with an allowlist, a file-type check, and a size limit.

- Use `fs.WalkDir` and `io/fs` for tree traversal.
- Use `embed` for build-time assets, not runtime file reads.
- Set file permissions deliberately: `0600` for secrets, `0644` for public
  files.

## Time and money

- Store and transmit `time.Time` in UTC; convert to a zone only for display.
  `time.LoadLocation` can fail; handle the error.
- Use `time.Duration`, not an `int` of unknown units. Name the unit in a field
  or constant when it is unavoidable.
- JSON time is usually RFC 3339; document the zone and precision. Do not mix
  seconds and milliseconds.
- Never use `float64` for money. Use integer minor units or a decimal type
  (`github.com/shopspring/decimal`) and round explicitly.
- Test a daylight-saving boundary and a leap day when the domain depends on a
  local calendar.

## UUID

Go 1.27 has a standard `uuid` package.

```go
id := uuid.New()
v7 := uuid.NewV7()

parsed, err := uuid.Parse("018f2b3c-...")
if err != nil {
	return err
}
```

- Use `uuid.NewV7()` for a time-ordered identifier.
- Use `uuid.NewV4()` for a random identifier.
- Use `uuid.MustParse` only for a compile-time constant or a test fixture.
- Remove `github.com/google/uuid` during the 1.27 upgrade; do not add it to a
  new 1.27 module. The standard package is the default.

## Bad to good

| Bad | Good |
| --- | --- |
| `io.ReadAll(r.Body)` | `io.ReadAll(io.LimitReader(r.Body, maxBytes+1))`, then check the length |
| `json.Unmarshal(body, &v)` with no size or field policy | `json.NewDecoder(io.LimitReader(...))`, plus `DisallowUnknownFields` when strict |
| `os.Open(filepath.Join(dir, name))` | `os.OpenRoot(dir)` then `root.Open(name)` |
| Decoding an internal model into `map[string]any` | A concrete struct with typed fields |

## Verify

```bash
go vet ./...
go test ./...
go test -race ./...
```

Add a negative test for a path traversal, an oversized body, and a malformed
JSON document.

## Sources

- [`encoding/json`](https://pkg.go.dev/encoding/json)
- [`encoding/json/v2`](https://pkg.go.dev/encoding/json/v2)
- [`encoding/json/jsontext`](https://pkg.go.dev/encoding/json/jsontext)
- [`os.Root`](https://pkg.go.dev/os#Root)
- [`uuid`](https://pkg.go.dev/uuid)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
