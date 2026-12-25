# Cobra CLI UX and interface rules

## Read this when

Designing/reviewing user-facing CLI behavior: grammar, help/version/errors,
stdout/stderr modes, TTY/color/progress, prompts, exit codes, idempotence,
secrets/telemetry, or CLI evolution.

**Version:** Go 1.27.x, Cobra v1.10.2 (verified 2026-12-25). Adapted from
`cli.style` 56 principles (2026), CLI Spec Go, and Unix conventions. Defaults
only where the repository has no convention.

## Hard rules

- Repository conventions win; do not rewrite existing grammar/output/exit codes
  merely to match these defaults.
- stdout is data; stderr holds diagnostics, progress, prompts, errors. Never mix
  logs/progress into machine-readable stdout.
- Every prompt/confirmation has a non-interactive flag equivalent; never hang on
  stdin without a TTY.
- Never put secrets in arguments; never change files/dotfiles unasked.
- Machine output and exit codes are API: add compatibly, never silently rename/
  remove/retype fields or codes.

## Grammar

- Commands are sentences: subject/verb/target/modifier
  (`app project restart prod-2 --preview`).
- Subcommands, not mode flags; split conflicting modes into separate commands.
  Collapse mutually exclusive choices into one valued flag.
- Few verbs, many nouns (`create/get/list/delete/run/preview` across resources).
- Target positional; options named flags. Never put optional positional before
  required or vary positional meaning; ambiguous `3`/`true` becomes a flag.
- Honor `--` (everything after is data, even `-`). When flags coexist
  (`--quiet`/`--verbose`), document precedence instead of failing.
- Long flags for scripts/docs; short for typing (`-h`, `-v`, `-q`, `-y`, `-o`),
  one meaning per app.

## Configuration and outcomes

- Precedence is a contract: document/inspect flags > env > project/user/system
  config > defaults; never print secrets; expose value provenance where
  feasible.
- Lifespan decides layer: flag=run, env=shell/CI, project=repo, user=person,
  system=machine; use platform paths (`XDG_CONFIG_HOME`, macOS Application
  Support, `%APPDATA%`), cache separate.
- Run with no config: sensible defaults make fresh install useful; config files
  optimize, never required; missing optional file fine, malformed file errors.
- Read stdin when no input file; write data stdout instead of choosing files;
  compose with pipes.
- Name outcomes, not mechanism: `--preview` > `--dry-run`, `--overwrite` >
  `--force`, `--fresh` > `--no-cache-write`; one word when possible.
- Show the actual change/delta, not “would create 3 resources”.
- Idempotent or refuse: rerun safely reaches same state or fails cleanly; no
  half-applied state (atomic temp+rename).
- Match confirmation to consequence: undoable run immediately; recoverable
  support `--preview`; destructive confirm once (`y/N` TTY, `--yes`);
  catastrophic print blast radius and require `--confirm <target>`, never
  blanket `--yes`.
- Do only what the name promises: `status` does not rotate tokens, refresh
  caches, or send hidden telemetry.

## Legibility

- Recognition over recall: complete subcommands, flags, and live resource names;
  list valid choices whenever an option has a fixed set.
- Self-documenting: generate help, completions, man pages, and machine schema
  from one command tree so they cannot drift.
- Put three copyable examples in every command's help: common path, preview or
  modifier path, and scripted/piped path.
- Help everywhere: bare app prints help and exits `0`; `help`/`-h`/`--help` at
  every level exits `0`; invalid usage prints error+hint on stderr and exits
  `2`.
- Version/capability queryable: `version` prints version, commit, platform (and
  `--json` for scripts); help/schema/version describe the same binary.
- End help with where to go next: docs URL and bug-report link.

## Output and streams

- stdout pure data; stderr logs/warnings/progress/prompts/errors; telemetry
  keeps stdout clean.
- Print less: terse by default, `--verbose` expands; no step narration.
- Machine output is a mode, not fallback: `--json`/`--output json` on every data
  command, including structured stderr errors; derive human/machine from the
  same values.
- Say little on success: print produced data or nothing.
- Color is enhancement, never information: word/symbol carries status; disable
  when non-TTY, `NO_COLOR`, or `--no-color`.
- Progress on stderr only for TTY; otherwise one milestone line or nothing; no
  spinners in logs.
- Slow waits say what/why on stderr, update phases, accept `--timeout`.
- Empty result exits `0`: TTY explains/ suggests next; `--json` emits `[]`
  (slices initialized); piped plain emits zero lines.
