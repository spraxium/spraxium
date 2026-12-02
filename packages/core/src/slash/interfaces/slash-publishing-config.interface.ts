import type { SlashFilter } from './slash-filter.interface';
import type { SlashGuildTarget } from './slash-guild-target.interface';

export interface SlashPublishingConfig extends SlashFilter {
  /**
   * Default guild destinations. Pass an ID, a comma-separated string such as
   * `process.env.SLASH_GUILD_IDS`, or an array for per-guild filters.
   * Omit this field to publish commands globally by default.
   */
  guilds?: string | ReadonlyArray<string | SlashGuildTarget>;
}
