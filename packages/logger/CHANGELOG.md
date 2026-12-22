# @spraxium/logger

## 0.12.1

No changes in this release.

## 0.12.0

No changes in this release.

## 0.11.0

### Minor Changes

- 59e4624: Release alongside the framework 0.11.0 packages.

## 0.10.1

No changes in this release.

## 0.10.0

### Minor Changes

- 1b0a4f9: Introduce native RPC integration through `@spraxium/rpc` and `@spraxium/rpc-client`, enabling secure backend-to-bot communication with service authentication, request deadlines, and native shard-aware routing. Deprecate `@spraxium/http` in favor of dedicated backend frameworks, with migration guides and integration examples. Update discord.js to 14.28.1 and refresh Hono dependencies. Improve versioned documentation, correct API references and configuration examples, introduce reusable skills for coding agents, and enhance the website with redesigned layouts, navigation, package discovery, accessibility, and localization improvements.

## 0.10.0

No changes in this release.

## 0.9.1

## 0.9.0

Align the package version with the rest of the framework before the stable release.

## 0.3.2

### Patch Changes

- d940413: Track command-logging listeners per Discord client instead of with a single global flag. Previously only the first client passed to `Logger.setClient()` ever produced command events; every distinct client now gets exactly one listener, and re-attaching the same client is still a no-op. Adds `Logger.detachClient(client)` to remove that listener, and `CommandLogger.bind()` now returns an unbind function.

## 0.3.1

### Patch Changes

- 5d80203: Require patched Hono and shell-quote releases to address upstream security vulnerabilities.

  Require Node.js 22.23.4+, 24.22.1+, or 26.12.1+ within the respective supported major release line to include the October 21, 2026 security fixes, including CVE-2026-111497 in the Brotli decoder. Update development and CI runtimes to the patched releases.

  Remove the transitive sprintf-js dependency from Changesets tooling by upgrading its CommonJS-compatible YAML file reader to use js-yaml 4. The associated GHSA-hp3w-g68c-fv3c advisory was withdrawn on October 22, 2026 and has no patched sprintf-js release.

  Move dependency overrides and Node.js engine validation to pnpm-workspace.yaml, and align repository tooling with pnpm 11.25.0 so current pnpm releases apply the security overrides. Explicitly allow the existing native dependency installation scripts.

## 0.3.0

### Minor Changes

- effbe15: Drop Node.js 20 support and add compatibility with the maintained Node.js 22, 24, and 26 release lines. The minimum supported runtime is now Node.js 22.23.2.

## 0.2.5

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

## 0.2.4

### Patch Changes

- 79acfea: Added flow context support for modal components, matching the behavior already available in other components. Also fixed general bugs and updated dependencies to maintain framework integrity.

## 0.2.3

### Patch Changes

- dcd0fdd: **`@spraxium/components`**

  - Added `dynamic` option to `V2SectionFluentConfig`, enabling dynamic buttons inside sections when using the fluent builder API
  - `V2ContainerFluentBuilder.section()` now accepts a `V2SectionFluentConfig` object as an alternative to the positional `(text, accessory?)` signature — passing `{ text, dynamic: { button, item } }` enqueues an async button resolution
  - Added `renderAsync()` and `toReplyAsync()` to `V2ContainerFluentBuilder` for containers that contain dynamic sections
  - `render()` and `toReply()` now throw a clear error when called on a builder that has pending dynamic sections, guiding users toward the async variants
  - `V2Service.container()` now passes `ButtonService` to the fluent builder automatically — no extra wiring required
  - Refactored `ContextAdapterFactory` from a standalone function to a static class (`ContextAdapterFactory.init()`); backward-compatible `initContextAdapter` wrapper kept as `@deprecated`

  **`@spraxium/logger`**

  - Fixed README (previously contained `@spraxium/schedule` content by mistake)

## 0.2.2

### Patch Changes

- fc4c5e0: change packages README with updated code examples

## 0.2.1

### Patch Changes

- Published with Trusted Publisher provenance

## 0.2.0

### Minor Changes

- Initial release
