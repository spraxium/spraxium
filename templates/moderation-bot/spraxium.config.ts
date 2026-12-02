import { defineConfig } from '@spraxium/core';

export default defineConfig((env) => ({
  debug: env.isNeutral,

  plugins: {},

  slash: {
    guilds: process.env.SLASH_GUILD_IDS,
  },
}));
