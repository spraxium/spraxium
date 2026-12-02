import { defineConfig } from '@spraxium/core';
import { i18nConfig } from './config/i18n.config';

export default defineConfig((env) => ({
  debug: env.isNeutral,

  plugins: {
    '@spraxium/i18n': i18nConfig,
  },
}));
