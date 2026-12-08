# @spraxium/signal-client

`@spraxium/signal-client` is a minimal, zero-dependency package for sending signal envelopes to a Spraxium bot from any external service. It exposes a `WebhookPool` that rotates across multiple webhook URLs with per-webhook rate limit tracking, a `FallbackWorker` that retries failed sends using either a local file store or a Redis store, and a top-level `SignalClient` that composes these pieces behind a single `send` method. Because there are no production dependencies, the client can be dropped into any Node.js service, edge runtime, or serverless function without affecting bundle size.

The envelope sent is a plain JSON object containing the event name, guild ID, nonce, timestamp, HMAC-SHA256 signature, and typed payload. The receiver is a Spraxium bot running `@spraxium/signal`, which validates the envelope and routes it to the registered handler. This makes it straightforward to trigger bot-side logic from a web dashboard, a background worker, or any other service without coupling them directly to the bot process.

## Installation

```bash
npm install @spraxium/signal-client
```

## Usage

```typescript
import { SignalClient } from '@spraxium/signal-client';

const client = new SignalClient({
  webhookUrls: [
    'https://discord.com/api/webhooks/111/token-a',
    'https://discord.com/api/webhooks/222/token-b',
  ],
  hmacSecret: process.env.SIGNAL_HMAC_SECRET!,
});

await client.send('config.update', '123456789', { prefix: '!' });
```

```typescript
// With Redis fallback for resilience (pass a RedisFallbackStore backed by a node-redis client)
import { createClient } from 'redis';
import { RedisFallbackStore, SignalClient } from '@spraxium/signal-client';

const redis = createClient({ url: process.env.REDIS_URL });
await redis.connect();

const client = new SignalClient(
  {
    webhookUrls: ['https://discord.com/api/webhooks/111/token-a'],
    hmacSecret: process.env.SIGNAL_HMAC_SECRET!,
    rateLimitStrategy: 'wait',   // 'skip' (default) | 'wait'
    fallback: {
      enabled: true,
      store: 'redis',
      maxAttempts: 10,
    },
  },
  new RedisFallbackStore(redis),
);
```

## Links

[npm](https://www.npmjs.com/package/@spraxium/signal-client) · [GitHub](https://github.com/spraxium/spraxium) · [Signal Client Guide](https://spraxium.com/en/guide/signal-client-basics)

## License

Apache 2.0
