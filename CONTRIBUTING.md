# Contributing

Contributions are welcome! Bug reports and feature requests go to the
[issue tracker](https://github.com/silarhi/cerfahub-js/issues), changes to a pull request against `main`.

## Setup

```bash
pnpm install # Git hooks: lint-staged runs Biome on the staged files on commit
```

## Quality checks

The CI runs Biome and the typecheck once, the tests on every supported Node version (20, 22 and 24), with coverage
reported on the run, and checks that the package builds.

```bash
# Tests (test:coverage for the coverage report)
pnpm test

# Typecheck
pnpm typecheck

# Lint and format (lint:ci only checks)
pnpm lint

# Build
pnpm build
```

## Release

Bump the version in `package.json` and `src/version.ts` (sent in the `User-Agent`), add its section to the changelog,
merge, then publish a GitHub Release whose tag is that version (`v1.2.3`): the `Publish` workflow builds the package and
publishes it to npm with provenance.

## License

By contributing, you agree that your contributions are released under the [MIT License](LICENSE).
