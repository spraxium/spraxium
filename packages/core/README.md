# @spraxium/core

`@spraxium/core` is the runtime engine of every Spraxium application. It contains the application factory (`SpraxiumFactory`), the dependency injection container (`SpraxiumContainer`), the module and plugin loaders, lifecycle hooks, sharding support, and the full slash, prefix, and context menu command pipelines. When the application starts, Core resolves the entire module graph, instantiates all providers in dependency order, publishes slash and context menu commands with the Discord API, and attaches the event listeners that drive the bot.

The package also provides the guard pipeline for authorizing incoming interactions, a typed exception system with built-in fallback error handlers, logger integration (configured via `spraxium.config.ts` and powered by `@spraxium/logger`), and internal utility helpers shared across the framework. Application code typically interacts with the decorators from `@spraxium/common` rather than calling `@spraxium/core` directly, but the core package is the right place to look when extending the framework or building advanced integrations.

## Installation

```bash
npm install @spraxium/core
```

## Usage

```typescript
import { IntentPreset, SpraxiumFactory } from '@spraxium/core';
import { EnvValidator } from '@spraxium/env';
import { AppEnv } from './app.env';
import { AppModule } from './app.module';

async function main(): Promise<void> {
  const environment = EnvValidator.validate(AppEnv);

  const app = await SpraxiumFactory.create({ token: environment.token });

  app.useModule(AppModule);
  app.provide(AppEnv, environment);
  app.intents(IntentPreset.Standard);

  await app.listen();
}

main();
```

```typescript
import { Module } from '@spraxium/common';
import { PingModule } from './ping/ping.module';

@Module({
  imports: [PingModule],
})
export class AppModule {}
```

## Links

[npm](https://www.npmjs.com/package/@spraxium/core) · [GitHub](https://github.com/spraxium/spraxium) · [Getting Started Guide](https://spraxium.com/en/guide/getting-started)

## License

Apache 2.0
