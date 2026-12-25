# OS, Files, and Processes

## Read this when

Reading or writing files, handling paths/permissions, atomic writes, temp files,
symlinks, `os.Root`/`os.OpenInRoot`, `io/fs`, environment variables, signals, or
running child processes.

**Version:** Go 1.27.x. Go 1.24 added `os.Root`/`os.OpenInRoot`; Go 1.25
expanded `Root` methods (`ReadFile`, `WriteFile`, `Rename`, `Symlink`, ...),
all available in Go 1.27.x. `filepath.IsLocal` is Go 1.20+;
`filepath.Localize` is Go 1.23+.

## Hard rules

- Treat every user-controlled path, filename, environment value, and command
  argument as untrusted data (`../security/security.md`). Confine paths with
  `os.Root`/`os.OpenInRoot`; `filepath.Clean` plus a prefix and `IsLocal`/
  `Localize` are lexical checks only and do not stop symlink/TOCTOU races.
- Never pass untrusted input to a shell. Use `exec.CommandContext` with argument
  slices, never `sh -c` or string concatenation.
- Close every file/descriptor on all paths; check `Close` when write durability
  matters. Bound reads of untrusted files/streams with `io.LimitReader`.
- Write atomically when a partial file is dangerous: temp file in the same
  directory, `Sync`, `Close`, then `Rename`; clean up temp files on failure.
- Set permissions explicitly: `0600` for secrets, `0644` for public files, and
  `0750`/`0700` for restricted directories. Respect `umask` expectations.
- Do not follow symlinks for security-sensitive writes; `os.Root` blocks
  escaping symlinks but is not a complete sandbox (see below).
- Use `os.Getenv`/`os.LookupEnv` only through a typed configuration layer
  (`../configuration/configuration.md`), not scattered across packages.
- Cancel child processes with a context; set timeouts and avoid leaking
  goroutines waiting on pipes/stdin. Kill process trees where required.
- Do not use `os.Exit`/`log.Fatal` in library code; return errors to `main`.

## Paths and confinement

```go
root, err := os.OpenRoot(uploadDir)
if err != nil {
	return err
}
defer func() { _ = root.Close() }()

f, err := root.Open(name)
if err != nil {
	return err
}
defer func() { _ = f.Close() }()
```

- `os.Root` blocks `..` and escaping symlink traversal for operations rooted at
  a directory. Use `os.OpenInRoot(dir, name)` for one file.
- `filepath.IsLocal`/`Localize` validate lexical locality only; useful for
  display or when local attackers are out of scope, never a substitute for
  `Root` against symlink races.
- `os.Root` is not a complete sandbox: it does not block mount points, device
  files, `/proc` special files, or platform limits (`GOOS=js` symlink TOCTOU,
  Plan 9 lexical semantics). On Unix, `Root.Chmod`, `Root.Chown`, and
  `Root.Chtimes` can race if the target is replaced by a symlink during the
  operation; prefer descriptor-based operations on an already-open file where
  supported, or verify the target. Combine with allowlists,
  file-type/regular-file checks, and size limits.
- Do not use `Root` for CLI output paths intended to reach anywhere on the
  filesystem; resolve those deliberately with `filepath.Clean`/`Abs`.
- Use `filepath.Join`/`filepath.Clean` for local paths and `path` for slash
  paths; do not concatenate path separators. On Windows, handle drive/UNC
  roots and reserved names; test with `filepath` helpers.
- Validate filenames for NUL bytes, empty names, and absurd length; reject
  hidden/control names when the contract requires it.
- Use `filepath.WalkDir`/`fs.WalkDir` for trees and `io/fs` interfaces for
  reusable filesystem code (`fs.FS`). `embed` is for build-time assets, not
  runtime file reads.

## Reading, writing, and atomicity

- Use `os.ReadFile`/`os.WriteFile` for whole-file convenience only when size is
  bounded. For larger or untrusted files, stream with `io.LimitReader` and check
  the overflow byte.
- Use `os.CreateTemp` for temp files, then `Chmod`/write/sync/close/rename.
  Rename is atomic only within the same filesystem/directory.
- `Sync` before `Rename` when power-loss durability matters; directory sync may
  be needed on some filesystems. Do not overclaim durability.
