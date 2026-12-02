import { definePlugin } from '@spraxium/core';

import type { I18nConfig } from './interfaces/i18n-config.interface';
import { I18N_CONFIG } from './i18n-config.token';
import { I18nModule } from './i18n.module';
import { i18nSchema } from './i18n.schema';

export default definePlugin<I18nConfig>({
  id: '@spraxium/i18n',

  module: I18nModule,
  configToken: I18N_CONFIG,

  schema: i18nSchema,
});
