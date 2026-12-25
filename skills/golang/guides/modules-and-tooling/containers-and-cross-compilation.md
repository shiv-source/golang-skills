# Containers and Cross-Compilation

## Read this when

Cross-compiling for another OS/architecture, building static binaries, targeting
WebAssembly, or packaging a Go service in a container image.

**Version:** Go 1.27.x. `CGO_ENABLED`, `GOOS`, `GOARCH`, and `GOOS=wasip1` are
standard build controls; WASM APIs are experimental/versioned.

## Hard rules

- Cross-compilation with cgo requires a C toolchain for the target and matching
  libraries; if cgo is unnecessary, set `CGO_ENABLED=0` and verify the binary is
  actually static.
- Use `//go:build` constraints and test compile targets explicitly; do not
  assume Linux-only syscalls or path/case behavior work on Windows/macOS.
- A container image contains the binary and its runtime dependencies, runs as a
  non-root user, receives signals, has CA certificates for outbound TLS, and
  exposes only the intended port. Do not bake secrets into layers.
- Pin base images by digest; prefer multi-stage builds that do not carry
  compilers/toolchains into the runtime image.
- WASM targets have constrained stdlib/network/thread behavior; gate
  platform-specific code and test in the actual runtime/browser. Do not promise
  full `net`/`os` behavior on `js`/`wasip1` without tests.
- Set `--platform`/build args explicitly for multi-arch images and verify the
  resulting arch matches the deployment target.

## Cross-compilation

```bash
GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -trimpath -o dist/app-linux-arm64 ./cmd/app
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -o dist/app.exe ./cmd/app
GOOS=js GOARCH=wasm go build -o dist/app.wasm ./cmd/app
```

- Check `file dist/app-*` or `go version -m` and run target tests where a runner
  is available; a successful cross-compile does not prove target behavior.
- `GOOS=wasip1 GOARCH=wasm` supports `go:wasmimport` for host calls; keep host
  capabilities explicit and document the runtime (wasmtime/wasmer/browser).
- For Darwin, Go 1.27 requires macOS 13+; `linux/ppc64` uses ELFv2 ABI. Record
  platform support in release notes.

## Container image

```dockerfile
ARG GO_IMAGE
FROM ${GO_IMAGE} AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -o /out/app ./cmd/app

ARG RUNTIME_IMAGE
FROM ${RUNTIME_IMAGE}
COPY --from=build /out/app /app
USER nonroot:nonroot
EXPOSE 8080
ENTRYPOINT ["/app"]
```

- Supply pinned base images through `GO_IMAGE`/`RUNTIME_IMAGE` (digest-pinned in
  CI). Copy only `go.mod`/`go.sum` before `go mod download` for cache
  efficiency; keep `.dockerignore` tight and never copy `.git`, tests, or
  secrets.
- `distroless/static` has no shell; for scratch, copy CA certs and timezone data
  explicitly (or embed `time/tzdata`). Verify DNS and outbound TLS.
- Handle SIGTERM/SIGINT in the app and allow enough termination grace for
  graceful shutdown (`../os-and-files/processes-and-signals.md`).
- Pin base image digests, generate SBOM/provenance, and scan the final image; do
  not run as root or expose pprof/admin ports publicly.

## Checklist

- [ ] Target OS/arch/cgo choices are explicit and tested where possible.
- [ ] Platform-specific code uses build constraints and target behavior is
      verified.
- [ ] Container is multi-stage, non-root, signal-aware, pinned, and minimal.
- [ ] CA certs/timezone data and outbound TLS work in the final image.
- [ ] Image digest/architecture and SBOM match the release artifact.

## Related references

- Read `ci-and-reproducible-builds.md` for build flags, metadata, and release
  gates.
- Read `../os-and-files/processes-and-signals.md` for signal handling and
  shutdown.

## Sources

- [`go build` environment variables](https://pkg.go.dev/cmd/go#hdr-Environment_variables)
- [Go WebAssembly](https://go.dev/wiki/WebAssembly)
- [Go `wasip1` port](https://go.dev/blog/wasi)
- [Distroless images](https://github.com/GoogleContainerTools/distroless)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
