import type { I18nConfig } from '@spraxium/i18n';

export const i18nConfig = {
  defaultLocale: 'en-US',

  references: [
    {
      name: 'commands',
      path: './locales',
    },
  ],
} satisfies I18nConfig;
