# Contributing to Spraxium

Thank you for your interest in contributing! This document covers everything you need to get started.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [Development Workflow](#development-workflow)
- [Commit Convention](#commit-convention)
- [Submitting a Pull Request](#submitting-a-pull-request)
- [Reporting Issues](#reporting-issues)

---

## Code of Conduct

Please read and follow our [Code of Conduct](./CODE_OF_CONDUCT.md). We expect all contributors to uphold it.

---

## Getting Started

**Prerequisites:**

- Node.js 22.23.4+, 24.22.1+, or 26.12.1+ within the respective major release line
- pnpm 12.23.0, as pinned in `package.json`. [pnpm](https://pnpm.io/)

**Setup:**

```bash
git clone https://github.com/spraxium/spraxium.git
cd spraxium
pnpm install
```

**Build all packages:**

```bash
pnpm build
```

**Run tests:**

```bash
pnpm test
```

Run `pnpm run typecheck` after the build to check both package source and test files. To build an individual plugin and its workspace dependencies, use `pnpm --filter @spraxium/components... run build`.

### Database templates

The integration suite generates every database template, runs the migrations, and checks CRUD in development and production. It has a separate npm lockfile for its test drivers. Build the framework and follow the suite's setup for Docker or Windows. [Database template tests](tests/database-templates/README.md)

---

## Project Structure

```
spraxium/
├── packages/         # Core framework packages (@spraxium/*; packages/http is deprecated and excluded)
│   ├── core/
│   ├── common/
│   ├── components/
│   └── ...
├── apps/             # Runnable example bots and local development sandbox (not published)
│   └── sandbox/
├── templates/        # CLI project, schematic, and database templates
└── tests/            # Cross-package integration and database template test suites
```

Active packages under `packages/` are published together as a fixed version group via Changesets (with `packages/http` excluded as deprecated). Documentation lives in a separate repository at [spraxium/docs](https://github.com/spraxium/docs). When working on a package, navigate into it directly or use pnpm filters:

```bash
pnpm --filter @spraxium/components... run build
pnpm --filter @spraxium/components test
```

---

## Development Workflow

1. **Fork** the repository and create a branch from `main`
2. **Make your changes** in the relevant package(s)
3. **Write or update tests** if applicable
4. **Run the linter** before committing:
   ```bash
   pnpm lint
   ```
5. **Run type checks:**
   ```bash
   pnpm run typecheck
   ```
6. **Commit** following the convention below
7. **Open a pull request** against `main`

---

## npm Releases

Changesets opens a version pull request for the active packages. Merging it runs the Release workflow, which submits the packages to npm staging through Trusted Publishing. Preview tags such as `preview-1.0.0-dev.2` submit the verified archives with the `next` dist-tag.

Review and approve the package group in npm's **Staged Packages** tab with 2FA. Approve dependencies before their dependents. Stable versions become available under `latest`, and preview versions under `next`, after approval. For previews, approve Core last so tools that follow Core's `next` tag can install the full group.

Each npm package needs a GitHub Actions trusted publisher for `spraxium/spraxium` with the workflow filename `release.yml`. The staging permission is sufficient. Stable Git tags identify the staged commit. Review the approved packages on npm before announcing the release.

## Commit Convention

We use [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <short description>
```

**Types:**

| Emoji | Type | When to use |
|-------|------|-------------|
| ✨ | `feat` | New feature |
| 🐛 | `fix` | Bug fix |
| 📝 | `docs` | Documentation only |
| ♻️ | `refactor` | Code change that neither fixes a bug nor adds a feature |
| ✅ | `test` | Adding or updating tests |
| 🔧 | `chore` | Build process, tooling, dependencies |
| ⚡️ | `perf` | Performance improvement |
| 🔒️ | `security` | Security fix or hardening |
| 🚀 | `release` | Release / version bump |
| 💥 | `breaking` | Breaking change (use alongside another type) |

**Scope** is the package name (e.g. `components`, `core`, `i18n`) or `repo` for monorepo-level changes.

**Examples:**

```
✨ feat(components): add support for select menu defaults
🐛 fix(core): resolve lifecycle hook ordering on shutdown
📝 docs(repo): add contributing guide
🔧 chore(cli): update the TypeScript compiler
⚡️ perf(core): lazy-instantiate services on first use
```

---

## Submitting a Pull Request

- Keep PRs focused, one feature or fix per PR
- Reference any related issue in the PR description (`Closes #123`)
- Make sure all checks pass (lint, type check, tests) before requesting review
- Add a brief description of **what** changed and **why**

For large changes, open an issue first to discuss the approach before investing time in implementation.

---

## Reporting Issues

Use [GitHub Issues](https://github.com/spraxium/spraxium/issues) for:

- Bug reports
- Feature requests
- Documentation gaps

For **security vulnerabilities**, do **not** open a public issue, follow the [Security Policy](./SECURITY.md) instead.

---

*Maintained by [Spacelaxy](https://github.com/spacelaxy)*
