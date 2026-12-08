import { Inject, Injectable, Optional, type SpraxiumOnBoot, type SpraxiumOnShutdown } from '@spraxium/common';
import { SlashLocalizationBridge } from '@spraxium/core';
import { ANSI, logger } from '@spraxium/logger';

import { buildSlashLocalizations } from './helpers/slash-localizations';
import { I18N_CONFIG } from './i18n-config.token';
import type { I18nConfig } from './interfaces/i18n-config.interface';
import type { I18nStore } from './interfaces/i18n-store.interface';
import { ReferenceLoader } from './loaders/reference-loader';
import { LocaleRegistry } from './registry/locale-registry';
import { PluralResolver } from './resolvers/plural-resolver';
import { I18nService } from './service/i18n.service';
import { I18nStoreRegistry } from './stores/i18n-store.registry';

@Injectable()
export class I18nLifecycle implements SpraxiumOnBoot, SpraxiumOnShutdown {
  private activeStore: I18nStore | null = null;
  private unsubscribeStore: (() => void) | null = null;
  private ownsBridgeProvider = false;

  constructor(
    @Inject(I18nService) private readonly i18nService: I18nService,
    @Optional() @Inject(I18N_CONFIG) private readonly options?: Readonly<I18nConfig>,
  ) {}

  async onBoot(): Promise<void> {
    const config = this.options;

    if (!config) {
      logger.debug('i18n plugin not configured, skipping');
      return;
    }
    if (this.activeStore) return;

    LocaleRegistry.reset();
    PluralResolver.reset();

    LocaleRegistry.initialize(config.defaultLocale, {});
    LocaleRegistry.setFallbackLocales(config.fallbackLocales ?? {});

    if (config.references.length > 0) {
      ReferenceLoader.load(config.references, process.cwd());

      if (!LocaleRegistry.has(config.defaultLocale)) {
        logger.warn(
          `[spraxium/i18n] Default locale "${config.defaultLocale}" was not found in any configured reference.`,
        );
      }
    }

    if (config.pluralRules) {
      PluralResolver.setRules(config.pluralRules);
    }

    const store = I18nStoreRegistry.get();
    this.activeStore = store;
    this.i18nService.bind(store, config.fallbackLocales, I18nStoreRegistry.isInitialized());

    const unsubscribe = I18nStoreRegistry.subscribe((nextStore, registrationOptions) => {
      this.activeStore = nextStore;
      this.i18nService.bind(nextStore, config.fallbackLocales, registrationOptions.initialized === true);
    });
    this.unsubscribeStore = unsubscribe;

    try {
      await this.i18nService.initializeStore();
    } catch (error) {
      if (this.unsubscribeStore === unsubscribe) {
        try {
          await this.onShutdown();
        } catch (closeError) {
          throw new AggregateError(
            [error, closeError],
            '[spraxium/i18n] Store initialization and cleanup failed',
          );
        }
      }
      throw error;
    }
    if (this.unsubscribeStore !== unsubscribe) return;

    // Bridge so the slash registrar can call buildSlashLocalizations without importing i18n directly
    SlashLocalizationBridge.setProvider((keys) => buildSlashLocalizations(keys));
    this.ownsBridgeProvider = true;

    const localeCount = LocaleRegistry.locales().length;
    logger.raw(`${ANSI.green('✔')}  i18n loaded, ${localeCount} locale(s), default: ${config.defaultLocale}`);
  }

  async onShutdown(): Promise<void> {
    const store = this.activeStore;
    if (!store) return;

    this.activeStore = null;
    this.unsubscribeStore?.();
    this.unsubscribeStore = null;

    if (this.ownsBridgeProvider) {
      SlashLocalizationBridge.reset();
      this.ownsBridgeProvider = false;
    }

    if (I18nStoreRegistry.has() && I18nStoreRegistry.get() === store) {
      I18nStoreRegistry.reset();
    }

    try {
      await this.i18nService.shutdown();
    } finally {
      if (!this.activeStore) {
        LocaleRegistry.reset();
        PluralResolver.reset();
      }
    }
  }
}
