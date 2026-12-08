import 'reflect-metadata';
import type {
  ButtonComponentMeta,
  SelectComponentMeta,
  SelectOptionConfig,
  SpraxiumContext,
  V2ActionRowConfig,
  V2ChildDef,
  V2ReplyPayload,
  V2SectionConfig,
  V2TextDisplayConfig,
} from '@spraxium/components';
import { MessageFlags } from 'discord.js';
import type { ContainerBuilder } from 'discord.js';
import { ComponentsRuntime } from './components-runtime';
import { resolveSelectOptionI18n } from './select.localized';
import type { ComponentConstructor, ComponentsTargetConstructor } from './types/component-constructor.type';
import { resolveKey } from './utils';

export interface LocalizedV2Service {
  build(
    cls: ComponentsTargetConstructor,
    data?: unknown,
    context?: SpraxiumContext<unknown>,
  ): ContainerBuilder | Promise<ContainerBuilder>;
}

export interface BuildLocalizedV2Options {
  /** Class decorated with `@V2Container`. */
  containerClass: ComponentConstructor;
  /** Discord locale string, e.g. `'pt-BR'`. */
  locale: string;
  /**
   * `V2Service` instance from the DI container (supports both async `V2Service.build()`
   * and synchronous custom builders).
   */
  v2Service: LocalizedV2Service;
  /** Optional runtime data forwarded to dynamic child factories. */
  data?: unknown;
  /** Optional flow context forwarded to `v2Service.build()`. */
  context?: SpraxiumContext<unknown>;
}

/**
 * Builds localized Components V2 payloads without mutating shared decorator metadata.
 *
 * Clones `@V2Container` child metadata onto an ephemeral proxy class per invocation,
 * making concurrent asynchronous builds completely isolated and exception-safe.
 */
class LocalizedV2ContainerBuilder {
  async build(options: BuildLocalizedV2Options): Promise<V2ReplyPayload> {
    const { COMPONENT_METADATA_KEYS } = ComponentsRuntime.require();
    const { containerClass: ContainerClass, locale, v2Service, data, context } = options;

    const localizedClass = this.createLocalizedContainerClass(
      ContainerClass,
      locale,
      COMPONENT_METADATA_KEYS,
    );
    const container = await v2Service.build(localizedClass, data, context);

    return {
      components: [container],
      flags: MessageFlags.IsComponentsV2,
    };
  }

  private createLocalizedContainerClass(
    ContainerClass: ComponentConstructor,
    locale: string,
    keys: ReturnType<typeof ComponentsRuntime.require>['COMPONENT_METADATA_KEYS'],
  ): ComponentsTargetConstructor {
    class LocalizedV2Container {}
    Object.setPrototypeOf(LocalizedV2Container, ContainerClass);
    Object.defineProperty(LocalizedV2Container, 'name', { value: ContainerClass.name });

    const children = Reflect.getMetadata(keys.V2_CHILDREN, ContainerClass) as Array<V2ChildDef> | undefined;
    if (!children || children.length === 0) {
      return LocalizedV2Container;
    }

    const localizedChildren: Array<V2ChildDef> = [];
    for (const child of children) {
      localizedChildren.push(this.localizeChild(child, locale, keys));
    }

    Reflect.defineMetadata(keys.V2_CHILDREN, localizedChildren, LocalizedV2Container);
    return LocalizedV2Container;
  }

  private localizeChild(
    child: V2ChildDef,
    locale: string,
    keys: ReturnType<typeof ComponentsRuntime.require>['COMPONENT_METADATA_KEYS'],
  ): V2ChildDef {
    if (child.type === 'textDisplay') {
      const cfg = child.config as V2TextDisplayConfig;
      if (cfg.i18n?.content && typeof cfg.content === 'string') {
        const override = resolveKey(cfg.i18n.content, locale);
        if (override !== undefined) {
          return { ...child, config: { ...cfg, content: override } };
        }
      }
      return child;
    }

    if (child.type === 'section') {
      const cfg = child.config as V2SectionConfig;
      let nextCfg: V2SectionConfig = cfg;
      let changed = false;

      if (cfg.i18n?.text && typeof cfg.text === 'string') {
        const override = resolveKey(cfg.i18n.text, locale);
        if (override !== undefined) {
          nextCfg = { ...nextCfg, text: override };
          changed = true;
        }
      }

      if (cfg.button) {
        const localizedButton = this.localizeButtonClass(cfg.button, locale, keys.BUTTON_COMPONENT);
        if (localizedButton !== cfg.button) {
          nextCfg = { ...nextCfg, button: localizedButton };
          changed = true;
        }
      }

      return changed ? { ...child, config: nextCfg } : child;
    }

    if (child.type === 'actionRow') {
      const cfg = child.config as V2ActionRowConfig;
      if (typeof cfg.components === 'function') {
        const factory = cfg.components;
        return {
          ...child,
          config: {
            ...cfg,
            components: (d: unknown) => this.localizeRowComponents(factory(d), locale, keys),
          },
        };
      }

      const localizedComponents = this.localizeRowComponents(cfg.components, locale, keys);
      return {
        ...child,
        config: {
          ...cfg,
          components: localizedComponents,
        },
      };
    }

    return child;
  }

