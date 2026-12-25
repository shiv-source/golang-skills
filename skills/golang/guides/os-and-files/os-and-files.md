# OS, Files, and Processes

## Read this when

Reading or writing files, handling paths/permissions, atomic writes, temp files,
symlinks, `os.Root`/`os.OpenInRoot`, `io/fs`, environment variables, signals, or
running child processes.

**Version:** Go 1.27.x. Go 1.24 added `os.Root`/`os.OpenInRoot`; Go 1.25
expanded `Root` methods (`ReadFile`, `WriteFile`, `Rename`, `Symlink`, ...), all
available in Go 1.27.x. `filepath.IsLocal` is Go 1.20+; `filepath.Localize` is
Go 1.23+.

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
  escaping symlinks but is not a complete sandbox (see the path leaf).
- Use `os.Getenv`/`os.LookupEnv` only through a typed configuration layer
  (`../configuration/configuration.md`), not scattered across packages.
- Cancel child processes with a context; set timeouts and avoid leaking
  goroutines waiting on pipes/stdin. Kill process trees where required.
- Do not use `os.Exit`/`log.Fatal` in library code; return errors to `main`.

## Route this topic

| Task or need                                                                                         | Read                                                 |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Path confinement with `os.Root`, lexical vs symlink checks, platform limits, `io/fs`, platform paths | [paths-and-confinement.md](paths-and-confinement.md) |
| Bounded reads/streams, atomic rename/sync, permissions, buffering, Stat/Lstat, Bad/Good              | [file-io-and-atomicity.md](file-io-and-atomicity.md) |
| Env config boundary, `exec.CommandContext`/process groups, bounded output, signals, shutdown         | [processes-and-signals.md](processes-and-signals.md) |

Load the hub plus one leaf; add a second leaf only for a cross-layer review.

## Related references

- Read `../security/security.md` for trust boundaries, path confinement, and
  secrets.
- Read `../data-json-io/data-json-io.md` for bounded I/O, JSON, and UUID
  handling.

## Sources

- [`os`](https://pkg.go.dev/os)
- [`os/exec`](https://pkg.go.dev/os/exec)
- [`io/fs`](https://pkg.go.dev/io/fs)
- [`os/signal`](https://pkg.go.dev/os/signal)
- [Traversal-resistant file APIs](https://go.dev/blog/osroot)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
