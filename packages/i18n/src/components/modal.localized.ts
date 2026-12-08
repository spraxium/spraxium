import 'reflect-metadata';
import type {
  ModalChoiceI18nKeys,
  ModalChoiceItem,
  ModalFieldDef,
  ModalFieldI18nKeys,
  ModalI18nKeys,
} from '@spraxium/components';
import type { ModalBuilder } from 'discord.js';
import { ComponentsRuntime } from './components-runtime';
import type { ComponentConstructor, ComponentsTargetConstructor } from './types/component-constructor.type';
import { resolveChoices, resolveKey } from './utils';

/**
 * Resolves modal i18n keys for the given locale.
 * Omits `title` when the key does not resolve so spreading onto metadata preserves fallbacks.
 *
 * @example
 * const overrides = resolveModalI18n({ title: 'modals.feedback.title' }, 'pt-BR');
 */
export function resolveModalI18n(keys: ModalI18nKeys, locale: string): { title?: string } {
  const title = resolveKey(keys.title, locale);
  return title !== undefined ? { title } : {};
}

/**
 * Resolves i18n keys on a single modal field definition, returning a copy with
 * translated `label`, `description`, and `placeholder` where translations exist.
 * Also resolves `i18n` on any nested `choices` or `options` arrays.
 *
 * Pass-through for `text_display` fields (no label to override).
 */
export function resolveModalFieldI18n<T extends ModalFieldDef>(field: T, locale: string): T {
  if (field.type === 'text_display') return field;

  const f = field as T & {
    label?: string;
    description?: string;
    placeholder?: string;
    i18n?: ModalFieldI18nKeys;
    choices?: Array<ModalChoiceItem>;
    options?: Array<ModalChoiceItem>;
  };

  const resolved: typeof f = { ...f };

  if (f.i18n) {
    const label = resolveKey(f.i18n.label, locale);
    const description = resolveKey(f.i18n.description, locale);
    const placeholder = resolveKey(f.i18n.placeholder, locale);
    if (label !== undefined) resolved.label = label;
    if (description !== undefined) resolved.description = description;
    if (placeholder !== undefined) resolved.placeholder = placeholder;
  }

  if (Array.isArray(f.choices)) resolved.choices = resolveChoices(f.choices, locale);
  if (Array.isArray(f.options)) resolved.options = resolveChoices(f.options, locale);

  return resolved as T;
}

export interface BuildLocalizedModalOptions {
  /** Class decorated with `@ModalComponent`. */
  modalClass: ComponentConstructor;
  /** Discord locale string, e.g. `'pt-BR'`. */
  locale: string;
  /** Runtime data forwarded to `@ModalDynamic` / `@ModalWhen` field factories. */
  data?: Record<string, unknown>;
  /** Pre-filled field values from `ModalFieldCache` (populated on validation failure). */
  cachedValues?: Record<string, string>;
}

/** Builds localized Discord modals from `@ModalComponent` schema classes. */
class LocalizedModalBuilder {
  build(options: BuildLocalizedModalOptions): ModalBuilder {
    const { COMPONENT_METADATA_KEYS, ModalRenderer, ModalSchemaBuilder } = ComponentsRuntime.require();
    const { modalClass: ModalClass, locale, data, cachedValues } = options;

    const schema = new ModalSchemaBuilder().build(
      ModalClass as unknown as ComponentsTargetConstructor,
      data,
      cachedValues,
    );

    const componentMeta = Reflect.getMetadata(COMPONENT_METADATA_KEYS.MODAL_COMPONENT, ModalClass) as
      | { title: string; i18n?: ModalI18nKeys }
      | undefined;

    const titleOverride = componentMeta?.i18n?.title
      ? resolveKey(componentMeta.i18n.title, locale)
      : undefined;

    const localizedFields: Array<ModalFieldDef> = [];
    for (const field of schema.fields) {
      localizedFields.push(resolveModalFieldI18n(field, locale));
    }

    const resolvedSchema = {
      ...schema,
      ...(titleOverride !== undefined && { title: titleOverride }),
      fields: localizedFields,
    };

    return new ModalRenderer().render(resolvedSchema);
  }
}

const localizedModalBuilder = new LocalizedModalBuilder();

/**
 * Builds a Discord modal with i18n keys resolved for the given locale.
 * Resolves the modal title, all field labels/descriptions/placeholders, and
 * choice item labels/descriptions in radio groups, checkbox groups, and string selects.
 *
 * @example
 * const modal = buildLocalizedModal({ modalClass: FeedbackModal, locale });
 * await interaction.showModal(modal);
 *
 * // With dynamic field data or pre-filled cached values:
 * const modal = buildLocalizedModal({ modalClass: EditProfileModal, locale, data: { userId } });
 */
export function buildLocalizedModal(options: BuildLocalizedModalOptions): ModalBuilder {
  return localizedModalBuilder.build(options);
}

export type { ModalI18nKeys, ModalFieldI18nKeys, ModalChoiceI18nKeys };
