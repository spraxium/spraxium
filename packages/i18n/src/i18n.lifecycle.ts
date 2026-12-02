import { Inject, Injectable, Optional, type SpraxiumOnBoot } from '@spraxium/common';
import { SlashLocalizationBridge } from '@spraxium/core';
import { ANSI, logger } from '@spraxium/logger';

import { buildSlashLocalizations } from './helpers/slash-localizations';
import { I18N_CONFIG } from './i18n-config.token';
import type { I18nConfig } from './interfaces/i18n-config.interface';
import { ReferenceLoader } from './loaders/reference-loader';
import { LocaleRegistry } from './registry/locale-registry';
import { PluralResolver } from './resolvers/plural-resolver';
import { I18nService } from './service/i18n.service';
import { I18nStoreRegistry } from './stores/i18n-store.registry';

@Injectable()
export class I18nLifecycle implements SpraxiumOnBoot {
  constructor(
    @Inject(I18nService) private readonly i18nService: I18nService,
    @Optional() @Inject(I18N_CONFIG) private readonly options?: Readonly<I18nConfig>,
  ) {}

  async onBoot(): Promise<void> {
    const config = this.options;

    if (!config) {
      logger.debug('i18n plugin not configured , skipping');
      return;
    }

    LocaleRegistry.reset();
    PluralResolver.reset();

    LocaleRegistry.initialize(config.defaultLocale, {});

    if (config.references.length > 0) {
      ReferenceLoader.load(config.references, process.cwd());
    }

    if (config.pluralRules) {
      PluralResolver.setRules(config.pluralRules);
    }

    const store = I18nStoreRegistry.get();
    await store.init();

    this.i18nService.bind(store, config.fallbackLocales);

    // Bridge so the slash registrar can call buildSlashLocalizations without importing i18n directly
    SlashLocalizationBridge.setProvider((keys) => buildSlashLocalizations(keys));

    const localeCount = LocaleRegistry.locales().length;
    logger.raw(
      `${ANSI.green('✔')}  i18n loaded , ${localeCount} locale(s), default: ${config.defaultLocale}`,
    );
  }
}
