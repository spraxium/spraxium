# @spraxium/i18n

## Unreleased

### Breaking Changes

- `buildLocalizedV2()` now returns `Promise<V2ReplyPayload>`. Await it before passing the payload to Discord.

### Fixes

- Close replaced locale stores after pending operations finish. Clear the store registration on shutdown so the next startup can initialize its own store.

## 0.12.1

### Patch Changes

- @spraxium/common@0.12.1
  - @spraxium/components@0.12.1
  - @spraxium/core@0.12.1
  - @spraxium/logger@0.12.1

## 0.12.0

### Patch Changes

- Updated dependencies [2b431c0]
  - @spraxium/core@0.12.0
  - @spraxium/components@0.12.0
  - @spraxium/common@0.12.0
  - @spraxium/logger@0.12.0

## 0.11.0

### Minor Changes

- 59e4624: Activate translations by package name and define ordered fallback locales for missing translations and plural forms.

### Patch Changes

- Updated dependencies [59e4624]
- Updated dependencies [59e4624]
- Updated dependencies [59e4624]
- Updated dependencies [59e4624]
  - @spraxium/common@0.11.0
  - @spraxium/components@0.11.0
  - @spraxium/core@0.11.0
  - @spraxium/logger@0.11.0

## 0.10.1

### Patch Changes

- Updated dependencies
  - @spraxium/core@0.10.1
  - @spraxium/components@0.10.1
  - @spraxium/common@0.10.1
  - @spraxium/logger@0.10.1

## 0.10.0

### Minor Changes

- 1b0a4f9: Introduce native RPC integration through `@spraxium/rpc` and `@spraxium/rpc-client`, enabling secure backend-to-bot communication with service authentication, request deadlines, and native shard-aware routing. Deprecate `@spraxium/http` in favor of dedicated backend frameworks, with migration guides and integration examples. Update discord.js to 14.28.1 and refresh Hono dependencies. Improve versioned documentation, correct API references and configuration examples, introduce reusable skills for coding agents, and enhance the website with redesigned layouts, navigation, package discovery, accessibility, and localization improvements.

### Patch Changes

- Updated dependencies [1b0a4f9]
  - @spraxium/common@0.10.0
  - @spraxium/components@0.10.0
  - @spraxium/core@0.10.0
  - @spraxium/logger@0.10.0

## 0.10.0

### Patch Changes

- Updated dependencies [6bb7eb7]
- Updated dependencies [6bb7eb7]
  - @spraxium/core@0.10.0
  - @spraxium/common@0.10.0
  - @spraxium/components@0.10.0
  - @spraxium/logger@0.10.0

## 0.9.1

### Patch Changes

- Updated dependencies [b5a4207]
  - @spraxium/core@0.9.1
  - @spraxium/components@0.9.1
  - @spraxium/common@0.9.1
  - @spraxium/logger@0.9.1

## 0.9.0

Align the package version with the rest of the framework before the stable release.

## 2.0.2

### Patch Changes

- Updated dependencies [5556777]
- Updated dependencies [a2a013f]
- Updated dependencies [c43ce4c]
- Updated dependencies [d940413]
  - @spraxium/core@0.3.2
  - @spraxium/components@1.0.2
  - @spraxium/logger@0.3.2
  - @spraxium/common@0.3.2

## 2.0.1

### Patch Changes

- 5d80203: Require patched Hono and shell-quote releases to address upstream security vulnerabilities.

  Require Node.js 22.23.4+, 24.22.1+, or 26.12.1+ within the respective supported major release line to include the October 21, 2026 security fixes, including CVE-2026-111497 in the Brotli decoder. Update development and CI runtimes to the patched releases.

  Remove the transitive sprintf-js dependency from Changesets tooling by upgrading its CommonJS-compatible YAML file reader to use js-yaml 4. The associated GHSA-hp3w-g68c-fv3c advisory was withdrawn on October 22, 2026 and has no patched sprintf-js release.

  Move dependency overrides and Node.js engine validation to pnpm-workspace.yaml, and align repository tooling with pnpm 11.25.0 so current pnpm releases apply the security overrides. Explicitly allow the existing native dependency installation scripts.

- Updated dependencies [5d80203]
  - @spraxium/common@0.3.1
  - @spraxium/components@1.0.1
  - @spraxium/core@0.3.1
  - @spraxium/logger@0.3.1

## 2.0.0

### Minor Changes

- effbe15: Drop Node.js 20 support and add compatibility with the maintained Node.js 22, 24, and 26 release lines. The minimum supported runtime is now Node.js 22.23.2.

### Patch Changes

