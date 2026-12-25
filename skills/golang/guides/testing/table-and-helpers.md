# Testing: Tables, Helpers, and Fixtures

## Read this when

Writing table-driven tests/subtests, test helpers, temporary files/env
fixtures, or reviewing test naming and failure diagnostics.

**Version:** Go 1.27.x. `t.Context`, `t.Chdir`, and `b.Loop` are Go 1.24+;
`t.ArtifactDir` and `testing/cryptotest` are Go 1.26+.

## Hard rules

- Every table case is named and runs as a subtest; one failure must not hide the
  rest. Test behavior through the public API, not unexported internals.
- Put exact input, expected value, and expected error in the table; failure
  messages include the input and actual vs expected.
- `t.Helper()` in helpers and `t.Cleanup` for owned resources; use `t.TempDir`
  and cleanup instead of leaking paths/handles.
- `t.Setenv` and `t.Chdir` panic under `t.Parallel`; keep env/cwd tests serial
  or move them to a subprocess.
- Never depend on live network or wall clock; fix seeds or use
  `testing/cryptotest.SetGlobalRandom`.

## Table tests

Name every case and run it as a subtest so each failure is isolated.

```go
func TestParse(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name    string
		in      string
		want    []string
		wantErr bool
	}{
		{name: "empty", in: ""},
		{name: "two values", in: "a,b", want: []string{"a", "b"}},
		{name: "bad utf8", in: "\xff", wantErr: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			got, err := Parse(tt.in)
			if (err != nil) != tt.wantErr {
				t.Fatalf("Parse(%q) error = %v, wantErr %v", tt.in, err, tt.wantErr)
			}
			if !slices.Equal(got, tt.want) {
				t.Fatalf("Parse(%q) = %q, want %q", tt.in, got, tt.want)
			}
		})
	}
}
```

- Use `slices.Equal`, `maps.Equal`, or `cmp.Diff` instead of
  `reflect.DeepEqual`; the diff names the mismatch.
- Subtest names read as behavior: `"empty"`, `"duplicate id"`, not `"case 3"`.
- `t.Parallel` at both levels is safe in Go 1.22+; each iteration has its own
  loop variable. Do not write the pre-1.22 `tt := tt` copy.
- Keep assertions deterministic and side-effect free; compare complete outcomes,
  not only error existence.

## Helpers and fixtures

- `t.Helper()` makes a failure report the caller's line, not the helper's.
- `t.Cleanup` runs last-in-first-out after the test and its subtests. Use it in
  a helper instead of a `defer` the caller cannot see.
- `t.TempDir()` returns a unique directory removed automatically.
- `t.Setenv(k, v)` sets and restores one variable; `t.Chdir(dir)` changes the
  working directory and restores it.
- `t.Context()` is canceled just before cleanup functions run, so a cleanup can
  wait for work that watches `ctx.Done()`.
- `t.ArtifactDir()` (1.26) returns a directory for test output; with
  `go test -artifacts -outputdir=out` it lives under `out`.
- For deterministic crypto randomness use
  `testing/cryptotest.SetGlobalRandom(t, seed)` instead of deprecated
  `tls.Config.Rand` or real entropy.
- Store fixtures under `testdata/` (ignored by the `go` tool) and load them
  with `os.DirFS` or `fstest.MapFS`; use fixture builders/factories for valid
  defaults, keep binary/large fixtures separate, and never place secrets or
  production data in the repository.
- Reuse one seed per test run for reproducible randomization; commit fuzz
  corpus files under `testdata/fuzz/<Target>/` and keep helper state scoped
  per test (no package-global mutable fixtures).

## Bad to good

```go
// Partial: cases is []struct{name, in string; wantErr error}; run returns error.
// Bad: wall-clock sleep and t.Fatal from a goroutine.
func TestWorker(t *testing.T) {
	for _, tc := range cases {
		tc := tc
		go func() { t.Fatal(tc.wantErr) }()
	}
	time.Sleep(100 * time.Millisecond)
}
```

```go
// Partial: cases is []struct{name, in string; wantErr error}; run returns error.
// Good: named subtests, t.Context, synctest, and failures on the test goroutine.
func TestWorker(t *testing.T) {
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				done := make(chan error, 1)
				go func() { done <- run(t.Context(), tc.in) }()
				synctest.Wait()
				if err := <-done; !errors.Is(err, tc.wantErr) {
					t.Fatalf("run(%q) error = %v, want %v", tc.in, err, tc.wantErr)
				}
			})
		})
	}
}
```

## Checklist

- [ ] Every case is named, tabled, and run as a subtest.
- [ ] Exact inputs/expected values/errors are in the table.
- [ ] Helpers call `t.Helper`; resources use `t.Cleanup` or `t.TempDir`.
- [ ] Parallel tests avoid `t.Setenv`/`t.Chdir`; fixtures are deterministic.
- [ ] Failure messages include input and actual vs expected.

## Verify

```bash
go test ./...
go test -race ./...
go test -shuffle=on ./...
```

## Related references

- Read `testing.md` for the hub to fuzzing, time/synctest, HTTP, and running.
- Read `time-and-concurrency.md` for `synctest` and concurrent test patterns.

## Sources

- [`testing` package](https://pkg.go.dev/testing)
- [`testing/cryptotest`](https://pkg.go.dev/testing/cryptotest)
- [Go 1.24 release notes: `B.Loop`, `T.Context`, `T.Chdir`](https://go.dev/doc/go1.24)
- [Go 1.26 release notes: `ArtifactDir`, `cryptotest`](https://go.dev/doc/go1.26)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
