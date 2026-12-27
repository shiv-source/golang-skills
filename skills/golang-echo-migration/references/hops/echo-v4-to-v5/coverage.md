# Coverage ledger: Echo v4 to v5.5

## Read this when

Planning `echo-v4-to-v5`; load workflow, index, checklist.

**Version:** Hop `echo-v4-to-v5`; source Echo v4.16.6 (source-only)→Go 1.27.x + Echo **v5.5.0** (retrieved 2026-12-26);
re-verify latest v5.5; no pre-releases. Standalone.

## Hard rules

- Classes: `required` lands; `recommended` lands/deferral; `optional` non-blocking; `no-action` cites evidence;
  checkpoint C=compile/T=tests/G=grep/R=record.
- Go 1.27.x precondition (below: `golang-migration` stepwise); all six leaf dimensions present.
- v4 source/removal only; destination Echo v5.5.0; cite v5 CHANGELOG/source, not v5.4.4 docs.
- Leaves: MRC=module-routing-and-context; REQ=requests-and-binding; RESP=responses-errors-and-templates;
  MW=middleware-security-and-trust (41–46 split to `middleware-runtime-limits.md`); SRV=server-operations-and-testing;
  DEP=deprecations-and-removals.

## Coverage ledger

| #   | Item / change                                                   | Class       | Leaf | Verification / evidence |
| --- | --------------------------------------------------------------- | ----------- | ---- | ----------------------- |
| 1   | module/import /v4→/v5                                           | required    | MRC  | C+T                     |
| 2   | v4 support window (2026/2027)                                   | recommended | MRC  | R                       |
| 3   | go lines; project Go1.27.x                                      | no-action   | MRC  | V4README,go.mod         |
| 4   | Context interface→*Context                                      | required    | MRC  | C+G                     |
| 5   | NewContext/pool/SetRequest                                      | required    | MRC  | C+T                     |
| 6   | ParamNames/Values→PathValues; Or/FileFS                         | required    | MRC  | C+G                     |
| 7   | Logger/StdLogger→*slog.Logger; Server fields                    | required    | MRC  | C+G                     |
| 8   | Routes/Router/Reverse/URI/URL/Host→Routes/NewVirtualHostHandler | required    | MRC  | C+G                     |
| 9   | Config/RouterConfig fields; AddRoute error                      | required    | MRC  | C+T                     |
| 10  | group 404 restored v5.3.0                                       | no-action   | MRC  | CL,V5S; test            |
| 11  | QUERY/e.QUERY; AutoHandleHEAD                                   | optional    | MRC  | T if adopted            |
| 12  | RouteNotFound/RouteAny; Routes filters                          | recommended | MRC  | T                       |
| 13  | v5.0.0 production note                                          | no-action   | MRC  | V5REL; v5.5             |
| 14  | Binder.Bind/NewBindingError signatures                          | required    | REQ  | C                       |
| 15  | BindingError fields/JSON                                        | recommended | REQ  | T                       |
| 16  | BindHeaders fix; Bind{Body,Path,Query}; order                   | required    | REQ  | C+T                     |
| 17  | FormParam→FormValue; PathParamsBinder→PathValuesBinder          | required    | REQ  | C+G                     |
| 18  | binding media/embedded/map v5.4.7/v5.5.0                        | recommended | REQ  | T                       |
| 19  | FormParseMaxMemory 32 MiB; FormFile                             | optional    | REQ  | T                       |
| 20  | Validator/ValidateCtx; not-registered                           | recommended | REQ  | C+T                     |
| 21  | HTTPError API; SetInternal removed                              | required    | RESP | C+G                     |
| 22  | sentinels→HTTPStatusCoder; StatusCode                           | required    | RESP | T                       |
| 23  | HTTPErrorHandler signature; default factory                     | required    | RESP | C+T                     |
| 24  | Response().Committed→UnwrapResponse                             | required    | RESP | C+G                     |
| 25  | Flush/1xx/error-header fixes v5.4.7/v5.5.0                      | recommended | RESP | T                       |
| 26  | JSON status/completion fixes v5.0.1/v5.1.1                      | recommended | RESP | T                       |
| 27  | Stream/JSONP writer v5.5.0; wrapper                             | recommended | RESP | T                       |
| 28  | JSONP validation/nosniff/400 v5.4.0                             | required    | RESP | T                       |
| 29  | Renderer signature; buffered Render                             | required    | RESP | C+T                     |
| 30  | FileFS; Attachment/Inline escaping                              | optional    | RESP | T                       |
| 31  | Problem Details handler/ProblemError                            | optional    | RESP | C                       |
| 32  | StatusCode/ResolveResponseStatus v5.0.4                         | optional    | RESP | T                       |
| 33  | Logger→RequestLogger (LogValuesFunc)                            | required    | MW   | C+G                     |
| 34  | Timeout→ContextTimeout                                          | required    | MW   | C+T                     |
| 35  | JWT removed v4.13→echo-jwt/v5 v5.0.2                            | required    | MW   | no core; T              |
| 36  | CORS config; credentials/preflight; casing                      | required    | MW   | C+T                     |
| 37  | CSRF config/Sec-Fetch-Site/cookies; handler                     | required    | MW   | T+G                     |
| 38  | Recover PanicStackError/StackSize                               | recommended | MW   | T                       |
| 39  | RequestID X-Request-Id unchanged                                | no-action   | MW   | PKG5,V5S; G/T           |
| 40  | Secure HSTS from Scheme(); defaults                             | recommended | MW   | T                       |
| 41  | RateLimiter store/config/context headers                        | required    | MW   | C+T                     |
| 42  | BodyLimit string→int64; 413                                     | required    | MW   | C+G+T                   |
| 43  | Decompress 100 MiB cap/413; x-gzip                              | recommended | MW   | T                       |
| 44  | Gzip defaults; q-values/Vary/passthrough                        | recommended | MW   | T                       |
| 45  | BodyDump handler signature; 5 MiB caps                          | required    | MW   | C+T                     |
| 46  | MethodOverride POST-only; Pre order                             | recommended | MW   | T                       |
| 47  | proxy hardening v4.16.6/v5.5.0                                  | no-action   | MW   | V4CL,CL,ADV; T          |
| 48  | static hardening; unescaping; guard bypass                      | required    | MW   | G+T                     |
| 49  | RealIP/Scheme trust; Legacy extractors                          | required    | MW   | T                       |
| 50  | redirect host/OPTIONS/ws/www hardening                          | recommended | MW   | T                       |
| 51  | KeyAuth/BasicAuth validators; defaults                          | required    | MW   | C+T                     |
| 52  | ToMiddleware; 12 removed defaults                               | required    | MW   | C+G                     |
| 53  | Start* methods→StartConfig                                      | required    | SRV  | C+G+T                   |
| 54  | GracefulTimeout/OnShutdownError; wait v5.0.4                    | required    | SRV  | T                       |
| 55  | ReadTimeout; WriteTimeout unset; BeforeServe                    | recommended | SRV  | T                       |
| 56  | Listener/ListenerNetwork/ListenerAddrFunc                       | optional    | SRV  | T                       |
| 57  | StartTLS paths/bytes; TLS floor; clone v5.5.0                   | required    | SRV  | T                       |
| 58  | StartAutoTLS→autocert TLSConfig/HTTPHandler                     | required    | SRV  | C+T                     |
| 59  | Echo fields→Config/StartConfig; Filesystem cwd                  | required    | SRV  | G+C                     |
| 60  | NewContext/echotest; pool; ListenerAddrFunc                     | recommended | SRV  | C+T                     |
| 61  | echo.Map→map[string]any                                         | required    | DEP  | G+C                     |
| 62  | removed Echo surface; CONNECT const/GetPath fn                  | required    | DEP  | G+C                     |
| 63  | removed middleware configs/types/vars                           | required    | DEP  | G+C                     |
| 64  | middleware.JWT absent v4.16.6 (gone v4.13)                      | required    | DEP  | G; echo-jwt/v5          |
| 65  | HTTPError methods/variadic constructor removed                  | required    | DEP  | G+C                     |
| 66  | DisablePathUnescaping→EnablePathUnescaping                      | recommended | DEP  | G                       |
| 67  | LegacyIPExtractor/LegacySchemeExtractor                         | recommended | DEP  | G+T                     |
| 68  | StartH2CServer name; no v5 H2 helper                            | required    | DEP  | G StartH2; StartConfig  |
| 69  | v5-only issues fixed v5.4.1/3; WS proxy GHSAs                   | no-action   | DEP  | V5S,V4S,ADV; v5.5       |
| 70  | non-breaking v5 fixes; no action                                | no-action   | DEP  | CL; T/race              |

## Checklist

- [ ] All 70 rows completed/justified; optional/no-action evidence recorded; six dimensions reviewed; Go 1.27.x
      precondition/pins checked; After examples compile.

## Related references

- Read `index.md` for hop boundary/pins; `checklist.md` for order/exit gate/checkpoint.

## Sources

- `CL` [v5.5 CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v5.5.0/CHANGELOG.md); `V4CL`
  [v4.16 CHANGELOG](https://raw.githubusercontent.com/labstack/echo/v4.16.6/CHANGELOG.md); `V5S`
  [v5.5 source](https://github.com/labstack/echo/tree/v5.5.0); `V4S`
  [v4.16 source](https://github.com/labstack/echo/tree/v4.16.6); `V4README`
  [v4.16 README](https://raw.githubusercontent.com/labstack/echo/v4.16.6/README.md)
- `V5REL` [v5.5 release](https://github.com/labstack/echo/releases/tag/v5.5.0); `ADV`
  [advisories](https://api.github.com/repos/labstack/echo/security-advisories); `PKG5`
  [echo/v5](https://pkg.go.dev/github.com/labstack/echo/v5@v5.5.0); other keys in index Sources.
