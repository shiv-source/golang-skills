# Go Source Tools

## Read this when

Parsing or rewriting Go source, type-checking with stdlib `go/*`, formatting source programmatically, extracting package
docs or examples, writing or reviewing doc comments, or configuring gopls.

**Version:** Go 1.27.x only. The `go/*` package family ships with the toolchain; Go 1.27 release notes list notable
changes in `go/constant`, `go/scanner`, `go/token`, and `go/types`. `gopls` is the official Go language server; doc
comment syntax is documented in [Go Doc Comments](https://go.dev/doc/comment).

## Hard rules

- Parse Go source with `go/parser` and a `go/token.FileSet`; never extract or rewrite Go syntax with regular expressions
  or string splitting beyond trivial detection. Keep one `FileSet` per parse unit so `token.Pos` maps back to
  `file:line:column`.
- The parser is deliberately lenient and accepts some programs the spec forbids (for example, multiple receiver
  entries). A successful parse is not proof of spec validity or type correctness; run `go/types` or the compiler and
  `go vet` before trusting the result.
- Assume ASTs and `token` data are not safe for concurrent mutation. Parse and type-check per goroutine, or protect
  shared trees; do not share mutable analysis state.
- Use `go/types` (`Config.Check`) for type information instead of AST heuristics; set `Config.GoVersion` to the module's
  `go` line so language-version checks match the code.
- Use `go/format` for canonical output; when a CI check must be stable across toolchains, run the versioned `gofmt`
  binary instead, as the `go/format` docs warn that formatting changes over time.
- Extract and parse doc comments with `go/doc` and `go/doc/comment`. Exported doc-comment content and deprecation policy
  are owned by `../api-design/api-design.md` and `../style-and-design/style-and-design.md`; format mechanics live here.
- Use stdlib `go/*` and the official `gopls` tool. Third-party analyzer frameworks and package loaders are outside core;
  select dependencies per `../ecosystem-packages/ecosystem-packages.md`.
- Bound input size and parse untrusted source in a subprocess when necessary; a hostile file can consume CPU, memory, or
  stack in the parser.

## Reading and rewriting source

```go
func parseFile(fset *token.FileSet, filename string, src []byte) (*ast.File, error) {
	f, err := parser.ParseFile(fset, filename, src, parser.ParseComments|parser.AllErrors)
	if err != nil {
		return nil, fmt.Errorf("parse %s: %w", filename, err)
	}
	return f, nil
}
```

- `ParseFile` reads one file at a time. Collect a package's files yourself so build constraints and module layout are
  respected (for example from `go list -json`); `go/parser` is not a module-aware package loader.
- `parser.ParseComments` populates `File.Comments` (required for `ast.IsGenerated` and doc extraction);
  `parser.AllErrors` reports more than the first errors; `parser.SkipObjectResolution` skips deprecated identifier
  resolution when you only need syntax.
- Traverse with `ast.Inspect` or `ast.Walk`, or use `ast.Preorder` for a range-over-func walk. Use `ast.IsGenerated` to
  skip generated files, `ast.IsExported`/`ast.FileExports` to filter exported API, and `ast.SortImports` before
  printing.
- For rewriting, update the AST and print with `format.Node`; preserve and reattach comments with `ast.CommentMap`, then
  re-parse the output and run the affected tests. Use `fset.Position(pos)` for diagnostics and never compare `token.Pos`
  values from different `FileSet`s.

## Type checking

- `types.Config.Check(path, fset, files, info)` returns a `*types.Package`. Allocate only the `types.Info` maps you need
  (`Types`, `Defs`, `Uses`, `Selections`, `Instances`, `Scopes`); `Info` collects only information for maps provided.
- Set `Config.GoVersion` (for example `"go1.27"`) and `Config.Error` to collect errors; set `Config.Importer` whenever
  the checked package imports other packages. The zero `Config` is otherwise documented as ready to use.
- `go/importer.Default()` suits small programs that depend only on the standard library. Module-aware loading of full
  package graphs needs `go list` or external tooling; keep third-party loaders out of core.
- Use `types.Identical`, `AssignableTo`, `ConvertibleTo`, `Comparable`, and `Implements` for semantic questions; inspect
  `types.Object`, `types.Signature`, and `types.Named` rather than reparsing declarations.

## Formatting and docs

- `format.Source` formats a whole file or a declaration/statement fragment in gofmt style; `format.Node` formats an AST
  node. Both use the running toolchain's formatting, which is why reproducible pre-submit checks pin `gofmt`.
- `go/doc.NewFromFiles(fset, files, importPath)` extracts package documentation and associates `Example` functions from
  `_test.go` files. Pass only files matching the build context; `NewFromFiles` may edit the ASTs unless the
  `PreserveAST` mode bit is set.
- `go/doc/comment` parses doc comments into a `*comment.Doc` (`Parser.Parse`) and renders them with `Printer.Text`,
  `HTML`, `Markdown`, or `Comment`. Use it instead of hand-rolled comment parsing or Markdown libraries.
- `go doc` displays the rendered result; `go doc package@version` and `-ex` are covered in
  `modules-and-dependencies.md`.

## Doc-comment format

- Write a doc comment immediately before the top-level `package`, `const`, `func`, `type`, or `var` it documents; a
  package comment belongs before the `package` clause. Content requirements, exported-name prefixes, and `Deprecated:`
  policy live in `../api-design/api-design.md` and `../style-and-design/style-and-design.md`.
- Go doc comments are a simplified Markdown subset parsed by `go/doc/comment`: paragraphs are separated by blank lines,
  headings start with `#` followed by a space, lists use `-`, `*`, `+`, or `1.` markers (no nesting), and preformatted
  code blocks are indented by a tab or spaces.
- Link to Go identifiers with `[Name]`, `[pkg.Name]`, or `[Recv.Method]` doc links; define external links with
  `[text]: https://...` lines. Review the rendered output with `go doc` and keep examples in `Example` functions that
  `go test` verifies.
- Run `gofmt` after editing comments; it reflows doc comments and code blocks using the `go/doc/comment` rules.

## Gopls

- `gopls` is the official Go language server for editor integration: diagnostics, formatting, imports, definition,
  references, rename, and code actions. It is an editor tool, not a stable library API to wrap in application code.
- Run `gopls` with the project's Go 1.27 toolchain and keep it updated with the toolchain; repository-level gates remain
  `gofmt`, `go vet`, and `go test`, not editor diagnostics alone.
- Use `go doc` and the `go/*` packages for scripted analysis and generation; use `gopls` for interactive editing.
  Configure editor-specific settings in the editor, not in repository source files.

## Checklist

- [ ] Go source is parsed with `go/parser` and a shared per-package `go/token.FileSet`; no regex-based parsing.
- [ ] Lenient parser acceptance is not mistaken for spec validity; type checking or compiler tests confirm behavior.
- [ ] `go/types.Config` sets `GoVersion` and an importer where needed; only required `types.Info` maps are allocated.
- [ ] Formatting uses `go/format` or a pinned `gofmt` binary; rewritten ASTs re-parse and tests pass.
- [ ] Doc comments are extracted with `go/doc`/`go/doc/comment` and follow the Go Doc Comments format.
- [ ] Core uses only stdlib `go/*` and official `gopls`; analyzer/package-loader choices are routed to dependency
      policy.
- [ ] `gopls` runs against Go 1.27 and complements, rather than replaces, `gofmt`/`go vet`/`go test`.

## Related references

- Read `code-generation.md` for `go generate`, tool pinning, and generated-file headers.
- Read `../api-design/api-design.md` for exported doc-comment content and deprecation policy.

## Sources

- [`go/ast` package](https://pkg.go.dev/go/ast)
- [`go/parser` package](https://pkg.go.dev/go/parser)
- [`go/types` package](https://pkg.go.dev/go/types)
- [`go/format` package](https://pkg.go.dev/go/format)
- [`go/doc` package](https://pkg.go.dev/go/doc)
- [`go/doc/comment` package](https://pkg.go.dev/go/doc/comment)
- [Go Doc Comments](https://go.dev/doc/comment)
- [Go documentation index](https://go.dev/doc/)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
