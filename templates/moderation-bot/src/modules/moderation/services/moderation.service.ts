import { Injectable } from '@spraxium/common';
import { DiscordAPIError, type Guild, type GuildMember, RESTJSONErrorCodes } from 'discord.js';

@Injectable()
export class ModerationService {
  async setTimeout(
    moderator: GuildMember,
    memberId: string,
    minutes: number | null,
    reason?: string | null,
  ): Promise<string> {
    if (moderator.id === memberId) return 'Choose a member other than yourself.';

    const target = await this.findMember(moderator.guild, memberId);
    if (!target) return 'This member is no longer in the server.';

    if (
      moderator.id !== moderator.guild.ownerId &&
      moderator.roles.highest.comparePositionTo(target.roles.highest) <= 0
    ) {
      return 'Your highest role must be above the target member’s highest role.';
    }

    if (!target.moderatable) return 'Check the bot’s Moderate Members permission and role position.';

    const duration = minutes === null ? null : minutes * 60_000;
    const auditReason = reason?.trim() || 'Requested through /mod';

    await target.timeout(duration, `Moderator ${moderator.id} — ${auditReason}`);

    if (minutes === null) return `Timeout removed for <@${target.id}>.`;

    return `Timed out <@${target.id}> for ${minutes} minute(s).`;
  }

  private async findMember(guild: Guild, memberId: string): Promise<GuildMember | null> {
    try {
      return await guild.members.fetch({ user: memberId, force: true });
    } catch (error) {
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMember) {
        return null;
      }

      throw error;
    }
  }
}
