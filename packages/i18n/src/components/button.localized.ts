import 'reflect-metadata';
import type { ButtonComponentMeta, SpraxiumContext } from '@spraxium/components';
import { ActionRowBuilder } from 'discord.js';
import type { ButtonBuilder } from 'discord.js';
import { ComponentsRuntime } from './components-runtime';
import type { ComponentConstructor } from './types/component-constructor.type';
import { resolveKey } from './utils';

const DISCORD_CUSTOM_ID_MAX_LENGTH = 100;

export interface BuildLocalizedButtonOptions {
  /** One button class or an array of up to 5 button classes for a single row. */
  input: ComponentConstructor | Array<ComponentConstructor>;
  /** Discord locale string, e.g. `'pt-BR'`. */
  locale: string;
  /** Optional flow context — encodes `~ctx:<contextId>` on each non-link button's `customId`. */
  context?: SpraxiumContext<unknown>;
}

/** Builds localized button action rows from `@Button` / `@LinkButton` classes. */
class LocalizedButtonRowBuilder {
  build(options: BuildLocalizedButtonOptions): ActionRowBuilder<ButtonBuilder> {
    const classes = Array.isArray(options.input) ? options.input : [options.input];

    if (classes.length === 0) {
      throw new Error('[spraxium/i18n] buildLocalizedButton() requires at least one button class.');
    }
    if (classes.length > 5) {
      throw new Error('[spraxium/i18n] Discord limits action rows to 5 buttons.');
    }

    const { ButtonRenderer, COMPONENT_METADATA_KEYS, joinCustomId } = ComponentsRuntime.require();
    const renderer = new ButtonRenderer();
    const row = new ActionRowBuilder<ButtonBuilder>();

    for (const cls of classes) {
      const meta = Reflect.getMetadata(COMPONENT_METADATA_KEYS.BUTTON_COMPONENT, cls) as
        | ButtonComponentMeta
        | undefined;

      if (!meta) {
        throw new Error(`[spraxium/i18n] ${cls.name} is not decorated with @Button or @LinkButton.`);
      }

      const resolved = this.localizeMeta(meta, options.locale);
      const btn = renderer.render(resolved);

      if (options.context && !resolved.isLink) {
        const customId = joinCustomId(resolved.customId, { contextId: options.context.id });
        if (customId.length > DISCORD_CUSTOM_ID_MAX_LENGTH) {
          throw new Error(
            `[spraxium/i18n] Button "${cls.name}" custom ID with context exceeds Discord's ${DISCORD_CUSTOM_ID_MAX_LENGTH}-character limit (${customId.length}).`,
          );
        }
        btn.setCustomId(customId);
      }

      row.addComponents(btn);
    }

    return row;
  }

  private localizeMeta(meta: ButtonComponentMeta, locale: string): ButtonComponentMeta {
    if (!meta.i18n) return meta;

    const labelOverride = resolveKey(meta.i18n.label, locale);
    const emojiOverride = resolveKey(meta.i18n.emoji, locale);

    return {
      ...meta,
      ...(labelOverride !== undefined && { label: labelOverride }),
      ...(emojiOverride !== undefined && { emoji: emojiOverride }),
    };
  }
}

const localizedButtonRowBuilder = new LocalizedButtonRowBuilder();

/**
 * Builds a button action row with all `i18n` keys resolved for the given locale.
 * Accepts one button class or an array (up to 5 — Discord limit).
 * Falls back to `fallbackLocales`, `defaultLocale`, and then the static `label`/`emoji`.
 *
 * @example
 * const row = buildLocalizedButton({ input: ConfirmButton, locale });
 *
 * // Multiple buttons in one row:
 * const row = buildLocalizedButton({ input: [ConfirmButton, CancelButton], locale });
 *
 * // With flow context:
 * const row = buildLocalizedButton({ input: ConfirmButton, locale, context });
 */
export function buildLocalizedButton(options: BuildLocalizedButtonOptions): ActionRowBuilder<ButtonBuilder> {
  return localizedButtonRowBuilder.build(options);
}
