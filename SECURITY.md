# Security Policy

## Supported Versions

The latest stable release of each maintained Spraxium package receives security fixes. The `latest` tag on npm identifies the current stable version. [Spraxium Core on npm](https://www.npmjs.com/package/@spraxium/core)

The `engines.node` field in each package manifest lists the supported Node.js versions. [Core package manifest](./packages/core/package.json)

## Reporting a Vulnerability

Send your report through GitHub's private vulnerability reporting form. [Report a vulnerability](https://github.com/spraxium/spraxium/security/advisories/new)

If you cannot access the form, email `hello@spraxium.com`. Keep vulnerability details private until disclosure is coordinated.

Include the following details when available.

- The affected Spraxium packages and versions, along with your Node.js version and operating system.
- The conditions needed to reproduce the issue and a minimal reproduction with relevant logs or configuration.
- The impact on the application, bot, or users.

Redact Discord tokens, webhook URLs, signing secrets, and personal data from any attachments.

## Response Timeline

| Stage | Target |
| --- | --- |
| Initial acknowledgement | 48 hours |
| Severity assessment | 3 business days |
| Fix or mitigation | 30 days for critical issues, 90 days for other confirmed issues |
| Public disclosure | Coordinated with the reporter |

We will notify you when a fix or mitigation is available and coordinate disclosure with you. Reporters are credited in the advisory or release notes unless they prefer to remain anonymous.

## Scope

This policy covers vulnerabilities in the maintained packages in this repository.

- `@spraxium/cli`
- `@spraxium/common`
- `@spraxium/components`
- `@spraxium/core`
- `@spraxium/env`
- `@spraxium/i18n`
- `@spraxium/logger`
- `@spraxium/schedule`
- `@spraxium/signal`
- `@spraxium/signal-client`
- `@spraxium/webhook`

The deprecated `@spraxium/http` package no longer receives updates. For vulnerabilities in the RPC packages, use their repository. [Spraxium RPC security](https://github.com/spraxium/rpc/security)

Report vulnerabilities in third-party dependencies to their maintainers. If Spraxium's integration is affected, describe the impact in a Spraxium report. The sandbox app and social engineering are outside the scope of this policy.

## Production Guidance

- Run supported versions of Spraxium and Node.js, and keep your dependencies current.
- Store Discord tokens, webhook URLs, and signing secrets in the deployment environment. Validate required values with `@spraxium/env` at startup and rotate exposed secrets.
- Deploy with `NODE_ENV=production` and review the bot's debug and logging settings.
- Grant your bot the Discord permissions it needs and review the permissions of the host process. Plugins run in that process, so install them from publishers you trust.
