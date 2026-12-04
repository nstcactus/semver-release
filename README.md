# @nstcactus/semver-release

[![npm version](https://img.shields.io/npm/v/@nstcactus/semver-release.svg)][npm-package]

A Node.js utility to automate software releases following [Semantic Versioning][semver] 
and [Keep a Changelog][keepachangelog] conventions.


## Features

- **Automated Changelog**: Moves content from `## [Unreleased]` to `## [x.y.z] - YYYY-MM-DD`.
- **Link updating**: Automatically updates `[unreleased]` and adds new version diff links at the end of the file.
- **Smart Detection**: Detects the last version from the second level-2 heading in `CHANGELOG.md`.
- **Git Integration**: Creates a commit with message `release: x.y.z` and an annotated tag.


## Installation

```bash
# Install globally from NPM
npm install -g @nstcactus/semver-release

# Or install as a dev dependency in your project
npm install --save-dev @nstcactus/semver-release

# Or don't install it and use npx to run it. Read on for details.
```


## Usage

You can run it without installation using `npx`:

```bash
npx @nstcactus/semver-release [options]
```

Or if installed globally:
```bash
semver-release [options]
```

Or if installed locally as a dev dependency:
```bash
npx semver-release [options]
# or
node ./node_modules/.bin/semver-release [options]
```


### Arguments

| Argument          | Description                                                                     |
|:------------------|:--------------------------------------------------------------------------------|
| (no arg)          | Defaults to `--minor` release.                                                  |
| `--major`         | Increment the major version (e.g., 1.2.3 -> 2.0.0).                             |
| `--minor`         | Increment the minor version (e.g., 1.2.3 -> 1.3.0).                             |
| `--patch`         | Increment the patch version (e.g., 1.2.3 -> 1.2.4).                             |
| `--version <ver>` | Specify the new version explicitly (e.g., `1.2.3-rc.1`). Bypasses confirmation. |
| `--force`         | Disable the confirmation prompt.                                                |
| `--dry-run`       | Print what would be done and exit without any change.                           |
| `--no-prefix`     | Disable the `v` prefix for git tags (default: tags are prefixed with `v`).      |
| `--no-commit`     | Update `CHANGELOG.md` but do not perform git commit or tag.                     |
| `--help`          | Display usage information.                                                      |


## Tests

Just run:

```bash
npm test
```

[npm-package]: https://www.npmjs.com/package/@nstcactus/semver-release
[semver]: https://semver.org/
[keepachangelog]: https://keepachangelog.com/
