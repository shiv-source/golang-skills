# Defer, Closures, and Range

## Read this when

Using defer in loops or with named results, writing closures, or ranging over channels, maps, or functions.

**Version:** Go 1.27.x. Go creates a new loop variable per iteration; iterator range semantics follow the Go 1.23+
rules.

## Hard rules

- A deferred call's arguments are evaluated when `defer` runs, not when the function returns. Evaluate changing values
  deliberately before deferring.
- `defer` inside a long loop accumulates until the function returns. Extract the loop body into a function when each
  iteration must release a resource.
- A closure captures the variable, not its value. Per-iteration loop variables are safe to capture; a shared variable
  declared outside the loop is still shared.
- Use `defer func() { ... }()` when reading a named return or a variable that changes later.
- Do not modify a map's keys while ranging; use the documented delete/add behavior deliberately rather than as a normal
  pattern.
- Range over a nil channel blocks forever; a closed channel drains remaining values then exits. Ensure a sender owns
  close and the receiver has a cancellation path.

## Defer and closures

```go
func closeAll(closers []io.Closer) (err error) {
	var errs []error
	defer func() { err = errors.Join(errs...) }()
	for _, c := range closers {
		defer func() { errs = append(errs, c.Close()) }()
	}
	return nil
}
```

- The closure above captures the current `c` (Go 1.22+ per-iteration variable), and the named result plus deferred join
  return errors after all closers run; prefer extracting a per-item function when the loop is long or cleanup must
  happen before the next iteration.
- Defer is not error handling: check `Close` errors when they affect durability or correctness, and return joined errors
  instead of discarding them.
- A deferred recover is only for a defined boundary; recover in a deferred function receives a panicking value and does
  not resume the panicked call.

## Range semantics

- Go 1.22+ creates a new loop variable per iteration; do not copy the variable (`x := x`) for a closure. Do not rely on
  this for values copied into a closure from an outer shared variable.
- Range over a slice/array yields indexes/values; range over a map is unordered; range over a string yields byte offsets
  and runes.
- Range over a function calls the iterator until `yield` returns false; see `iterators-and-range.md`.
- A channel range exits only when closed; pair it with `context` or a second signal if the producer may stop without
  closing.

## Checklist

- [ ] Deferred arguments and closures capture the intended value.
- [ ] Long loops do not accumulate defers or resources.
- [ ] Close/recover errors are handled according to the contract.
- [ ] Channel/map/iterator range termination and cancellation are explicit.
- [ ] Loop variables are not captured through a shared outer variable by accident.

## Related references

- Read `iterators-and-range.md` for function ranges and early stop.
- Read `../concurrency/goroutines-and-channels.md` for close ownership and waits.

## Sources

- [The Go language specification: Defer statements](https://go.dev/ref/spec#Defer_statements)
- [The Go language specification: For statements with range clause](https://go.dev/ref/spec#For_range)
- [Effective Go](https://go.dev/doc/effective_go)
- [Go 1.22 release notes: loop variables](https://go.dev/doc/go1.22)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
