import type { ComponentsConfig } from '@spraxium/components';

export const componentsConfig = {
  context: {
    storage: { type: 'file' },
    defaultTtl: 300,
  },

  button: { ephemeralErrors: true },

  select: { ephemeralErrors: true },
} satisfies ComponentsConfig;
