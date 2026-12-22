# @spraxium/cli

## 0.12.1

### Patch Changes

- 4779632: Use mysql2 3.27.0 or later in the Drizzle and TypeORM MySQL templates and document how to check the driver installed by MikroORM.
- @spraxium/logger@0.12.1

## 0.12.0

### Patch Changes

- @spraxium/logger@0.12.0

## 0.11.0

### Minor Changes

- 59e4624: `spraxium dev` and `spraxium build` now make the option types of installed plugins available to the bot. To refresh your editor after changing packages, run the sync command.
  
  ~~~sh
  spraxium plugin sync
  ~~~
  
  New bot configs use package keys under `plugins`. Source maps stay available in development and production so slash command folder selectors can match the original files.
- 59e4624: Add the `moderation-bot` and `welcome-bot` project templates and remove the deprecated HTTP bot template.

### Patch Changes

- Updated dependencies [59e4624]
  - @spraxium/logger@0.11.0

## 0.10.1

### Patch Changes

- 4baa219: Fix database generation for the current stable Prisma, Drizzle, TypeORM, Mongoose and MikroORM releases. Prisma MySQL now uses its required driver adapter, MikroORM includes migration configuration, and Drizzle closes its SQLite connection on shutdown.

  The database command also preserves existing environment fields, recognizes defaults when checking for duplicates, and resolves imports for both `src/app.env.ts` and `src/env/app.env.ts`.
- @spraxium/logger@0.10.1

## 0.10.0

### Minor Changes

- 1b0a4f9: Introduce native RPC integration through `@spraxium/rpc` and `@spraxium/rpc-client`, enabling secure backend-to-bot communication with service authentication, request deadlines, and native shard-aware routing. Deprecate `@spraxium/http` in favor of dedicated backend frameworks, with migration guides and integration examples. Update discord.js to 14.28.1 and refresh Hono dependencies. Improve versioned documentation, correct API references and configuration examples, introduce reusable skills for coding agents, and enhance the website with redesigned layouts, navigation, package discovery, accessibility, and localization improvements.

### Patch Changes

- Updated dependencies [1b0a4f9]
  - @spraxium/logger@0.10.0

## 0.10.0

### Patch Changes

- 6bb7eb7: Mark `@spraxium/http` as deprecated in the CLI, package documentation, and public API. Existing HTTP projects can move one route at a time by keeping the route and user authorization in their web framework and moving the call to the bot behind an RPC handler. The legacy server also updates its Hono dependency. See the [migration guide](https://spraxium.com/en/guide/rpc-http-migration).
- @spraxium/logger@0.10.0

## 0.9.1

### Patch Changes

- b5a4207: Add `spraxium use` to switch a bot's Spraxium dependencies between the next, stable, or an exact release. Show development builds and channel-aware update notices at startup.
  - @spraxium/logger@0.9.1

## 0.9.0

Update minimatch to fix globparts amplification denial of service.

## 0.4.2

### Patch Changes

- Updated dependencies [d940413]
  - @spraxium/logger@0.3.2

## 0.4.1

### Patch Changes

- 5d80203: Require patched Hono and shell-quote releases to address upstream security vulnerabilities.

  Require Node.js 22.23.4+, 24.22.1+, or 26.12.1+ within the respective supported major release line to include the October 21, 2026 security fixes, including CVE-2026-111497 in the Brotli decoder. Update development and CI runtimes to the patched releases.

  Remove the transitive sprintf-js dependency from Changesets tooling by upgrading its CommonJS-compatible YAML file reader to use js-yaml 4. The associated GHSA-hp3w-g68c-fv3c advisory was withdrawn on October 22, 2026 and has no patched sprintf-js release.

  Move dependency overrides and Node.js engine validation to pnpm-workspace.yaml, and align repository tooling with pnpm 11.25.0 so current pnpm releases apply the security overrides. Explicitly allow the existing native dependency installation scripts.

- Updated dependencies [5d80203]
  - @spraxium/logger@0.3.1

## 0.4.0

### Minor Changes

- effbe15: Drop Node.js 20 support and add compatibility with the maintained Node.js 22, 24, and 26 release lines. The minimum supported runtime is now Node.js 22.23.2.

### Patch Changes

- Updated dependencies [effbe15]
  - @spraxium/logger@0.3.0

## 0.3.1

### Patch Changes

- 90871eb: Fix `spraxium dev` startup failures with TypeScript 7 and current Node.js releases.
- f72fd16: Update vulnerable runtime and transitive dependencies to patched releases.

## 0.3.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [fc31895]
  - @spraxium/logger@0.2.5

## 0.2.4

### Patch Changes

- 79acfea: Added flow context support for modal components, matching the behavior already available in other components. Also fixed general bugs and updated dependencies to maintain framework integrity.
- Updated dependencies [79acfea]
  - @spraxium/logger@0.2.4

## 0.2.3

### Patch Changes

- Updated dependencies [dcd0fdd]
  - @spraxium/logger@0.2.3

## 0.2.2

### Patch Changes

- fc4c5e0: change packages README with updated code examples
- Updated dependencies [fc4c5e0]
  - @spraxium/logger@0.2.2

## 0.2.1

### Patch Changes

- Add @spraxium/logger to default install and @spraxium/webhook to extra packages

## 0.1.2

### Patch Changes

- change docs links

## 0.1.1

### Patch Changes

- fix license and add README
