import { defineConfig } from '@spraxium/core';
import { componentsConfig } from './config/components.config';
import { i18nConfig } from './config/i18n.config';

export default defineConfig((env) => ({
  debug: env.isNeutral,

  plugins: {
    '@spraxium/components': componentsConfig,
    '@spraxium/i18n': i18nConfig,
  },
}));
