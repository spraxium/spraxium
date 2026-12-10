import type { SpraxiumLoggerConfig } from '@spraxium/logger';

export const loggerConfig: SpraxiumLoggerConfig = {
  maskTokens: true,
  commandLogging: true,
  levels: [
    { name: 'http', color: 'blueBright' },
    { name: 'database', color: 'magentaBright' },
  ],
  discord: {
    type: 'channel',
    levels: ['error', 'warn', 'command'],
    channelId: process.env.LOGGER_DISCORD_CHANNEL_ID ?? '',
    embed: {
      description: '{{message}}',
      timestamp: true,
      fields: [
        { name: 'Command', value: '{{command}}', inline: true },
        { name: 'User', value: '{{user}}', inline: true },
        { name: 'Guild', value: '{{guild}}', inline: true },
      ],
    },
  },
};
