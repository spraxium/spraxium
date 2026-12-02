---
'@spraxium/core': minor
---

Set the default server for a bot’s slash commands in `spraxium.config.ts` and activate installed plugins by package name.

~~~ts
import { defineConfig } from '@spraxium/core';

export default defineConfig({
  slash: { guilds: process.env.SLASH_GUILD_IDS },

  plugins: {
    '@spraxium/components': {},
  },
});
~~~

`SLASH_GUILD_IDS` accepts a single ID or a comma-separated list. A server can also include or exclude commands by folder or class.

When updating a 0.10 bot, move each plugin’s options under its package key and remove the old setup calls. Core validates plugin options before connecting to Discord and logs any duplicate IDs. [Plugin migration guide](https://spraxium.com/en/guide/config-plugins)
