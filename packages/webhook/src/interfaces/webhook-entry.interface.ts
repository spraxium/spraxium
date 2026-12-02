import type { MessageMentionOptions, WebhookClient } from 'discord.js';

export interface WebhookEntry {
  name: string;
  url: string;
  client: WebhookClient;
  allowedMentions?: MessageMentionOptions;
}
