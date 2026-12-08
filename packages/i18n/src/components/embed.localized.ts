import 'reflect-metadata';
import type {
  EmbedAuthorConfig,
  EmbedDescriptionDef,
  EmbedFieldDef,
  EmbedFooterConfig,
  EmbedI18nKeys,
  EmbedSchema,
} from '@spraxium/components';
import type { EmbedBuilder } from 'discord.js';
import { ComponentsRuntime } from './components-runtime';
import type { ComponentConstructor, ComponentsTargetConstructor } from './types/component-constructor.type';
import { resolveKey } from './utils';

export interface BuildLocalizedEmbedOptions {
  /** Class decorated with `@Embed`. */
  embedClass: ComponentConstructor;
  /** Discord locale string, e.g. `'pt-BR'`. */
  locale: string;
  /** Runtime data forwarded to field value factories. */
  data?: unknown;
}

/**
 * Builds localized Discord embeds by cloning `@Embed` metadata onto an ephemeral proxy class
 * before delegating to `EmbedFactory.build()`.
 *
 * This preserves `author.iconUrl` and `footer.iconUrl`, avoids double `@EmbedWhen` evaluation,
 * prevents field-index drift when `EmbedFactory` skips empty fields, respects static-vs-dynamic
 * contracts, and never mutates the original class metadata.
 */
class LocalizedEmbedBuilder {
  build(options: BuildLocalizedEmbedOptions): EmbedBuilder {
    const { COMPONENT_METADATA_KEYS, EmbedFactory } = ComponentsRuntime.require();
    const { embedClass: EmbedClass, locale, data } = options;

    const schema = Reflect.getMetadata(COMPONENT_METADATA_KEYS.EMBED_COMPONENT, EmbedClass) as
      | EmbedSchema
      | undefined;

    if (!schema) {
      return EmbedFactory.build(EmbedClass as unknown as ComponentsTargetConstructor, data);
    }

    const localizedClass = this.createProxyClass(EmbedClass);

    if (schema.i18n) {
      this.applySchemaI18n(localizedClass, EmbedClass, schema, schema.i18n, locale, COMPONENT_METADATA_KEYS);
    }

    this.applyFieldI18n(localizedClass, EmbedClass, locale, COMPONENT_METADATA_KEYS.EMBED_FIELDS_LIST);

    return EmbedFactory.build(localizedClass, data);
  }

  private createProxyClass(EmbedClass: ComponentConstructor): ComponentsTargetConstructor {
    class LocalizedEmbed {}
    Object.setPrototypeOf(LocalizedEmbed, EmbedClass);
    Object.defineProperty(LocalizedEmbed, 'name', { value: EmbedClass.name });
    return LocalizedEmbed;
  }