  private localizeRowComponents(
    classes: ReadonlyArray<ComponentsTargetConstructor>,
    locale: string,
    keys: ReturnType<typeof ComponentsRuntime.require>['COMPONENT_METADATA_KEYS'],
  ): Array<ComponentsTargetConstructor> {
    const localized: Array<ComponentsTargetConstructor> = [];

    for (const cls of classes) {
      if (Reflect.hasMetadata(keys.BUTTON_COMPONENT, cls)) {
        localized.push(this.localizeButtonClass(cls, locale, keys.BUTTON_COMPONENT));
      } else if (Reflect.hasMetadata(keys.SELECT_COMPONENT, cls)) {
        localized.push(
          this.localizeSelectClass(cls, locale, keys.SELECT_COMPONENT, keys.SELECT_OPTIONS_LIST),
        );
      } else {
        localized.push(cls);
      }
    }

    return localized;
  }

  private localizeButtonClass(
    ButtonClass: ComponentsTargetConstructor,
    locale: string,
    buttonKey: string,
  ): ComponentsTargetConstructor {
    const meta = Reflect.getMetadata(buttonKey, ButtonClass) as ButtonComponentMeta | undefined;
    if (!meta?.i18n) return ButtonClass;

    const labelOverride = resolveKey(meta.i18n.label, locale);
    const emojiOverride = resolveKey(meta.i18n.emoji, locale);
    if (labelOverride === undefined && emojiOverride === undefined) return ButtonClass;

    const localizedMeta: ButtonComponentMeta = {
      ...meta,
      ...(labelOverride !== undefined && { label: labelOverride }),
      ...(emojiOverride !== undefined && { emoji: emojiOverride }),
    };

    class LocalizedV2Button {}
    Object.defineProperty(LocalizedV2Button, 'name', { value: ButtonClass.name });
    Reflect.defineMetadata(buttonKey, localizedMeta, LocalizedV2Button);
    return LocalizedV2Button;
  }

  private localizeSelectClass(
    SelectClass: ComponentsTargetConstructor,
    locale: string,
    selectKey: string,
    optionsListKey: string,
  ): ComponentsTargetConstructor {
    const meta = Reflect.getMetadata(selectKey, SelectClass) as SelectComponentMeta | undefined;
    if (!meta) return SelectClass;

    const placeholderOverride = meta.i18n ? resolveKey(meta.i18n.placeholder, locale) : undefined;
    const staticOptions =
      (Reflect.getMetadata(optionsListKey, SelectClass) as Array<SelectOptionConfig> | undefined) ?? [];

    const localizedOptions: Array<SelectOptionConfig> = [];
    for (const opt of staticOptions) {
      localizedOptions.push(resolveSelectOptionI18n(opt, locale));
    }

    const dynamicOptionsFn = meta.dynamicOptions;
    const localizedMeta: SelectComponentMeta = {
      ...meta,
      ...(placeholderOverride !== undefined && { placeholder: placeholderOverride }),
      ...(dynamicOptionsFn && {
        dynamicOptions: async (data: unknown): Promise<Array<SelectOptionConfig>> => {
          const dynamicOpts = await dynamicOptionsFn(data);
          const resolved: Array<SelectOptionConfig> = [];
          for (const opt of dynamicOpts) {
            resolved.push(resolveSelectOptionI18n(opt, locale));
          }
          return resolved;
        },
      }),
    };

    class LocalizedV2Select {}
    Object.defineProperty(LocalizedV2Select, 'name', { value: SelectClass.name });
    Reflect.defineMetadata(selectKey, localizedMeta, LocalizedV2Select);
    Reflect.defineMetadata(optionsListKey, localizedOptions, LocalizedV2Select);
    return LocalizedV2Select;
  }
}

const localizedV2ContainerBuilder = new LocalizedV2ContainerBuilder();

/**
 * Builds a localized Components V2 container by resolving `i18n` keys on static
 * `textDisplay` and `section` children as well as embedded static `@Button` and select
 * classes inside `@V2Section` and `@V2Row`, then delegating to `v2Service.build()`.
 *
 * Dynamic function-based `content`/`text` values are passed through unchanged.
 *
 * @example
 * const reply = await buildLocalizedV2({ containerClass: WelcomeContainer, locale, v2Service: this.v2 });
 * await interaction.reply(reply);
 */
export async function buildLocalizedV2(options: BuildLocalizedV2Options): Promise<V2ReplyPayload> {
  return localizedV2ContainerBuilder.build(options);
}
