# Processes and Signals

## Read this when

Reading environment configuration at the process boundary, running child
processes with `os/exec`, bounding command output, handling signals, or shutting
down a process with a bounded grace period.

**Version:** Go 1.27.x. Standard-library `os/exec`, `os/signal`, and `context`;
`Cmd.Cancel`/`WaitDelay` have been available since Go 1.20.

## Hard rules

- Use `os.Getenv`/`os.LookupEnv` only through a typed configuration layer
  (`../configuration/configuration.md`), not scattered across packages.
- Never pass untrusted input to a shell. Use `exec.CommandContext` with argument
  slices, never `sh -c` or string concatenation.
- Cancel child processes with a context; set timeouts and avoid leaking
  goroutines waiting on pipes/stdin. Kill process trees where required.
- Do not use `os.Exit`/`log.Fatal` in library code; return errors to `main`.
- Bound stdout/stderr capture when output can be large; `cmd.Output()` buffers
  everything in memory.
- Set `cmd.Env` explicitly when inheriting the environment could leak secrets;
  never pass secrets on command lines.
- Handle signals in `main` with `signal.NotifyContext` for `SIGINT`/`SIGTERM`,
  cancel work, and shut down with a bounded timeout. Do not call `os.Exit`
  before cleanup completes.

## Running commands

```go
cmd := exec.CommandContext(ctx, "git", "status", "--porcelain")
cmd.Dir = repoDir
cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0")
out, err := cmd.Output()
if err != nil {
	return fmt.Errorf("git status: %w", err)
}
```

- Use `exec.CommandContext` with a context timeout; by default cancellation
  kills only the direct child, not its descendants. Set `Cmd.Cancel` to kill a
  process group or otherwise terminate the tree, and `Cmd.WaitDelay` to bound
  how long `Wait` waits for I/O pipes after cancellation.
- Bound stdout/stderr capture when output can be large; `cmd.Output()` buffers
  everything in memory. Use `cmd.StdoutPipe` with a limited reader or a temp
  file when large, and always drain/wait to avoid goroutine leaks.
- Set `cmd.Env` explicitly when inheriting the environment could leak secrets;
  never pass secrets on command lines (visible in process listings). Prefer
  stdin/env or a file with `0600`.
- Validate executable names/paths and arguments; never build a shell string from
  input. Use `exec.LookPath` or an explicit path when PATH lookup is part of the
  threat model; resolve and validate it deliberately.
- If shell semantics are required, use an explicit constant shell and separate
  args, and document the risk. Do not interpolate untrusted values into the
  script.
- Working directory (`cmd.Dir`) and environment are part of the command
  contract; set them explicitly and test. On Unix, `cmd.Dir` may affect the
  child's `PWD` semantics; do not assume a symlinked path is preserved as
  written.

## Pipes, cancellation, and cleanup

- Start with `cmd.Start()`, then wait exactly once with `cmd.Wait()`; inspect
  both errors. `Run`/`Output` combine them, but custom `StdoutPipe`/`StdinPipe`
  usage requires explicit ordering.
- When using `StdoutPipe`/`StderrPipe`, read/drain them to completion before
  calling `Wait`; `Wait` closes those pipes after the command exits. It is
  incorrect to call `Wait` before all reads complete (and incorrect to call
  `Run` with `StdoutPipe`). Close `StdinPipe` when the child needs EOF; `Wait`
  closes it after exit. Bounded `WaitDelay` limits how long `Wait` waits for the
  child after cancellation and for I/O pipes after cancellation/child exit.
- Set a timeout on the command context or parent request; a long-running child
  must observe cancellation or be killed with a documented grace period.
- Capture stderr separately if you need diagnostics; log it with context and
  redaction, never full environment or secrets.
- For subprocess servers, wait for readiness rather than sleeping; health-check
  with context deadlines and stop the process on shutdown.
- Tests cover timeout/cancellation, descendants/process groups, large output,
  missing executable, non-zero exit, env/cwd behavior, and cleanup.

## Signals and graceful shutdown

```go
ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
defer stop()

// Pass ctx to servers/workers; after it is done, shut down with a deadline.
```

- Use `signal.NotifyContext` in `main` for `SIGINT`/`SIGTERM`; call `stop` to
  release resources. `context.Cause(ctx)` describes the signal that canceled it.
- After cancellation, stop accepting work, cancel in-flight requests, wait for
  workers with a bounded timeout, then return an exit code; do not call
  `os.Exit` before cleanup.
- Do not intercept signals in libraries; expose `context.Context` and return
  errors to `main`.
- Second signals may force exit; document the intended emergency behavior.
- Test graceful shutdown with a fake signal/context and a handler that blocks
  until canceled; assert bounded wait and cleanup.

## Checklist

- [ ] Env is read only through the typed config layer; subprocess env/cwd are
      explicit and tested.
- [ ] Commands use `exec.CommandContext` with argument slices, validated
      executable/args, and bounded stdout/stderr capture.
- [ ] Cancellation kills descendants via `Cancel`/process group and `WaitDelay`
      bounds pipe waits; output pipes are read to completion before `Wait`, and
      `StdinPipe` closes when the child needs EOF.
- [ ] Signals use `signal.NotifyContext` in `main`; shutdown cancels work and
      waits within a deadline; no `os.Exit` in libraries.
- [ ] Error wrapping/logging preserves cause without leaking secrets/env.
- [ ] Tests cover cancellation/timeouts, large output, missing binary, non-zero
      exit, child cleanup, and graceful shutdown.

## Related references

- Read `../configuration/typed-config.md` for typed env parsing, defaults, and
  validation at the process boundary.
- Read `../context/context.md` for cancellation causes, deadlines, and
  propagating shutdown to goroutines.

## Sources

- [`os/exec`](https://pkg.go.dev/os/exec)
- [`os/signal`](https://pkg.go.dev/os/signal)
- [`os`](https://pkg.go.dev/os)
- [`context`](https://pkg.go.dev/context)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
