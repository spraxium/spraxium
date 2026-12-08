import {
  ApplicationCommandType,
  ContextMenuCommandBuilder,
  InteractionContextType,
  type RESTPostAPIContextMenuApplicationCommandsJSONBody,
} from 'discord.js';
import type { ContextMenuRegistry } from './context-menu.registry';
import type { ResolvedContextMenuCommand } from './interfaces';

export class ContextMenuRegistrar {
  constructor(private readonly registry: ContextMenuRegistry) {}

  public buildPayloads(): Array<RESTPostAPIContextMenuApplicationCommandsJSONBody> {
    const payloads: Array<RESTPostAPIContextMenuApplicationCommandsJSONBody> = [];

    for (const [guildId, commands] of this.registry.publicationPlan().entries()) {
      if (guildId !== null) continue;
      for (const resolved of commands.values()) {
        payloads.push(this.buildSinglePayload(resolved, true));
      }
    }

    return payloads;
  }

  public buildGuildGroupedPayloads(): Map<string, Array<RESTPostAPIContextMenuApplicationCommandsJSONBody>> {
    const grouped = new Map<string, Array<RESTPostAPIContextMenuApplicationCommandsJSONBody>>();

    for (const [guildId, commands] of this.registry.publicationPlan().entries()) {
      if (guildId === null) continue;

      const list: Array<RESTPostAPIContextMenuApplicationCommandsJSONBody> = [];
      for (const resolved of commands.values()) {
        list.push(this.buildSinglePayload(resolved, false));
      }

      grouped.set(guildId, list);
    }

    return grouped;
  }

  public hasGlobalDestination(): boolean {
    return this.registry.publicationPlan().hasDestination(null);
  }

  private buildSinglePayload(
    resolved: ResolvedContextMenuCommand,
    global: boolean,
  ): RESTPostAPIContextMenuApplicationCommandsJSONBody {
    const builder = new ContextMenuCommandBuilder()
      .setName(resolved.config.name)
      .setType(
        resolved.config.type === 'user' ? ApplicationCommandType.User : ApplicationCommandType.Message,
      );

    if (global && resolved.config.dmPermission !== undefined) {
      builder.setContexts(
        resolved.config.dmPermission
          ? [
              InteractionContextType.Guild,
              InteractionContextType.BotDM,
              InteractionContextType.PrivateChannel,
            ]
          : [InteractionContextType.Guild],
      );
    }

    if (resolved.config.defaultMemberPermissions !== undefined) {
      builder.setDefaultMemberPermissions(resolved.config.defaultMemberPermissions);
    }

    const payload = builder.toJSON() as RESTPostAPIContextMenuApplicationCommandsJSONBody & {
      nsfw?: boolean;
    };
    if (resolved.config.nsfw) payload.nsfw = true;
    return payload;
  }
}
