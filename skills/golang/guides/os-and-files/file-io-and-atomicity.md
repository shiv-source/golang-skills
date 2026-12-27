# File I/O and Atomicity

## Read this when

Reading or writing files, bounding untrusted file/stream reads, atomic replacement, temp files, permissions/umask,
buffering, partial writes, concurrent file access, or `Stat`/`Lstat` error handling.

**Version:** Go 1.27.x. Use standard-library `os`, `io`, `bufio`, and `path/filepath`; `os.Root`/`OpenInRoot` are Go
1.24+ with expanded methods in Go 1.25.

## Hard rules

- Use `os.ReadFile`/`os.WriteFile` for whole-file convenience only when size is bounded. For larger or untrusted files,
  stream with `io.LimitReader` and check the overflow byte.
- Close every file/descriptor on all paths; check `Close` when write durability matters. Bound reads of untrusted
  files/streams with `io.LimitReader`.
- Write atomically when a partial file is dangerous: temp file in the same directory, `Sync`, `Close`, then `Rename`;
  clean up temp files on failure.
- Set permissions explicitly: `0600` for secrets, `0644` for public files, and `0750`/`0700` for restricted directories.
  Respect `umask` expectations.
- Use `os.CreateTemp` for temp files; never predictable names or permissive temp permissions for secrets.
- Flush and check `bufio.Writer` errors before closing; handle partial writes.
- Use `os.Stat`/`Lstat` deliberately: `Stat` follows symlinks, `Lstat` does not. Check `errors.Is(err, os.ErrNotExist)`
  and other sentinel errors.
- Never follow symlinks for security-sensitive writes; use `os.Root` or descriptor-based operations
  (`paths-and-confinement.md`).

## Reading and streaming

- For untrusted streams, read up to `max+1` bytes and reject when `len > max`; `io.LimitReader` alone returns EOF at the
  limit and can hide truncation.
- Use `io.ReadFull` for fixed-size headers and check `io.ErrUnexpectedEOF`; never read a length field and allocate it
  without a bound.
- Use `os.Open`/`Root.Open` and `defer f.Close()`; check close errors on writes where durability matters. Do not ignore
  write errors because deferred close returned nil.
- `bufio.Reader` reduces syscalls; set scanner buffer limits deliberately (`bufio.Scanner.Buffer`) for long lines and
  check `scanner.Err()`.
- Prefer streaming transforms (`io.Copy`, `io.CopyN`) over reading whole files; verify the copied byte count where size
  matters.

## Writing and atomic replacement

```go
tmp, err := os.CreateTemp(dir, ".tmp-*")
if err != nil {
	return fmt.Errorf("create temp: %w", err)
}
tmpName := tmp.Name()
defer func() { _ = os.Remove(tmpName) }()

if err := tmp.Chmod(0o600); err != nil {
	_ = tmp.Close()
	return err
}
if _, err := tmp.Write(data); err != nil {
	_ = tmp.Close()
	return fmt.Errorf("write temp: %w", err)
}
if err := tmp.Sync(); err != nil {
	_ = tmp.Close()
	return fmt.Errorf("sync temp: %w", err)
}
if err := tmp.Close(); err != nil {
	return fmt.Errorf("close temp: %w", err)
}
if err := os.Rename(tmpName, finalPath); err != nil {
	return fmt.Errorf("rename temp: %w", err)
}
```

- On Unix, `os.Rename` is atomic within the same filesystem; the standard library warns that on non-Unix platforms it is
  not an atomic operation even within the same directory. Put the temp file in the destination directory, create with
  `O_EXCL` semantics (`CreateTemp` does), and clean up on every failure path.
- `Sync` before `Rename` when power-loss durability matters; directory sync may be needed on some filesystems. Do not
  overclaim durability across filesystems.
- Permissions: `os.WriteFile` only applies `perm` on creation and is affected by umask; explicitly `Chmod` or open with
  the intended mode when secrets are involved. Never leave a permissive temp file before chmod.
