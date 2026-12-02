import { SlashCommand, SlashOption, SlashSubcommand } from '@spraxium/common';
import { PermissionFlagsBits } from 'discord.js';

@SlashCommand({
  name: 'mod',
  description: 'Manage member timeouts.',
  defaultMemberPermissions: PermissionFlagsBits.ModerateMembers,
  dmPermission: false,
})
export class ModerationCommand {
  @SlashOption.User('member', {
    description: 'Member to time out',
    required: true,
  })
  @SlashOption.Integer('minutes', {
    description: 'Timeout duration in minutes',
    required: true,
    min: 1,
    max: 1440,
  })
  @SlashOption.String('reason', {
    description: 'Optional reason for the audit log',
    maxLength: 400,
  })
  @SlashSubcommand({ name: 'timeout', description: 'Apply a timeout to a member' })
  timeout(): void {}

  @SlashOption.User('member', {
    description: 'Member whose timeout to remove',
    required: true,
  })
  @SlashSubcommand({ name: 'untimeout', description: 'Remove a member timeout' })
  untimeout(): void {}
}
