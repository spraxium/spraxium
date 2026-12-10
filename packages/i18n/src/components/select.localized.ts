import 'reflect-metadata';
import type {
  AnySelectBuilder,
  SelectComponentMeta,
  SelectI18nKeys,
  SelectOptionConfig,
  SelectOptionI18nKeys,
  SpraxiumContext,
} from '@spraxium/components';
import type { ActionRowBuilder } from 'discord.js';
import { ComponentsRuntime } from './components-runtime';
import type { ComponentConstructor } from './types/component-constructor.type';
import { resolveKey } from './utils';

const DISCORD_CUSTOM_ID_MAX_LENGTH = 100;

/**
 * Resolves select menu i18n keys for the given locale.
 * Omits `placeholder` when the key does not resolve so spreading onto metadata preserves fallbacks.
 *
 * @example
 * const overrides = resolveSelectI18n({ placeholder: 'select.placeholder' }, 'pt-BR');
 */
export function resolveSelectI18n(keys: SelectI18nKeys, locale: string): { placeholder?: string } {
  const placeholder = resolveKey(keys.placeholder, locale);
  return placeholder !== undefined ? { placeholder } : {};
}

/**
 * Resolves i18n keys on a single select option, returning a copy with translated
 * `label` and `description` where translations exist.
 *
 * @example
 * const resolved = resolveSelectOptionI18n(option, 'pt-BR');
 */
export function resolveSelectOptionI18n(option: SelectOptionConfig, locale: string): SelectOptionConfig {
  if (!option.i18n) return option;
  return {
    ...option,
    label: resolveKey(option.i18n.label, locale) ?? option.label,
    description: resolveKey(option.i18n.description, locale) ?? option.description,
  };
}

export interface BuildLocalizedSelectOptions {
  /** Class decorated with a select decorator (`@StringSelect`, `@UserSelect`, etc.). */
  selectClass: ComponentConstructor;
  /** Discord locale string, e.g. `'pt-BR'`. */
  locale: string;
  /** Runtime data forwarded to `dynamicOptions(data)` when present. */
  data?: unknown;
  /** Optional flow context — encodes `~ctx:<contextId>` on the select's `customId`. */
  context?: SpraxiumContext<unknown>;
}

/** Builds localized select menu action rows from select component classes. */
class LocalizedSelectRowBuilder {
  async build(options: BuildLocalizedSelectOptions): Promise<ActionRowBuilder<AnySelectBuilder>> {
    const { COMPONENT_METADATA_KEYS, SelectRenderer, joinCustomId } = ComponentsRuntime.require();
    const { selectClass: SelectClass, locale, data, context } = options;

    const meta = Reflect.getMetadata(COMPONENT_METADATA_KEYS.SELECT_COMPONENT, SelectClass) as
      | SelectComponentMeta
      | undefined;

    if (!meta) {
      throw new Error(`[spraxium/i18n] ${SelectClass.name} is not decorated with a select decorator.`);
    }

    const metaCopy: SelectComponentMeta = { ...meta };

    if (metaCopy.i18n) {
      const placeholderOverride = resolveKey(metaCopy.i18n.placeholder, locale);
      if (placeholderOverride !== undefined) metaCopy.placeholder = placeholderOverride;
    }

    const rawOptions = await this.resolveOptions(
      SelectClass,
      metaCopy,
      data,
      COMPONENT_METADATA_KEYS.SELECT_OPTIONS_LIST,
    );
    const localizedOptions: Array<SelectOptionConfig> = [];

    for (const option of rawOptions) {
      localizedOptions.push(resolveSelectOptionI18n(option, locale));
    }

    if (context) {
      const customId = joinCustomId(metaCopy.customId, { contextId: context.id });
      if (customId.length > DISCORD_CUSTOM_ID_MAX_LENGTH) {
        throw new Error(
          `[spraxium/i18n] Select "${SelectClass.name}" custom ID with context exceeds Discord's ${DISCORD_CUSTOM_ID_MAX_LENGTH}-character limit (${customId.length}).`,
        );
      }
      metaCopy.customId = customId;
    }

    return new SelectRenderer().renderRow(metaCopy, localizedOptions) as ActionRowBuilder<AnySelectBuilder>;
  }

  private async resolveOptions(
    SelectClass: ComponentConstructor,
    meta: SelectComponentMeta,
    data: unknown,
    optionsListKey: string,
  ): Promise<ReadonlyArray<SelectOptionConfig>> {
    if (meta.dynamicOptions && data !== undefined) {
      return await meta.dynamicOptions(data);
    }

    return (Reflect.getMetadata(optionsListKey, SelectClass) as Array<SelectOptionConfig> | undefined) ?? [];
  }
}

const localizedSelectRowBuilder = new LocalizedSelectRowBuilder();

/**
 * Builds a select menu action row with i18n keys resolved for the given locale.
 * Applies translations to the placeholder and to each option's label/description
 * (both static `@SelectOption` entries and options returned by `dynamicOptions(data)`).
 *
 * @example
 * const row = await buildLocalizedSelect({ selectClass: LanguageSelect, locale });
 *
 * // With dynamic options data:
 * const row = await buildLocalizedSelect({ selectClass: GuildSelect, locale, data: { userId } });
 */
export async function buildLocalizedSelect(
  options: BuildLocalizedSelectOptions,
): Promise<ActionRowBuilder<AnySelectBuilder>> {
  return localizedSelectRowBuilder.build(options);
}

export type { SelectI18nKeys, SelectOptionI18nKeys };
