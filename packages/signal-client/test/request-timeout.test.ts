import { afterEach, describe, expect, it, vi } from 'vitest';

import { SignalClient } from '../src/signal.client';

const config = {
  webhookUrls: ['https://example.invalid/webhook'],
  hmacSecret: 'test-secret',
};

describe('SignalClient request timeout', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('aborts a single webhook request when its time budget runs out', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: URL, init: RequestInit) => {
        const signal = init.signal;
        if (!signal) throw new Error('Expected an abort signal');

        return new Promise<Response>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
      }),
    );
    const client = new SignalClient({ ...config, requestTimeoutMs: 10 });

    await expect(client.send('test.timeout', '123456789012345678')).rejects.toMatchObject({
      name: 'TimeoutError',
    });
  });

  it('rejects timeout values that cannot be used by the Node timer', () => {
    expect(() => new SignalClient({ ...config, requestTimeoutMs: 0 })).toThrow(/requestTimeoutMs/);
  });
});