- Updated dependencies [effbe15]
  - @spraxium/common@0.3.0
  - @spraxium/components@1.0.0
  - @spraxium/core@0.3.0
  - @spraxium/logger@0.3.0

## 1.0.5

### Patch Changes

- Updated dependencies [842ad5c]
  - @spraxium/components@0.3.5

## 1.0.4

### Patch Changes

- f92017d: Update Discord.js compatibility to 14.27.0 and adopt patched transitive dependencies.
- Updated dependencies [f92017d]
  - @spraxium/common@0.2.6
  - @spraxium/components@0.3.4
  - @spraxium/core@0.2.6

## 1.0.3

### Patch Changes

- fc31895: ## Bug Fixes

  - Generate command: schematic templates are now resolved with a local-first, giget-fallback strategy, following the same approach already used by the new command. When running inside the monorepo, the bundled templates/schematics directory is used. For installed-package usage, templates are downloaded from GitHub via giget and cached on disk. This fixes the "schematic templates not found" error that affected users who installed @spraxium/cli as a package.

  ## Refactor

  - Added CliError to distinguish expected user-facing errors (missing template, failed download, invalid name, missing src directory, etc.) from unexpected runtime errors, allowing the CLI to display clean messages without exposing stack traces.
  - Introduced SchematicRegistry, wrapping ALL_SCHEMATICS with find, resolve, and list capabilities. Unknown schematic names now produce clear validation errors containing all valid options.
  - GenerateCommand now depends on SchematicRegistry instead of the raw schematic array, validates names before generation, and properly awaits asynchronous template rendering.
  - Refactored SchematicLoader to be fully injectable (origin directory, cache directory, giget source, downloader, etc.), making it significantly easier to unit test without requiring network access.
  - Improved template resolution, validation, error handling, and internal abstractions around schematic generation.
  - Environment info command: removed the redundant CLI version output. The InfoReport.cliVersion field and InfoCollector.readCliVersion() method were removed, since installed @spraxium/\* packages are already listed below and provide the same information with greater accuracy.

  ## Tests

  Added focused unit test coverage for:

  - SchematicLoader:

    - Local template resolution
    - Giget template downloads
    - Installed-package compatibility
    - Download caching behavior
    - Error handling
    - Retry-after-failure scenarios

  - SchematicRegistry:

    - Name resolution
    - Alias resolution
    - Unknown schematic validation

  - InfoCollector:

    - Project name detection
    - Package version collection
    - Package manager detection
    - Validation that CLI version is no longer reported

  - FileSystem:

    - Correct file generation destinations
    - Automatic parent directory creation

  These tests focus on real-world reliability and regression prevention, avoiding unnecessary coverage that does not provide practical value.

- Updated dependencies [fc31895]
  - @spraxium/common@0.2.5
  - @spraxium/components@0.3.3
  - @spraxium/core@0.2.5
  - @spraxium/logger@0.2.5

## 1.0.2

### Patch Changes

- 79acfea: Added flow context support for modal components, matching the behavior already available in other components. Also fixed general bugs and updated dependencies to maintain framework integrity.
- Updated dependencies [79acfea]
  - @spraxium/common@0.2.4
  - @spraxium/components@0.3.2
  - @spraxium/core@0.2.4
  - @spraxium/logger@0.2.4

## 1.0.1

### Patch Changes

- Updated dependencies [808b582]
  - @spraxium/components@0.3.1

## 1.0.0

### Patch Changes

- Updated dependencies [dcd0fdd]
  - @spraxium/components@0.3.0
  - @spraxium/logger@0.2.3
  - @spraxium/common@0.2.3
  - @spraxium/core@0.2.3

## 0.2.3

### Patch Changes

- Updated dependencies [8a81354]
  - @spraxium/components@0.2.3

## 0.2.2

### Patch Changes

- fc4c5e0: change packages README with updated code examples
- Updated dependencies [fc4c5e0]
  - @spraxium/components@0.2.2
  - @spraxium/common@0.2.2
  - @spraxium/logger@0.2.2
  - @spraxium/core@0.2.2

## 0.2.1

### Patch Changes

- f70ad08: bump discord.js peer dependency to ^14.26.4
- Updated dependencies [f70ad08]
  - @spraxium/common@0.2.1
  - @spraxium/components@0.2.1
  - @spraxium/core@0.2.1

## 0.1.2

### Patch Changes

- change docs links
- Updated dependencies
  - @spraxium/common@0.1.2
  - @spraxium/core@0.1.2

## 0.1.1

### Patch Changes

- fix license and add README
- Updated dependencies
  - @spraxium/common@0.1.1
  - @spraxium/core@0.1.1
