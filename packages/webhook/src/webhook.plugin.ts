import { definePlugin } from '@spraxium/core';

import type { WebhookConfig } from './interfaces/webhook-config.interface';
import { WEBHOOK_CONFIG } from './webhook-config.token';
import { WebhookModule } from './webhook.module';
import { webhookSchema } from './webhook.schema';

export default definePlugin<WebhookConfig>({
  id: '@spraxium/webhook',

  module: WebhookModule,
  configToken: WEBHOOK_CONFIG,

  schema: webhookSchema,
});