- Line-oriented plain output: one record/line, stable order; tables for
  terminals, lines for pipes.
- Stream results as obtained (`logs tail | grep --line-buffered`); no partial
  JSON unless documented.

## Interaction

- Every prompt/confirmation/editor/pager has a flag equivalent; confirmations
  support `--yes`; never open editor/pager unasked.
- Detect TTY per stream (stdout/stderr separately): redirected stdout + TTY
  stderr gets clean data + live display; no TTY gets plain uncolored
  data/motion.
- TTY humans get prompted only for omitted required values, never re-asked;
  print equivalent non-interactive command afterward.
- CI/agents (no TTY, `TERM=dumb`) fail fast exit `2` naming missing flag; never
  block on stdin.
- Interrupt/Ctrl-C (SIGINT): clean temp/partial/raw terminal, exit `130`; honor
  first interrupt. Use `143` for SIGTERM when distinguished.

## Failure, time, and trust

- Fail forgivingly: suggestions for near-miss subcommands/flags and aliases for
  renames.
- Errors say what to do next: what failed, why, fixing command/flag; one
  sentence first in user terms; details/stack traces/request IDs beneath or
  `--verbose`.
- Exit codes are API: `0` success (including empty), `1` runtime, `2`
  usage/flags, `3` auth/permission, `4` not found, `5` conflict/precondition;
  define once, document, never renumber; distinguish not-found from network for
  retries.
- JSON errors: stable stderr object with code, message, remediation
  (`run`/hint).
- Crashes ask to be reported: state it is our bug, print version/platform/
  command, link issue URL; distinguish user mistake from crash.
- Add, don't subtract (aliases/old flags work; scripts/agents are API).
  Deprecate with date + exact replacement and stderr warning during the window.
  Machine format: adding fields safe; removing/renaming/retyping/reordering
  needs versioning.
- Trust: secrets never in arguments (process list/history/CI/agent transcripts);
  use file path, stdin, env, or OS keychain; disclose telemetry/network with
  env+flag opt-out; write only where asked (config/cache/state or explicit
  paths); never edit shell profiles; print completion instructions.
- Distribution briefly: prefer a single self-contained binary; document written
  paths so removal is as easy as installation.

## Common mistakes

| Do not write                           | Write                                                     |
| -------------------------------------- | --------------------------------------------------------- |
| `app deploy --rollback --to-version 3` | `app deploy rollback 3`                                   |
| Logs/progress on stdout                | stdout data; logs/progress/prompts/errors on stderr       |
| `Successfully completed operation`     | Print produced result or nothing                          |
| Prompt only, hangs in CI               | Flag equivalent; no TTY fails fast exit 2                 |
| `Error: unauthorized`                  | Actionable error + `run: app auth login --cluster prod-2` |
| `--token <redacted>`                   | `--token-file`, `--token-stdin`, env, or keychain         |
| Auto-editing `~/.zshrc`                | Print completion script/instructions                      |
| Arbitrary timestamped JSON fields      | Stable names/types; add fields, version breaks            |

## Checklist

- [ ] Subcommands/few verbs; target positional; `--` honored; help has 3
      examples; version/capability queryable; docs/bug footer.
- [ ] stdout/stderr split; `--json` incl. errors; TTY-aware color/progress;
      empty/line-oriented/streaming output.
- [ ] Prompt/confirmation flags; TTY per stream; non-TTY exit 2; interrupt
      cleanup 130; actionable errors + exit table + JSON error + crash report.
- [ ] Atomic writes, idempotence/preview/confirmation matching consequences,
      dated deprecation, stable machine format, secrets outside argv/redacted,
      telemetry opt-out, writes only requested paths.

## Related references

- Read `commands.md` for help, error, and exit-code implementation.
- Read `completion-and-docs.md` for generated help, completion, and docs.

## Sources

- [CLI Style — 56 principles (© 2026 Steve Francia)](https://cli.style/)
- [The CLI Spec: Go (cobra) guide (© 2026)](https://clispec.dev/guide/go/)
- [Cobra documentation](https://cobra.dev/docs/)
- [spf13/go-skills cobra-viper](https://github.com/spf13/go-skills/blob/main/cobra-viper/SKILL.md)
- [GitHub CLI main](https://github.com/cli/cli/blob/trunk/internal/ghcmd/cmd.go)
