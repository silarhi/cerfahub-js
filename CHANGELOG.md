# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-02

### Added

- The CerfaHub API client: client credentials token kept and renewed, in memory or in a `tokenStore`.
- `cerfas()`, `cerfa()`, `versions()`, `schema()`, `validate()` and `generate()`, which returns a `GeneratedPdf`.
- An error per API status, all extending `CerfaHubError`.

[1.0.0]: https://github.com/silarhi/cerfahub-js/releases/tag/v1.0.0
