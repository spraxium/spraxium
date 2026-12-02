import type { SlashI18nKeys } from './slash-i18n-keys.interface';

export interface SlashCommandConfig {
  name: string;
  description: string;
  guild?: string;
  /** Forces a global registration when the application defaults to guild commands. */
  scope?: 'global';
  dmPermission?: boolean;
  defaultMemberPermissions?: bigint | number | null;
  nsfw?: boolean;
  i18n?: SlashI18nKeys;
}
