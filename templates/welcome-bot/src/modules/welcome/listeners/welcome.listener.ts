import { Inject, Listener, On } from '@spraxium/common';
import { Logger } from '@spraxium/logger';
import { ChannelType, escapeMarkdown, Events, type GuildMember, PermissionFlagsBits } from 'discord.js';

import { AppEnv } from '../../../app.env';

@Listener(Events.GuildMemberAdd)
export class WelcomeListener {
  private readonly logger = new Logger(WelcomeListener.name);

  constructor(@Inject(AppEnv) private readonly environment: AppEnv) {}

  @On()
  async welcome(member: GuildMember): Promise<void> {
    if (member.user.bot) return;

    const { guild } = member;
    const { welcomeChannelId } = this.environment;
    const channel = welcomeChannelId ? guild.channels.cache.get(welcomeChannelId) : guild.systemChannel;

    if (channel?.type !== ChannelType.GuildText && channel?.type !== ChannelType.GuildAnnouncement) {
      return;
    }

    const permissions = channel.permissionsFor(member.client.user);
    if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
      this.logger.warn(`Give the bot permission to view and send messages in channel ${channel.id}.`);
      return;
    }

    await channel.send({
      content: `Welcome to **${escapeMarkdown(guild.name)}**, <@${member.id}>!`,
      allowedMentions: { parse: [], users: [member.id] },
    });
  }
}
