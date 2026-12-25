# Paths and Confinement

## Read this when

Confining user-controlled paths, validating filenames, using
`os.Root`/`os.OpenInRoot`, choosing lexical checks, walking trees with `io/fs`,
or handling Windows/multiplatform path rules.

**Version:** Go 1.27.x. `os.Root`/`os.OpenInRoot` are Go 1.24+; Go 1.25 added
`Root` methods such as `ReadFile`, `WriteFile`, `Rename`, and `Symlink`.
`filepath.IsLocal` is Go 1.20+ and `filepath.Localize` is Go 1.23+.

## Hard rules

- Treat every user-controlled path, filename, and archive entry as untrusted.
  Confine filesystem access with `os.Root`/`os.OpenInRoot`, not string prefix
  checks.
- `filepath.Clean`, `IsLocal`, and `Localize` are lexical checks only. They are
  useful for display or non-adversarial input, never a substitute for `Root`
  against symlink or TOCTOU races.
- Do not treat `os.Root` as a complete sandbox: it does not block mount points,
  device files, `/proc` special files, or every platform limitation. Combine
  with allowlists, regular-file checks, and size limits.
- Reject filenames with NUL bytes, empty names, or absurd lengths; reject hidden
  or control names when the contract requires it.
- Use `filepath.Join`/`filepath.Clean` for local paths, `path` for slash paths,
  and `net/url` for URL paths; never concatenate separators or parse filesystem
  platform roots by hand—use `filepath` helpers.
- Do not use `os.Root` for CLI output paths intended to reach anywhere on the
  filesystem; resolve those deliberately with `filepath.Clean`/`Abs`.
- Use `filepath.WalkDir`/`fs.WalkDir` for trees and `io/fs` interfaces for
  reusable filesystem code (`fs.FS`). `embed` is for build-time assets, not
  runtime file reads.

## Root-confined access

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
  a directory; names may reference the directory itself (`"."`). Use
  `os.OpenInRoot(dir, name)` for one file.
- `os.Root` methods follow symbolic links only when the link stays inside the
  root and reject absolute symlink targets; they are safe for concurrent use.
- `os.Root` is not a complete sandbox (Go 1.27 docs): it does not prohibit
  traversal of filesystem boundaries, Linux bind mounts, `/proc` special files,
  or access to Unix device files. On Unix, `Root.Chmod`, `Root.Chown`, and
  `Root.Chtimes` race if the target changes to a symlink during the operation;
  prefer descriptor-based operations on an already-open file where supported or
  verify the target.
- Platform differences: on Windows, reserved device names such as `NUL`/`COM1`
  are rejected; on `GOOS=js`, symlink validation has TOCTOU gaps; on
  `GOOS=plan9`/`js`, roots track names rather than descriptors; WASI preview 1
  lacks `Root.Chmod`.
- `Root.FS()` exposes an `fs.FS` view for reuse, but check how `fs.FS` logical
  names map to root-relative names before mixing APIs.
- Do not use `Root` for CLI output paths intended to reach anywhere on the
  filesystem; resolve those deliberately with `filepath.Abs`/`Clean` and
  document the trust boundary.

## Filenames and platform paths

- Validate filenames before joining: reject NUL, empty, absolute paths, volume
  names, and `..` components where the contract requires a single leaf name.
- On Windows, handle drive/UNC roots, case-insensitivity, trailing dots/spaces,
  and reserved names deliberately; test with `filepath` helpers and Windows CI
  when supported.
- Use `filepath.FromSlash`/`ToSlash` at OS boundaries and `path.Clean` for
  slash-separated virtual paths; do not mix them.
- Treat symlinks explicitly: `Stat` follows, `Lstat` does not. For a confinement
  check, rely on `Root` rather than `Lstat` followed by open (TOCTOU).
- Reject or handle archive entries (`../`, absolute paths, symlinks) before
  extracting; never let a tar/zip entry choose an absolute destination.

## Filesystem trees and tests

- Use `fs.WalkDir`/`filepath.WalkDir`; check the walk error and do not follow
  directory symlinks unintentionally (`os.Root.FS` can provide confined walks).
- Use `io/fs` interfaces for reusable code and `fs.ValidPath` for slash-separated
  FS names; test with `fstest.MapFS`.
- Tests cover traversal (`..`, absolute paths, NUL), escaping and internal
  symlinks, special/device files where feasible, Windows reserved names when
  supported, permission errors, and concurrent root use.
- Confinement tests should assert both denial and that legitimate nested paths
  still work; log rejected attempts without echoing sensitive absolute paths.

## Checklist

- [ ] User paths are confined with `os.Root`/`OpenInRoot`; lexical checks are
      not treated as symlink safety.
- [ ] Root limitations (mounts, `/proc`, devices, Unix metadata races, `js`/
      `plan9`/WASI differences) are documented and mitigated.
- [ ] Filenames reject NUL/empty/absurd lengths and platform-reserved names;
      local vs slash paths use the right package.
- [ ] Symlinks are handled via `Root`/`Lstat` deliberately; archive entries are
      validated before extraction.
- [ ] `io/fs`, `WalkDir`, and `embed` are used for their intended boundaries.
- [ ] Tests cover traversal, symlink escape/internal links, permissions, and
      platform-specific path rules.

## Related references

- Read `../security/trust-boundaries.md` for path traversal, symlink, and
  untrusted-input boundaries.
- Read `file-io-and-atomicity.md` for safe opening, permissions, atomic writes,
  and descriptor lifecycle.

## Sources

- [`os.Root`](https://pkg.go.dev/os#Root)
- [`os.OpenInRoot`](https://pkg.go.dev/os#OpenInRoot)
- [`filepath`](https://pkg.go.dev/path/filepath)
- [`io/fs`](https://pkg.go.dev/io/fs)
- [Traversal-resistant file APIs](https://go.dev/blog/osroot)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
