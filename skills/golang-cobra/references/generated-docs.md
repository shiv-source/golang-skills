# Generated CLI documentation

## Read this when

Generating Markdown, Man, ReST, or YAML docs from a Cobra command tree for humans or LLMs, wiring a docs generator into
CI, or exposing a machine capability schema.

**Version:** Go 1.27.x only. Cobra v1.10.2 (published 2025-12-04 UTC; verified 2026-12-26), including
`github.com/spf13/cobra/doc`.

## Hard rules

- Documentation comes from the command tree; never hand-maintain a second command/flag list or edit generated pages.
- Set `root.DisableAutoGenTag = true` for stable footers, and for Man pages also set a fixed `GenManHeader.Date` (or
  `SOURCE_DATE_EPOCH`) and `Source`; regenerate in CI with a drift check.
- Give commands concrete `Short`/`Long`/`Example`; docs cannot invent intent.
- Emit one file per available command; keep filenames and slugs stable and predictable.
- Keep capability schema optional and only for machine consumers; test that every visible runnable command is declared.

## Generated documentation

Use `github.com/spf13/cobra/doc` in a small docs generator program (often `internal/tools/docgen` or `go generate`):

```go
root.DisableAutoGenTag = true // stable HISTORY footer; set Man header date separately
if err := doc.GenMarkdownTree(root, "docs/cli"); err != nil {
	return err
}
```

- Generators: `GenMarkdown`/`GenMarkdownCustom` and `GenMarkdownTree`/`GenMarkdownTreeCustom` (front matter/link
  handler), `GenMan`/`GenManTree`/`GenManTreeFromOpts` (with `GenManHeader`), `GenReST`/`GenReSTCustom`/
  `GenReSTTree`/`GenReSTTreeCustom`, and `GenYaml`/`GenYamlCustom`/`GenYamlTree`/`GenYamlTreeCustom`. Emit one file per
  available command; Cobra writes the usage line for runnable commands, synopsis from `Long`, examples, and local and
  inherited flags, and skips hidden/deprecated commands and additional help topics. Markdown/ReST/Man omit
  hidden/deprecated flags; YAML (`GenYaml*`) includes them because `genFlagResult` walks all flags, so filter or avoid
  YAML docs when hidden flags are sensitive.
- `DisableAutoGenTag` is a `Command` field; generation propagates it from ancestors for HISTORY/Markdown/ReST footers.
  `GenMan` calls `fillHeader` before ancestor propagation, so a descendant Man page still gets the default `Source`; set
  `GenManHeader.Date` (or `SOURCE_DATE_EPOCH`) and `Source` explicitly for deterministic Man output.
- For static sites/LLM indexes, `GenMarkdownTreeCustom` can add YAML front matter (`title`, `slug`, `description`)
  through `filePrepender` and rewrite links with `linkHandler`. Keep filenames stable and predictable; regenerate in CI
  and fail on drift.
- Make `Long` explain what/why (not just “manages X”); make `Example` concrete. `GroupID` affects help output, not
  `cobra/doc` output: tree traversal follows `Commands()` order, while SEE ALSO entries are explicitly sorted by name
  independent of `EnableCommandSorting`.
- Do not hand-edit generated pages; regenerate from the definition. Commit generated docs only if the repository already
  tracks generated docs; otherwise generate during docs build.
- LLM-friendly docs: one command per file, stable H2/H3 sections, concrete examples showing I/O, short `Short` text, and
  a hand-written index/`llms.txt` pointing to the command pages. Avoid timestamps or environment-dependent text.

## Capability introspection

For agent CLIs, optionally add `schema --json` walking the tree (`root.Commands()`/`VisitParents`) with invocable
commands, args, global flags, and error/exit codes. Keep a declarations table (effects, cardinality, output kind) and
test every visible runnable command is declared; use only with a machine consumer.

## Common mistakes

| Do not write                                               | Write                                                                                               |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Hand-written command/flag docs                             | Generate from the command tree                                                                      |
| Timestamped generated docs committed every build           | Set `root.DisableAutoGenTag = true`, fixed Man header `Date`/`Source`; regenerate deterministically |
| Assuming `GroupID` reorders generated docs                 | Rely on doc generator order/SEE ALSO; set groups for help                                           |
| Hand-editing generated pages                               | Fix `Use`/`Short`/`Long`/`Example` and regenerate                                                   |
| Expecting hidden/deprecated commands in generated docs     | Keep intentional interfaces visible; Cobra omits hidden/deprecated                                  |
| `cobra/doc` globals or `DisableAutoGenTag` only on a child | Set `root.DisableAutoGenTag = true`; use one docs generator entry point                             |

## Checklist

- [ ] `root.DisableAutoGenTag = true`, fixed Man header `Date`/`Source`, stable filenames/slugs, and CI drift checking
      in place.
- [ ] Generated output matches command definitions (`Use`, `Short`, `Long`, `Example`, flags); hidden/deprecated entries
      are omitted where required (Markdown/ReST/Man; check YAML separately).
- [ ] One file per available command; no hand-edited generated pages; generated docs committed only if already tracked.
- [ ] LLM docs use one command per file, stable sections, and a hand-written index; no timestamps or environment text.
- [ ] Optional capability schema covers every visible runnable command and is tested.

## Related references

- Read `commands.md` for command metadata, groups, and deprecation.
- Read `help-and-completion.md` for help text and shell completion from the same tree.

## Sources

- [Cobra package documentation](https://pkg.go.dev/github.com/spf13/cobra)
- [`cobra/doc` package](https://pkg.go.dev/github.com/spf13/cobra/doc)
- [Working with Commands](https://cobra.dev/docs/how-to-guides/working-with-commands/)
- [Generate LLM-Ready CLI Docs](https://cobra.dev/docs/how-to-guides/clis-for-llms/)
- [Cobra releases](https://github.com/spf13/cobra/releases)
- [spf13/go-skills cobra-viper advanced reference](https://github.com/spf13/go-skills/blob/main/cobra-viper/references/cobra-advanced.md)
- [The CLI Spec: Go (cobra)](https://clispec.dev/guide/go/)
- [CLI Style](https://cli.style/)
