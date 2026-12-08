# @spraxium/components

`@spraxium/components` provides a decorator-based system for building and handling Discord UI components in a Spraxium application. It covers buttons, select menus (string, user, role, channel, and mentionable), text inputs, modals, embeds, and the newer Discord V2 container layouts. Component handlers are defined with class and method decorators and automatically registered by the `ComponentsModule`, which listens to the relevant Discord events and routes each incoming interaction to the correct handler based on its custom ID.

The routing layer integrates cleanly with the Spraxium guard and dependency injection systems, so every component handler can declare guards for access control and inject any registered service. The `@spraxium/components` plugin entry defines shared context storage and error behavior.

## Installation

```bash
npm install @spraxium/components
```

## Usage

Activate the package in `spraxium.config.ts`. An empty object uses the built-in settings.

```ts
import { defineConfig } from '@spraxium/core';

export default defineConfig({
  plugins: {
    '@spraxium/components': {},
  },
});
```

```typescript
// Component class: defines the custom ID, label, and style only.
import { Button } from '@spraxium/components';

@Button({ customId: 'confirm-action', label: 'Confirm', style: 'success' })
export class ConfirmButton {}
```

```typescript
// Handler class: separated from the component, contains the execution logic.
import { Injectable } from '@spraxium/common';
import { ButtonHandler, FlowContext } from '@spraxium/components';
import type { SpraxiumContext } from '@spraxium/components';
import type { ButtonInteraction } from 'discord.js';
import { Ctx } from '@spraxium/common';
import { ConfirmButton } from './confirm-button.component';

@Injectable()
@ButtonHandler(ConfirmButton)
export class ConfirmButtonHandler {
  async handle(
    @FlowContext() ctx: SpraxiumContext<{ action: string }>,
    @Ctx() interaction: ButtonInteraction,
  ): Promise<void> {
    await interaction.reply({ content: `Action confirmed: ${ctx.data.action}`, flags: 'Ephemeral' });
  }
}
```

```typescript
import { Module } from '@spraxium/common';

import { ConfirmButtonHandler } from './confirm-button.handler';

@Module({
  handlers: [ConfirmButtonHandler],
})
export class ActionsModule {}
```

## Redis context storage

Install `ioredis` and configure context storage under `plugins["@spraxium/components"]`. Set `username` when Redis uses a named ACL user, including deployments where the default user is disabled. Omit it for password-only authentication with the default user.

```bash
pnpm add ioredis
```

```typescript
import { defineConfig } from '@spraxium/core';

export default defineConfig({
  plugins: {
    '@spraxium/components': {
      context: {
        storage: {
          type: 'redis',
          host: process.env.REDIS_HOST ?? '127.0.0.1',
          port: 6379,
          username: process.env.REDIS_USERNAME,
          password: process.env.REDIS_PASSWORD,
          db: 0,
          keyPrefix: 'bot:ctx:',
        },
      },
    },
  },
});
```

Add this entry to the `plugins` object in `spraxium.config.ts`. The ACL user must have access to the configured key namespace and the commands used by the adapter: `GET`, `SET`, `DEL`, `SCAN` and `MGET`.

## Links

[npm](https://www.npmjs.com/package/@spraxium/components) · [GitHub](https://github.com/spraxium/spraxium) · [Discord Components](https://discord.com/developers/docs/components/overview) · [Components Guide](https://spraxium.com/en/guide/components-overview) · [Modals Guide](https://spraxium.com/en/guide/modals-overview)

## License

Apache 2.0
