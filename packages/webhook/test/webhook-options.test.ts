import { Global, Module } from '@spraxium/common';
import { ModuleLoader } from '@spraxium/core';
import { Send, WebhookSender, WebhookService, type WebhookConfig } from '@spraxium/webhook';
import webhook from '@spraxium/webhook/spraxium-plugin';
import { Client, WebhookClient, type WebhookMessageCreateOptions } from 'discord.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

const TEST_WEBHOOK_TOKEN = 'a'.repeat(68);
const WEBHOOK = `https://discord.com/api/webhooks/123456789012345678/${TEST_WEBHOOK_TOKEN}`;

class Reports {
  report(): string {
    return 'Report';
  }
}

WebhookSender()(Reports);
const report = Object.getOwnPropertyDescriptor(Reports.prototype, 'report');
if (!report) throw new Error('Missing Reports.report');
Send('reports')(Reports.prototype, 'report', report);

class TestApp {}
Global()(TestApp);
Module({ providers: [Reports] })(TestApp);

describe('Webhook plugin options', () => {
  const apps: Array<{ loader: ModuleLoader; client: Client }> = [];

  afterEach(async () => {
    for (const { loader, client } of apps.splice(0)) {
      await loader.runShutdownHooks();
      await client.destroy();
    }

    vi.restoreAllMocks();
  });

  async function boot(config: WebhookConfig): Promise<ModuleLoader> {
    const loader = new ModuleLoader();
    const client = new Client({ intents: [] });
    apps.push({ loader, client });
    loader.load(TestApp, client, new Map([[webhook.configToken, config]]), [webhook.module]);
    await loader.runBootHooks();
    return loader;
  }

  it('chooses the message policy before the alias and plugin policies', async () => {
    const send = vi.spyOn(WebhookClient.prototype, 'send').mockImplementation(vi.fn());
    const alias = { roles: ['223456789012345678'] };
    const call = { users: ['323456789012345678'] };
    const app = await boot({
      webhooks: { reports: { url: WEBHOOK, allowedMentions: alias }, other: WEBHOOK },
      allowedMentions: { parse: [] },
    });
    const service = app.getContainer().get<WebhookService>(WebhookService);
    if (!service) throw new Error('Webhook service was not loaded');

    await service.send('other', 'Other');
    await service.send('reports', 'First');
    await service.send('reports', 'Second', { allowedMentions: call });

    expect(
      send.mock.calls.map(([payload]) => (payload as WebhookMessageCreateOptions).allowedMentions),
    ).toEqual([{ parse: [] }, alias, call]);
  });

  it('uses the sender application’s alias when two applications share a sender class', async () => {
    const send = vi.spyOn(WebhookClient.prototype, 'send').mockImplementation(vi.fn());
    const first = await boot({ webhooks: { reports: WEBHOOK }, globalUsername: 'First' });
    const second = await boot({ webhooks: { reports: WEBHOOK }, globalUsername: 'Second' });

    await first.getContainer().get<Reports>(Reports)?.report();
    await second.getContainer().get<Reports>(Reports)?.report();

    expect(send.mock.calls.map(([payload]) => (payload as WebhookMessageCreateOptions).username)).toEqual([
      'First',
      'Second',
    ]);
  });
});
