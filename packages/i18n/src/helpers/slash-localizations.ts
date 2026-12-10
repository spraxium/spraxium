import type { SlashI18nKeys } from '@spraxium/common';
import type { LocaleString } from 'discord.js';
import { DISCORD_LOCALES } from '../constants/discord-locales.constant';
import type { SlashLocalizations } from '../interfaces/slash-localizations.interface';
import { LocaleRegistry } from '../registry/locale-registry';

/**
 * Builds Discord API localization maps from registered locales and configured
 * `fallbackLocales` (without falling all the way back to `defaultLocale`).
 */
class SlashLocalizationBuilder {
  buildCommand(keys: SlashI18nKeys): SlashLocalizations {
    const nameLocalizations: Partial<Record<LocaleString, string>> = {};
    const descriptionLocalizations: Partial<Record<LocaleString, string>> = {};
    const defaultLocale = LocaleRegistry.getDefault();

    for (const locale of DISCORD_LOCALES) {
      if (locale === defaultLocale) continue;

      const candidates = this.candidatesFor(locale);
      if (candidates.length === 0) continue;

      const name = this.resolveFromCandidates(keys.name, candidates);
      const description = this.resolveFromCandidates(keys.description, candidates);

      if (name) nameLocalizations[locale] = name;
      if (description) descriptionLocalizations[locale] = description;
    }

    return {
      name_localizations: nameLocalizations,
      description_localizations: descriptionLocalizations,
    };
  }

  buildChoice(i18nKey: string): Partial<Record<LocaleString, string>> {
    const localizations: Partial<Record<LocaleString, string>> = {};
    const defaultLocale = LocaleRegistry.getDefault();

    for (const locale of DISCORD_LOCALES) {
      if (locale === defaultLocale) continue;

      const candidates = this.candidatesFor(locale);
      if (candidates.length === 0) continue;

      const value = this.resolveFromCandidates(i18nKey, candidates);
      if (value) localizations[locale] = value;
    }

    return localizations;
  }

  private candidatesFor(locale: LocaleString): Array<string> {
    const candidates: Array<string> = [];

    if (LocaleRegistry.has(locale)) {
      candidates.push(locale);
    }

    for (const fallback of LocaleRegistry.getFallbackLocales(locale)) {
      if (fallback !== locale && LocaleRegistry.has(fallback) && !candidates.includes(fallback)) {
        candidates.push(fallback);
      }
    }

    return candidates;
  }

  private resolveFromCandidates(key: string, candidates: ReadonlyArray<string>): string | undefined {
    for (const candidate of candidates) {
      const value = LocaleRegistry.getEntry(candidate, key);
      if (value) return value;
    }

    return undefined;
  }
}

const slashLocalizationBuilder = new SlashLocalizationBuilder();

/**
 * Generates `name_localizations` and `description_localizations` from explicit i18n keys.
 *
 * Given `{ name: 'commands.ping.name', description: 'commands.ping.description' }`,
 * looks up each key across every registered Discord locale and configured `fallbackLocales`.
 *
 * Only includes locales that Discord supports and that resolve to a non-empty translation.
 *
 * @example
 * ```ts
 * const locs = buildSlashLocalizations({ name: 'commands.ping.name', description: 'commands.ping.description' });
 * // { name_localizations: { 'pt-BR': 'ping', ... }, description_localizations: { ... } }
 * ```
 */
export function buildSlashLocalizations(keys: SlashI18nKeys): SlashLocalizations {
  return slashLocalizationBuilder.buildCommand(keys);
}

/**
 * Generates localizations for a slash command option.
 *
 * Given `{ name: 'commands.ping.options.target.name', description: 'commands.ping.options.target.description' }`,
 * looks up each key per supported Discord locale.
 */
export function buildOptionLocalizations(keys: SlashI18nKeys): SlashLocalizations {
  return slashLocalizationBuilder.buildCommand(keys);
}

/**
 * Generates name localizations for a choice value.
 *
 * Given `commands.lang.options.locale.choices.english`, looks up
 * that key in each registered Discord locale (including configured `fallbackLocales`).
 */
export function buildChoiceLocalizations(i18nKey: string): Partial<Record<LocaleString, string>> {
  return slashLocalizationBuilder.buildChoice(i18nKey);
}
