# Catalog: Files and cloud

## Read this when

Choosing a file, archive, or cloud package for a Go 1.27 project.

**Version:** Go 1.27.x; **Reviewed:** 2026-12-25.

## Files, archives, compression

| Package                              | What it does           | Use when                        | Caveat                        |
| ------------------------------------ | ---------------------- | ------------------------------- | ----------------------------- |
| `github.com/fsnotify/fsnotify`       | File watching          | Watch a config or directory     | Platform limits               |
| `github.com/spf13/afero`             | Filesystem abstraction | Test a filesystem boundary      | Adds an abstraction           |
| `github.com/otiai10/copy`            | Recursive copy         | Copy a tree                     | Check symlink behavior        |
| `github.com/klauspost/compress`      | Faster compression     | A measured compression hot path | API compatibility             |
| `github.com/mholt/archives`          | Archive formats        | Zip/tar/compression             | Check the current major       |
| `github.com/gabriel-vasile/mimetype` | MIME detection         | Validate an upload              | Content sniffing is not trust |
| `github.com/pkg/sftp`                | SFTP client            | SFTP transfers                  | Check maintenance             |

## Cloud and third-party APIs

| Package                                 | What it does          | Use when | Caveat                                                                      |
| --------------------------------------- | --------------------- | -------- | --------------------------------------------------------------------------- |
| `github.com/aws/aws-sdk-go-v2`          | AWS SDK               | AWS      | Large dependency; use only needed services                                  |
| `cloud.google.com/go`                   | Google Cloud          | GCP      | Per-service modules                                                         |
| `github.com/Azure/azure-sdk-for-go/sdk` | Azure SDK             | Azure    | Per-service modules                                                         |
| `github.com/stripe/stripe-go/v87`       | Stripe API            | Stripe   | Check the current major; the catalog date matters                           |
| `github.com/slack-go/slack`             | Slack API             | Slack    | Rate limits                                                                 |
| `github.com/google/go-github/v94`       | GitHub API            | GitHub   | Check the current major                                                     |
| `github.com/minio/minio-go/v7`          | S3-compatible storage | S3/MinIO | Apache-2.0 SDK; verify the server license separately; presigned URL details |

## Related references

- Read `../os-and-files/os-and-files.md` for files, paths, and bounded file I/O.
- Read `../ecosystem-packages/ecosystem-packages.md` for dependency policy.

## Sources

- [pkg.go.dev](https://pkg.go.dev)
- Each package repository and release notes