  private applySchemaI18n(
    localizedClass: ComponentsTargetConstructor,
    EmbedClass: ComponentConstructor,
    schema: EmbedSchema,
    i18n: EmbedI18nKeys,
    locale: string,
    keys: ReturnType<typeof ComponentsRuntime.require>['COMPONENT_METADATA_KEYS'],
  ): void {
    const nextSchema: EmbedSchema = { ...schema };

    const titleOverride = resolveKey(i18n.title, locale);
    if (titleOverride !== undefined) {
      const propTitle: unknown = Reflect.getMetadata(keys.EMBED_TITLE, EmbedClass);
      const effectiveTitle = propTitle ?? schema.title;
      if (typeof effectiveTitle !== 'function') {
        Reflect.defineMetadata(keys.EMBED_TITLE, titleOverride, localizedClass);
      }
    }

    const descOverride = resolveKey(i18n.description, locale);
    if (descOverride !== undefined) {
      const descField = Reflect.getMetadata(keys.EMBED_DESCRIPTION_FIELD, EmbedClass) as
        | EmbedDescriptionDef
        | undefined;
      if (descField) {
        if (typeof descField.value !== 'function') {
          Reflect.defineMetadata(
            keys.EMBED_DESCRIPTION_FIELD,
            { ...descField, value: descOverride },
            localizedClass,
          );
        }
      } else if (typeof schema.description !== 'function') {
        nextSchema.description = descOverride;
      }
    }

    const authorNameOverride = resolveKey(i18n.authorName, locale);
    if (authorNameOverride !== undefined) {
      const existingAuthor =
        (Reflect.getMetadata(keys.EMBED_AUTHOR, EmbedClass) as
          | EmbedAuthorConfig
          | ((d: unknown) => EmbedAuthorConfig)
          | undefined) ?? schema.author;

      if (typeof existingAuthor === 'function') {
        Reflect.defineMetadata(
          keys.EMBED_AUTHOR,
          (d: unknown) => ({ ...existingAuthor(d), name: authorNameOverride }),
          localizedClass,
        );
      } else if (existingAuthor) {
        Reflect.defineMetadata(
          keys.EMBED_AUTHOR,
          { ...existingAuthor, name: authorNameOverride },
          localizedClass,
        );
      } else {
        Reflect.defineMetadata(keys.EMBED_AUTHOR, { name: authorNameOverride }, localizedClass);
      }
    }

    const footerTextOverride = resolveKey(i18n.footerText, locale);
    if (footerTextOverride !== undefined) {
      const existingFooter =
        (Reflect.getMetadata(keys.EMBED_FOOTER, EmbedClass) as
          | string
          | EmbedFooterConfig
          | ((d: unknown) => string | EmbedFooterConfig)
          | undefined) ?? schema.footer;

      if (typeof existingFooter === 'function') {
        Reflect.defineMetadata(
          keys.EMBED_FOOTER,
          (d: unknown) => {
            const resolved = existingFooter(d);
            return typeof resolved === 'string'
              ? { text: footerTextOverride }
              : { ...resolved, text: footerTextOverride };
          },
          localizedClass,
        );
      } else if (typeof existingFooter === 'object' && existingFooter !== null) {
        Reflect.defineMetadata(
          keys.EMBED_FOOTER,
          { ...existingFooter, text: footerTextOverride },
          localizedClass,
        );
      } else {
        Reflect.defineMetadata(keys.EMBED_FOOTER, { text: footerTextOverride }, localizedClass);
      }
    }

    Reflect.defineMetadata(keys.EMBED_COMPONENT, nextSchema, localizedClass);
  }

  private applyFieldI18n(
    localizedClass: ComponentsTargetConstructor,
    EmbedClass: ComponentConstructor,
    locale: string,
    fieldsListKey: string,
  ): void {
    const fieldDefs = Reflect.getMetadata(fieldsListKey, EmbedClass) as Array<EmbedFieldDef> | undefined;
    if (!fieldDefs || fieldDefs.length === 0) return;

    const localizedFields: Array<EmbedFieldDef> = [];

    for (const field of fieldDefs) {
      if (!field.i18n) {
        localizedFields.push(field);
        continue;
      }

      const nameOverride = typeof field.name === 'string' ? resolveKey(field.i18n.name, locale) : undefined;
      const valueOverride =
        typeof field.value === 'string' ? resolveKey(field.i18n.value, locale) : undefined;

      if (nameOverride === undefined && valueOverride === undefined) {
        localizedFields.push(field);
        continue;
      }

      localizedFields.push({
        ...field,
        ...(nameOverride !== undefined && { name: nameOverride }),
        ...(valueOverride !== undefined && { value: valueOverride }),
      });
    }

    Reflect.defineMetadata(fieldsListKey, localizedFields, localizedClass);
  }
}

const localizedEmbedBuilder = new LocalizedEmbedBuilder();

/**
 * Builds a Discord embed with i18n keys resolved for the given locale.
 * Resolves schema-level overrides (title, static description, author name, footer text)
 * and field-level name/value overrides for static string fields while preserving
 * `author.iconUrl`, `footer.iconUrl`, dynamic factories, and `@EmbedWhen` predicates.
 *
 * @example
 * const embed = buildLocalizedEmbed({ embedClass: StatsEmbed, locale, data: statsData });
 * await interaction.reply({ embeds: [embed] });
 */
export function buildLocalizedEmbed(options: BuildLocalizedEmbedOptions): EmbedBuilder {
  return localizedEmbedBuilder.build(options);
}
