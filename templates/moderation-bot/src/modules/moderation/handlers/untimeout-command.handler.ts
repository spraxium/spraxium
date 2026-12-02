import { Ctx, Inject, SlashCommandHandler, SlashUserOption, UseGuards, withOptions } from '@spraxium/common';
import { GuildOnly, PermissionGuard } from '@spraxium/core';
import { type ChatInputCommandInteraction, MessageFlags, type User } from 'discord.js';

import { ModerationCommand } from '../commands/moderation.command';
import { ModerationService } from '../services/moderation.service';

@UseGuards(GuildOnly, withOptions(PermissionGuard, { permissions: ['ModerateMembers'] }))
@SlashCommandHandler(ModerationCommand, { sub: 'untimeout' })
export class UntimeoutCommandHandler {
  constructor(@Inject(ModerationService) private readonly moderation: ModerationService) {}

  async handle(
    @Ctx() interaction: ChatInputCommandInteraction,
    @SlashUserOption('member') member: User,
  ): Promise<void> {
    if (!interaction.inCachedGuild()) {
      await interaction.reply({
        content: 'This server is still loading. Try again in a moment.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const result = await this.moderation.setTimeout(interaction.member, member.id, null);
    await interaction.editReply({ content: result, allowedMentions: { parse: [] } });
  }
}
