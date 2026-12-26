# Testing: Fuzzing

## Read this when

Adding fuzz targets, designing seed corpora, fuzzing parsers/decoders, or handling fuzz failures and reproducers.

**Version:** Go 1.27.x. Native fuzzing is supported by `go test`; fuzz targets use `testing.F` and `testdata/fuzz/` for
reproducers.

## Hard rules

- Every parser, decoder, or untrusted-input path has a fuzz target.
- Seed the corpus with empty, boundary, Unicode, and invalid inputs; keep the corpus small because `go test` runs it.
- Assert the parser's documented invariant, not a lossy round trip. Fuzz a parser/decoder, not a network call or
  database.
- Run one package and one target at a time: `go test -fuzz=FuzzParse -fuzztime=30s .`; `./...` is rejected when it
  matches more than one package, and `-fuzz` must match exactly one target.
- Commit the minimal reproducer from `testdata/fuzz/FuzzParse/`; never delete a failing input to make the suite green.

## Fuzz target

```go
func FuzzParse(f *testing.F) {
	f.Add("")
	f.Add("a,b")
	f.Add("\xff")

	f.Fuzz(func(t *testing.T, in string) {
		got, err := Parse(in)
		if err != nil {
			return
		}
		for _, tok := range got {
			if tok == "" || strings.TrimSpace(tok) != tok {
				t.Fatalf("non-canonical token %q in %q", tok, in)
			}
		}
		again, err := Parse(strings.Join(got, ","))
		if err != nil || !slices.Equal(again, got) {
			t.Fatalf("parse is not idempotent for %q: %v", in, again)
		}
	})
}
```

## Designing the target

- Pick one boundary per target: length, encoding, nesting/depth, delimiters, numeric range, or semantic validation. Add
  seeds for each boundary class.
- Keep the target deterministic: no time, network, filesystem writes, shared mutable state, or unbounded allocation.
  Bound input-derived allocations in the code under test, not by weakening the fuzz invariant.
- Assert documented behavior for both accepted and rejected inputs; a parser that accepts invalid input or panics is a
  finding.
- Use `t.Skip` only for impossible platform cases, never for inconvenient inputs. Fail with the minimal input in the
  message.
- Reproduce a failing input with `go test -run=FuzzParse` (seed corpus and committed `testdata/fuzz/` files run without
  fuzzing). Keep `-fuzztime` in CI bounded and run longer fuzzing locally or in scheduled jobs.
- The `testing/quick` package is frozen and provides `quick.Check`/`CheckEqual` randomized property checks without
  coverage guidance. Use a fuzz target for parsers and decoders; for small properties, fix `quick.Config.Rand` for
  reproducibility.

## Checklist

- [ ] Parser/decoder/untrusted boundary has a fuzz target.
- [ ] Seeds cover empty, boundaries, Unicode, and invalid cases.
- [ ] Invariant checks documented behavior; no network/disk/clock dependence.
- [ ] `go test -fuzz=FuzzParse -fuzztime=30s .` and seed runs pass.
- [ ] Failing reproducer is minimized, committed, and fixed in code.

## Verify

```bash
go test -run=FuzzParse ./...
go test -fuzz=FuzzParse -fuzztime=30s .
go test ./...
```

## Related references

- Read `testing.md` for the hub to table tests, synctest, HTTP, and running.
- Read `table-and-helpers.md` for deterministic fixtures and helper patterns.

## Sources

- [`testing` package](https://pkg.go.dev/testing)
- [`testing/quick` package](https://pkg.go.dev/testing/quick)
- [Go fuzzing documentation](https://go.dev/doc/fuzz/)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
