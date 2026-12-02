import type { TemplateDefinition } from '../interfaces';

export const NewCommandConstant = {
  ALL_PACKAGE_MANAGERS: ['pnpm', 'bun', 'yarn', 'npm'] as const,

  CORE_PACKAGES: [
    '@spraxium/common',
    '@spraxium/core',
    '@spraxium/env',
    '@spraxium/logger',
    'discord.js',
  ] as const,

  CLI_DEV_PACKAGES: ['@spraxium/cli', 'typescript', '@types/node', 'tsdown'] as const,

  EXTRA_PACKAGES: [
    {
      pkg: '@spraxium/components',
      label: 'components',
      pluginOptions: [],
    },

    {
      pkg: '@spraxium/schedule',
      label: 'schedule',
      pluginOptions: [],
    },

    {
      pkg: '@spraxium/i18n',
      label: 'i18n',
      pluginOptions: ["defaultLocale: 'en-US',", 'references: [],'],
    },

    {
      pkg: '@spraxium/signal',
      label: 'signal',
      pluginOptions: [
        "channelId: process.env.SIGNAL_CHANNEL_ID ?? '',",
        'allowedWebhookIds:',
        '  process.env.SIGNAL_WEBHOOK_IDS',
        "    ?.split(',')",
        '    .map((id) => id.trim())',
        '    .filter(Boolean) ?? [],',
        "hmacSecret: process.env.SIGNAL_HMAC_SECRET ?? '',",
      ],
    },

    {
      pkg: '@spraxium/signal-client',
      label: 'signal-client',
      pluginOptions: null,
    },

    {
      pkg: '@spraxium/webhook',
      label: 'webhook',
      pluginOptions: ['webhooks: {},'],
    },
  ] as const,

  TEMPLATES: [
    {
      id: 'default',
      label: 'default',
      description: 'Minimal Discord bot, pick your modules interactively',
      extraPackages: [],
    },

    {
      id: 'slash-bot',
      label: 'slash-bot',
      description: 'Discord bot with a ready-to-use /ping slash command',
      extraPackages: [],
    },

    {
      id: 'moderation-bot',
      label: 'moderation-bot',
      description: 'Server moderation with /mod timeout and /mod untimeout',
      extraPackages: [],
    },

    {
      id: 'welcome-bot',
      label: 'welcome-bot',
      description: 'Welcome new members in a text channel when they join',
      extraPackages: [],
    },
  ] satisfies ReadonlyArray<TemplateDefinition>,
} as const;