- Use `bufio` for many small reads/writes; flush and check errors before close.
- `os.File` methods are safe for concurrent use, but offset-based `Read`/`Write`
  interleaving can surprise; use `ReadAt`/`WriteAt` or a mutex for framing.
- Handle partial writes; `io.Copy`/`bufio.Writer` loops on short writes.
- Clean up temp files and partial outputs on error paths; do not leave secrets
  in temp files with permissive permissions.
- Use `os.Stat`/`Lstat` deliberately; `Stat` follows symlinks, `Lstat` does not.
  Check `errors.Is(err, os.ErrNotExist)` and other sentinel errors.

## Environment, signals, and child processes

```go
cmd := exec.CommandContext(ctx, "git", "status", "--porcelain")
cmd.Dir = repoDir
cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0")
out, err := cmd.Output()
if err != nil {
	return fmt.Errorf("git status: %w", err)
}
```

- Use `exec.CommandContext` with a context timeout; by default cancellation kills
  only the direct child, not its descendants. Use `Cancel`/`WaitDelay` or a
  process group when helpers spawn children.
- Bound stdout/stderr capture when output can be large; `cmd.Output()` buffers
  everything in memory. Use `cmd.StdoutPipe` with a limited reader or a temp
  file when large.
- Set `cmd.Env` explicitly when inheriting the environment could leak secrets;
  never pass secrets on command lines (visible in process listings). Prefer
  stdin/env or a file with `0600`.
- Validate executable names/paths and arguments; never build a shell string from
  input. If shell semantics are required, use an explicit constant shell and
  separate args, and document the risk.
- Handle signals in `main` with `signal.NotifyContext` for `SIGINT`/`SIGTERM`,
  cancel work, and shut down with a bounded timeout. Do not call `os.Exit` before
  cleanup completes.
- Working directory (`cmd.Dir`) and environment are part of the command contract;
  set them explicitly and test.
- For subprocess servers, wait for readiness rather than sleeping; health-check
  with context deadlines.

## Bad to good

```go
// Bad: string-concatenated shell command, unbounded path join, ignored close.
func convert(dir, name string) error {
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
// Good: Root-confined open/output, descriptor I/O, argument slice, checked errors.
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

	out, err := root.OpenFile("out.png", os.O_WRONLY|os.O_CREATE|os.O_TRUNC, 0o600)
	if err != nil {
		return err
	}
	defer func() { _ = out.Close() }()

	// The child reads stdin and writes stdout; never hand it f.Name().
	cmd := exec.CommandContext(ctx, "convert", "-", "png:-")
	cmd.Stdin = f
	cmd.Stdout = out
	cmd.Stderr = io.Discard
	if err := cmd.Run(); err != nil {
		return fmt.Errorf("convert %s: %w", name, err)
	}
	if err := out.Sync(); err != nil {
		return fmt.Errorf("sync %s: %w", name, err)
	}
	return nil
}
```

## Checklist

- [ ] User paths are confined with `os.Root`/`OpenInRoot`; lexical checks are
      not treated as symlink safety.
- [ ] Files/descriptors close on every path; reads are bounded; writes are
      atomic where partial output is dangerous.
- [ ] Permissions are explicit (`0600` secrets, `0644` public); temp files are
      cleaned up.
- [ ] Child processes use argument slices and `exec.CommandContext`; output is
      bounded and env/cwd are deliberate.
- [ ] Signals cancel work and shutdown is bounded; no `os.Exit` in libraries.
- [ ] Error checks use `errors.Is` for `os.ErrNotExist`/permission/timeouts.
- [ ] Tests cover traversal, symlinks, permissions, partial writes, and timeouts.

## Related references

- Read `../security/security.md` for trust boundaries, path confinement, and secrets.
- Read `../data-json-io/data-json-io.md` for bounded I/O, JSON, and UUID handling.

## Sources

- [`os`](https://pkg.go.dev/os)
- [`os/exec`](https://pkg.go.dev/os/exec)
- [`io/fs`](https://pkg.go.dev/io/fs)
- [`os/signal`](https://pkg.go.dev/os/signal)
- [Traversal-resistant file APIs](https://go.dev/blog/osroot)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
