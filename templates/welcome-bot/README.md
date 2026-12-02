# {{name}}

{{description}}

## Run the bot

1. Copy `.env.example` to `.env` and set `DISCORD_TOKEN`.
2. Enable **Server Members Intent** in the bot’s settings in the Discord Developer Portal.
3. Give the bot **View Channel** and **Send Messages** in the welcome channel, then run the project's `dev` script.

Uncomment `WELCOME_CHANNEL_ID` and set it to a text or announcement channel ID to greet people in that server. Leave the line commented to use each server’s system channel. When a fixed ID is set, other servers have no matching welcome channel. New bot accounts are skipped.

Edit `src/modules/welcome/listeners/welcome.listener.ts` to customize the message.

[Discord Gateway intents](https://docs.discord.com/developers/events/gateway#privileged-intents)
