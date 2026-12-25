# Iterators and Range

## Read this when

Writing or consuming `iter.Seq` iterators, using range-over-func, composing
lazy pipelines, or choosing between an iterator and a slice.

**Version:** Go 1.27.x. Range over functions and `iter.Seq`/`Seq2` are
available; `strings.Lines` and `strings.SplitSeq` are standard helpers.

## Hard rules

- Range over an iterator stops the producer when `yield` returns false. Stop
  work immediately, release resources with `defer`, and never yield after false.
- A `iter.Seq[V]` is `func(yield func(V) bool)`; use `iter.Seq2[K, V]` for
  key/value or value/error streams. Do not encode errors in sentinel values.
- Do not retain the loop variable beyond its iteration; capture a copy if a
  callback needs a stable value.
- Avoid an iterator when consumers need random access, length, or repeated
  traversal; return a slice instead.
- Range over a nil channel blocks forever; range over a closed channel drains
  and exits. Do not rely on iterator side effects after early stop.
- Do not modify a map's keys while ranging over it; the permitted delete/add
  behavior is deliberate and easy to misuse.

## Writing an iterator

```go
func Lines(r io.Reader) iter.Seq2[string, error] {
	return func(yield func(string, error) bool) {
		sc := bufio.NewScanner(r)
		for sc.Scan() {
			if !yield(sc.Text(), nil) {
				return
			}
		}
		if err := sc.Err(); err != nil {
			yield("", err)
		}
	}
}
```

- A function that returns an iterator does no work until ranged over; do not
  perform hidden I/O at construction time.
- Check `yield`'s bool result on every call; return immediately when false.
- Release resources before returning, including on early stop. A deferred
  cleanup inside the iterator function runs on every return path.
- Keep iterators single-consumer unless documented; do not capture mutable
  request/connection state shared by concurrent consumers.

## Consuming and composing

- Use `slices.Collect`, `maps.Collect`, `slices.Values`, `slices.All`,
  `slices.Backward`, `maps.Keys`, `maps.Values`, `strings.Lines`, and
  `strings.SplitSeq` instead of hand-written adapters.
- Use `iter.Pull` only when a `next()` style API is required; call its `stop`
  function on every path and never use it concurrently.
- Pipelines should be short and readable; do not build a lazy abstraction where
  a normal loop is clearer.
- Test early `break`, errors from the source, resource cleanup, infinite
  sequences, and nil/empty inputs.

## Checklist

- [ ] Early stop returns immediately and releases resources.
- [ ] Iterator errors use `Seq2` or a documented error path.
- [ ] Consumers do not retain loop values or use an iterator concurrently.
- [ ] Slices are used where random access/length/reuse is required.
- [ ] Tests cover break, errors, cleanup, and empty/infinite sequences.

## Related references

- Read `generics.md` for constraints and generic helper design.
- Read `defer-and-closures.md` for loop-variable capture and deferred cleanup.

## Sources

- [`iter` package](https://pkg.go.dev/iter)
- [`slices` package](https://pkg.go.dev/slices)
- [`maps` package](https://pkg.go.dev/maps)
- [Range over func in Go 1.23](https://go.dev/blog/range-functions)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
