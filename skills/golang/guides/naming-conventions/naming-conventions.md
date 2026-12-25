# Naming Conventions

## Read this when

Naming packages, exported or unexported identifiers, receivers, methods,
variables, constants, errors, tests, or reviewing names at the call site.

**Version:** Go 1.27.x only.

## Hard rules

- Package names are short, lowercase, one word, and meaningful; no `util`,
  `common`, `helpers`, `models`, or `api`. A package name must not stutter with
  its exported identifiers.
- Exported identifiers use MixedCaps; unexported identifiers use mixedCaps.
  Never use underscores or SCREAMING_CASE in ordinary identifiers; tests may use
  underscores to separate behavior (`TestParse_InvalidUTF8`).
- Initialisms and acronyms have consistent case: `URL`, `ID`, `HTTP`, `API`,
  `IP`, `JSON`, `SQL`, `TLS`, `XML`, `UTF8`; `userID`, `parseHTTPURL`, not
  `userId` or `parseHttpUrl`.
- Receiver names are short, consistent for the type, and reflect identity:
  `func (s *Service)`, `func (c *Client)`. Never `this`, `self`, or `me`.
- Getters drop `Get`: `Owner()`, `User(ctx, id)`, `Status()`, not `GetOwner`.
  Lookups use `Lookup`/`Load`; setters are `SetOwner` when setting one field.
- Exported error variables use `Err` prefix (`ErrNotFound`); unexported use
  lowercase `err` (`errNotFound`). Error types use `Error` suffix
  (`NotFoundError`); error strings are lowercase, unpunctuated, and name the
  operation.
- Boolean names read positively: `isReady`, `hasItems`, `canRetry`, not
  `notReady` or `flag`. Avoid negative double negatives.
- Names are found at the call site: short in small scopes, descriptive when used
  far from declaration or part of an exported API.
- Do not repeat the package name in an exported identifier: `order.New`, not
  `order.NewOrder`; `user.ID`, not `user.UserID`.
- Keep existing repository naming when it is deliberate and consistent, but
  apply the rules to new/changed exported names and changed lines.

## Packages and imports

- Package names are the default import selector: `bytes.Buffer` not
  `bytes.BytesBuffer`. Use the package name to avoid stutter.
- Give tests the same package (`package order`) for internals or
  `package order_test` for black-box API tests; external test packages avoid
  import cycles.
- Rename imports only to avoid a collision; prefer renaming the most local or
  project-specific import. Never use `import .`; a dot import still creates the
  dependency and does not resolve import cycles.
- Avoid `init()` and package-level mutable names; name packages for what they
  provide, not for a layer or generic bucket.

## Functions, methods, and receivers

| Context         | Rule                                                 | Example                                    |
| --------------- | ---------------------------------------------------- | ------------------------------------------ |
| Function        | Verb or verb phrase; describe outcome                | `LoadUser`, `ValidateOrder`, `WriteReport` |
| Method receiver | Short, consistent                                    | `func (s *Service) User(...)`              |
| Getter          | No `Get` prefix                                      | `Status()`, `Owner()`                      |
| Constructor     | `New` or `NewType`                                   | `order.New`, `http.NewRequest`             |
| Interface       | Method + `-er` for capabilities; role nouns are fine | `Reader`, `Repository`                     |
| Options         | `With` + setting                                     | `WithTimeout`, `WithLogger`                |
| Test            | `TestBehavior` / subtest name                        | `TestParse_InvalidUTF8`                    |

- Method names say what the receiver does or returns: `Encode`, `Close`,
  `Refresh`, not `Do`, `Process`, `Handle` when a domain verb exists.
- Use `MustParse`/`MustX` only for package-level initialization or test fixtures
  where panic is the intended contract; never for request input.
- Named results are optional documentation; do not use naked returns in longer
  functions.

## Variables, constants, fields, and types

- Local variables are short: `i`, `k`, `v`, `r`, `ctx`, `err`. Use descriptive
  names when scope is long or the type is not obvious.
- Constants name the role or invariant, not the value: `maxUploadBytes`,
  `defaultTimeout`, `StatusActive`, not `Ten` or `Status1`.
- Fields are nouns or adjectives: `CreatedAt`, `UserID`, `RetryCount`; avoid
  redundant prefixes and abbreviations that are not standard initialisms.
- Type names are nouns: `User`, `Store`, `Client`, `Config`, `Request`; type
  parameters are short and conventional (`T`, `K`, `V`, `E`, `R`) and do not
  shadow package names.
- Use typed domain values for closed sets (`type Status string`), not raw
  strings or unbounded `int` modes.

## Errors, interfaces, and booleans

- Sentinel: `var ErrNotFound = errors.New("not found")`.
- Typed error: `type NotFoundError struct{}` with pointer or value consistently.
- Interface: prefer method + `-er` for capabilities (`Reader`, `Validator`);
  domain roles may be nouns (`Repository`, `PaymentGateway`). Avoid
  `IUserService` or `UserServiceInterface`.
- Methods on interfaces use the action, not implementation detail:
  `Store.User(ctx, id)`, `Reader.Read(p)`.
- Booleans: `enabled`, `valid`, `done`, `hasAccess`, `isReady`; avoid `disable`,
  `notFound` where inversion creates double negatives.
- Do not encode implementation details in names (`MySQLUserService` inside a
  domain package); adapters belong at the edge.

## Checklist

- [ ] Package name is short, lowercase, and not a dumping-ground word.
- [ ] No stutter between package and exported names.
- [ ] Initialisms are consistently cased.
- [ ] Receivers are short and consistent.
- [ ] Getters drop `Get`; errors use `Err`/`Error` conventions.
- [ ] Names read clearly at the call site and match existing repo style for
      untouched code.

## Related references

- Read `../style-and-design/style-and-design.md` for functions, constructors,
  comments, and design.
- Read `../interfaces/interfaces.md` for interface naming and consumer-owned
  method sets.

## Sources

- [Effective Go: Names](https://go.dev/doc/effective_go#names)
- [Go Code Review Comments: Initialisms](https://go.dev/wiki/CodeReviewComments#initialisms)
- [Go Code Review Comments: Package Names](https://go.dev/wiki/CodeReviewComments#package-names)
- [Go Code Review Comments: Receiver Names](https://go.dev/wiki/CodeReviewComments#receiver-names)
- [Go Code Review Comments: Variable Names](https://go.dev/wiki/CodeReviewComments#variable-names)
- [Google Go Style Decisions](https://google.github.io/styleguide/go/decisions)
- [Google Go Style Best Practices](https://google.github.io/styleguide/go/best-practices)
- [Package Names blog](https://go.dev/blog/package-names)
