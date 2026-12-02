import type { MessageMentionOptions } from 'discord.js';

export interface WebhookAliasConfig {
  url: string;
  allowedMentions?: MessageMentionOptions;
}
