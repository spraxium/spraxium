import {
  Ctx,
  Inject,
  SlashCommandHandler,
  SlashIntegerOption,
  SlashStringOption,
  SlashUserOption,
  UseGuards,
  withOptions,
} from '@spraxium/common';
import { GuildOnly, PermissionGuard } from '@spraxium/core';
import { type ChatInputCommandInteraction, MessageFlags, type User } from 'discord.js';

import { ModerationCommand } from '../commands/moderation.command';
import { ModerationService } from '../services/moderation.service';

@UseGuards(GuildOnly, withOptions(PermissionGuard, { permissions: ['ModerateMembers'] }))
@SlashCommandHandler(ModerationCommand, { sub: 'timeout' })
export class TimeoutCommandHandler {
  constructor(@Inject(ModerationService) private readonly moderation: ModerationService) {}

  async handle(
    @Ctx() interaction: ChatInputCommandInteraction,
    @SlashUserOption('member') member: User,
    @SlashIntegerOption('minutes') minutes: number,
    @SlashStringOption('reason') reason: string | null,
  ): Promise<void> {
    if (!interaction.inCachedGuild()) {
      await interaction.reply({
        content: 'This server is still loading. Try again in a moment.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const result = await this.moderation.setTimeout(interaction.member, member.id, minutes, reason);
    await interaction.editReply({ content: result, allowedMentions: { parse: [] } });
  }
}