- Replace files by rename, not truncate-in-place, when readers may see partial contents. Preserve ownership/permissions
  deliberately across replacement.
- Avoid `os.Remove` after a failed rename deleting the old file; scope cleanup to the temp name only.

## Concurrent access and errors

- `os.File` methods are safe for concurrent use, but offset-based `Read`/`Write` interleaving can surprise; use
  `ReadAt`/`WriteAt` or a mutex for framing.
- Do not use a shared `*os.File` offset for independent request handlers; open separate descriptors or use positioned
  I/O.
- Check `errors.Is(err, os.ErrNotExist)`, `fs.ErrPermission`, and timeout errors explicitly; wrap with `%w` and preserve
  the sentinel.
- Handle short writes/reads and `io.EOF`; `io.Copy` loops correctly, while raw `Write` may write fewer bytes.
- Close files on every early return; use `defer` and avoid deferring inside a long-running loop without scoping.

## Bad to good

```go
// Partial: imports context, os, os/exec, path/filepath; ctx is the caller's cancellation.
// Bad: string-concatenated shell command, unbounded path join, ignored open/close errors.
func convert(ctx context.Context, dir, name string) error {
	out, err := exec.Command("sh", "-c", "convert "+name+" out.png").Output()
	_ = out
	if err != nil {
		return err
	}
	f, _ := os.Open(filepath.Join(dir, name))
	defer func() { _ = f.Close() }()
	return nil
}
```

```go
// Partial: imports context, fmt, io, os, os/exec, path/filepath.
// Good: Root-confined input, temp output, checked close/sync, then rename.
func convert(ctx context.Context, dir, name string) error {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()

	f, err := root.Open(name)
	if err != nil {
		return err
	}
	defer func() { _ = f.Close() }()

	tmp, err := os.CreateTemp(dir, ".convert-*.png")
	if err != nil {
		return err
	}
	tmpName := filepath.Base(tmp.Name())
	defer func() {
		_ = root.Remove(tmpName) // no-op after a successful rename
		_ = tmp.Close()
	}()

	// The child reads stdin and writes stdout; never hand it f.Name().
	cmd := exec.CommandContext(ctx, "convert", "-", "png:-")
	cmd.Stdin = f
	cmd.Stdout = tmp
	cmd.Stderr = io.Discard
	if err := cmd.Run(); err != nil {
		return fmt.Errorf("convert %s: %w", name, err)
	}
	if err := tmp.Sync(); err != nil {
		return fmt.Errorf("sync %s: %w", name, err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("close %s: %w", name, err)
	}
	if err := root.Rename(tmpName, "out.png"); err != nil {
		return fmt.Errorf("rename output for %s: %w", name, err)
	}
	return nil
}
```

## Checklist

- [ ] Files/descriptors close on every path; write-path close errors are checked and bounded reads check the overflow
      byte.
- [ ] Atomic writes use a same-directory temp file, `Sync`, `Close`, `Rename`, and scoped cleanup; durability claims are
      honest.
- [ ] Permissions are explicit (`0600` secrets, `0644` public), temp files are not permissive, and umask effects are
      understood.
- [ ] Buffered writes flush and errors are checked; partial writes/reads and `io.EOF` are handled.
- [ ] Concurrent file access uses positioned I/O or locking; `Stat`/`Lstat` and sentinel errors are deliberate.
- [ ] Tests cover partial writes, permissions/umask, missing files, temp cleanup, symlink handling, and write durability
      where required.

## Related references

- Read `paths-and-confinement.md` for `os.Root`, filename validation, and platform path rules.
- Read `../data-json-io/data-json-io.md` for bounded I/O, streaming decoders, and JSON edge cases.

## Sources

- [`os`](https://pkg.go.dev/os)
- [`io`](https://pkg.go.dev/io), [`bufio`](https://pkg.go.dev/bufio)
- [`os.File`](https://pkg.go.dev/os#File)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
