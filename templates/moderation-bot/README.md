# {{name}}

{{description}}

## Run the bot

1. Copy `.env.example` to `.env` and set `DISCORD_TOKEN`.
2. Invite the bot as an application with slash commands. Give the bot **Moderate Members** and place its highest role above the members it will moderate.
3. Run the project's `dev` script and try `/mod timeout` or `/mod untimeout` inside a server.

Moderators also need **Moderate Members**. The commands check the moderator’s role against the target and send private confirmations. Use `/mod timeout` with a duration from 1 to 1,440 minutes. The optional `reason` goes to the Discord audit log.

Set `SLASH_GUILD_IDS` to one or more server IDs separated by commas to try the commands in specific servers. Leave the variable unset for global slash registration.

## Extend the template

Add command definitions and handlers in `src/modules/moderation`. The service in `src/modules/moderation/services/moderation.service.ts` owns changes to member timeouts.
