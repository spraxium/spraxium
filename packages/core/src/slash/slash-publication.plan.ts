import type { Constructor } from '@spraxium/common';

import { CommandPublicationPlan } from './command-publication.plan';
import type { ResolvedSlashCommand } from './interfaces/resolved-slash-command.interface';
import type { SlashPublishingConfig } from './interfaces/slash-publishing-config.interface';

export class SlashPublicationPlan {
  private readonly plan: CommandPublicationPlan<ResolvedSlashCommand>;

  constructor(
    commands: ReadonlyMap<Constructor, ResolvedSlashCommand>,
    config: SlashPublishingConfig = {},
    projectRoot = process.cwd(),
    knownCommands?: ReadonlySet<Constructor>,
  ) {
    this.plan = new CommandPublicationPlan(commands, config, {
      commandLabel: 'slash command',
      scopeKey: (command) => command.config.name.toLowerCase(),
      knownCommands,
      projectRoot,
    });
  }

  get size(): number {
    return this.plan.size;
  }

  entries(): IterableIterator<[string | null, ReadonlyMap<string, ResolvedSlashCommand>]> {
    return this.plan.entries();
  }

  find(name: string, guildId: string | null): ResolvedSlashCommand | undefined {
    return this.plan.find(name.toLowerCase(), guildId);
  }

  hasDestination(guildId: string | null): boolean {
    return this.plan.hasDestination(guildId);
  }
}
