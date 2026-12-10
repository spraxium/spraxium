import type { I18nStore } from '../interfaces/i18n-store.interface';
import { LocaleRegistry } from '../registry/locale-registry';

/**
 * Resolves the effective locale for a given context.
 * Priority: user preference > guild preference > default.
 * Accepts both directly registered locales and fallback-alias locales.
 */
export class LocaleResolver {
  constructor(
    private readonly store: I18nStore,
    private readonly fallbackLocales?: Readonly<Record<string, ReadonlyArray<string>>>,
  ) {}

  async resolve(userId?: string, guildId?: string): Promise<string> {
    if (userId) {
      const userLocale = await this.store.getUser(userId);
      if (userLocale && LocaleRegistry.isSupported(userLocale, this.fallbackLocales)) return userLocale;
    }

    if (guildId) {
      const guildLocale = await this.store.getGuild(guildId);
      if (guildLocale && LocaleRegistry.isSupported(guildLocale, this.fallbackLocales)) return guildLocale;
    }

    return LocaleRegistry.getDefault();
  }
}
