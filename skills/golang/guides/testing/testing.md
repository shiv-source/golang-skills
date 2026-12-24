# Testing

## Read this when

Writing, fixing, or reviewing tests: table tests, subtests, fuzzing, race or
coverage runs, time-dependent tests, HTTP tests, test doubles.

**Version:** Go 1.27.x. `testing/synctest` is stable since Go 1.25 (experimental
in 1.24); `b.Loop`, `t.Context`, and `t.Chdir` are Go 1.24+; `t.ArtifactDir`
and `testing/cryptotest` are Go 1.26+; `httptest.NewTestServer` and
`synctest.Sleep` are Go 1.27+.

## Hard rules

- Every table case is named and runs as a subtest; one failure must not hide the
  rest.
- Test behavior through the public API, not unexported internals a caller cannot
  observe.
- `t.Helper()` in helpers and `t.Cleanup` for owned resources.
- Never `time.Sleep` to synchronize; use a channel, `synctest.Wait`, or
  `synctest.Sleep`.
- `t.Fatal`/`t.FailNow` only from the test goroutine; send a spawned
  goroutine's error back to it.
- Run `go test -race ./...` for concurrent code and `-shuffle=on` for order
  dependence.
- Every parser, decoder, or untrusted-input path has a fuzz target.
- Test output is pristine; a warning, leaked goroutine, or skipped assertion is
  a finding.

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

- Put the exact input, expected value, and expected error in the table.
- Use `slices.Equal`, `maps.Equal`, or `cmp.Diff` instead of
  `reflect.DeepEqual`; the diff names the mismatch.
- Subtest names read as behavior: `"empty"`, `"duplicate id"`, not `"case 3"`.
- `t.Parallel` at both levels is safe in Go 1.22+; each iteration has its own
  loop variable. Do not write the pre-1.22 `tt := tt` copy.
- Failure messages state actual then expected and include the input.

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
- `t.Setenv` and `t.Chdir` panic when the test or an ancestor called
  `t.Parallel`. Keep them in a non-parallel test or a subprocess.
- Fix the seed for random input, or use `testing/cryptotest.SetGlobalRandom`;
  never depend on a live network or the wall clock.

## Fuzzing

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
		if strings.Join(got, ",") != strings.TrimSpace(in) {
			t.Fatalf("round trip mismatch for %q", in)
		}
	})
}
```

- Seed the corpus with empty, boundary, Unicode, and invalid inputs.
- Assert the parser's documented invariant, not a lossy round trip.
- Fuzz a parser or decoder, not a network call or a database.
- Run one package: `go test -fuzz=FuzzParse -fuzztime=30s .`. `./...` is
  rejected when it matches more than one package.
- A failure lands in `testdata/fuzz/FuzzParse/`; commit the minimal reproducer.
  `go test` alone runs seed entries, so keep that corpus small.

## Time and concurrency

Use `testing/synctest` instead of sleeping to let work finish.

```go
func TestWorkerTimeout(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ctx, cancel := context.WithTimeout(t.Context(), 100*time.Millisecond)
		defer cancel()

		done := make(chan error, 1)
		go func() { done <- slowWork(ctx) }()

		synctest.Wait()
		if err := <-done; !errors.Is(err, context.DeadlineExceeded) {
			t.Fatalf("got %v, want deadline exceeded", err)
		}
	})
}
```

- `synctest.Test` runs the body in a bubble with a fake clock and waits for all
  its goroutines before returning.
- `synctest.Wait()` blocks until every other goroutine in the bubble is durably
  blocked; `synctest.Sleep(d)` (1.27) is `time.Sleep(d)` plus that wait.
- Inside a bubble, do not call `t.Run`, `t.Parallel`, or `t.Deadline`; cleanup
  functions run inside the bubble. Do not call `Wait` concurrently.
- Avoid real network and external processes inside a bubble; use
  `httptest.NewTestServer` for an in-memory network. Mutexes and ordinary I/O
  are not durably blocking.
- `testing/cryptotest.SetGlobalRandom(t, seed)` makes deterministic crypto
  randomness for tests; prefer it over deprecated `tls.Config.Rand`.

## HTTP tests

- `httptest.NewTestServer(t, handler)` (1.27) for an in-memory fake network
  suitable for `synctest`; `server.Client().Get("http://www.example.com/")`.
- `httptest.NewServer` for a real local listener; `defer srv.Close()`.
- `httptest.NewRecorder` for a handler unit test.
- Build requests with `httptest.NewRequest(method, target, body)`.
- Close the response body, assert the status and JSON shape, and bound the read
  with `io.LimitReader`.

## Golden files and test doubles

- Keep golden files in `testdata/`; add an `-update` flag to rewrite them
  deliberately. Review the golden diff; never update it only to make the test
  pass.
- Define interfaces at the consumer, small and justified by a real need
  (`../interfaces/interfaces.md`).
- Prefer a small fake over a generated mock. A fake returns the behavior the
  test needs; a mock records calls. Do not mock a type you own; assert on call
  counts or order only when the interaction is the behavior under test.
- A shared fake lives in `_test.go` or a small `internal/testutil` package; never
  ship test-only code in a public API.

## Running

```bash
go test ./...
go test -race ./...
go test -shuffle=on ./...
go test -coverprofile=cover.out ./... && go tool cover -func=cover.out
go test -fuzz=FuzzParse -fuzztime=30s .
```

- `-race` is required before merge for concurrent code; keep the suite green,
  not merely present.
- `-shuffle=on` prints the seed; reproduce a failure with `-shuffle=<seed>`.
- Coverage maps untested paths; do not set a percentage target or write tests
  only to raise the number. `-count=1` disables the test cache.
- `go test` runs `stdversion` vet by default in Go 1.27.

## Bad to good

```go
// Bad: wall-clock sleep and t.Fatal from a goroutine.
func TestWorker(t *testing.T) {
	for _, tc := range cases {
		go func() { t.Fatal(tc.err) }()
	}
	time.Sleep(100 * time.Millisecond)
}
```

```go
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
- [ ] Helpers call `t.Helper`; resources use `t.Cleanup` or `t.TempDir`.
- [ ] No sleep-based synchronization; concurrent tests use `synctest`.
- [ ] Parsers and decoders have a fuzz target with a small seed corpus.
- [ ] `-race` and `-shuffle=on` pass; coverage gaps are reviewed, not gamed.
- [ ] HTTP tests close bodies and assert status and body.
- [ ] Test output is clean and no goroutine is left running.

## Related references

- Read `../concurrency/concurrency.md` for goroutine ownership, leaks, and race detection.
- Read `../http-services/http-services.md` for server handlers and `httptest` request tests.

## Sources

- [`testing` package](https://pkg.go.dev/testing)
- [`testing/synctest`](https://pkg.go.dev/testing/synctest)
- [`net/http/httptest`](https://pkg.go.dev/net/http/httptest)
- [`testing/cryptotest`](https://pkg.go.dev/testing/cryptotest)
- [Testing concurrent code with testing/synctest](https://go.dev/blog/synctest)
- [Go 1.24 release notes: `B.Loop`, `T.Context`, `T.Chdir`](https://go.dev/doc/go1.24)
- [Go 1.25 release notes: stable `testing/synctest`](https://go.dev/doc/go1.25)
- [Go 1.26 release notes: `ArtifactDir`, `cryptotest`](https://go.dev/doc/go1.26)
- [Go 1.27 release notes: `httptest.NewTestServer`, `synctest.Sleep`](https://go.dev/doc/go1.27)
