import type { Constructor, ContextMenuCommandType } from '@spraxium/common';

import { CommandPublicationPlan } from '../slash/command-publication.plan';
import type { SlashPublishingConfig } from '../slash/interfaces/slash-publishing-config.interface';
import type { ResolvedContextMenuCommand } from './interfaces';

export class ContextMenuPublicationPlan {
  private readonly plan: CommandPublicationPlan<ResolvedContextMenuCommand>;

  constructor(
    commands: ReadonlyMap<Constructor, ResolvedContextMenuCommand>,
    config: SlashPublishingConfig = {},
    projectRoot = process.cwd(),
    knownCommands?: ReadonlySet<Constructor>,
  ) {
    this.plan = new CommandPublicationPlan(commands, config, {
      commandLabel: 'context menu command',
      scopeKey: (command) =>
        ContextMenuPublicationPlan.buildScopeKey(command.config.name, command.config.type),
      knownCommands,
      projectRoot,
    });
  }

  get size(): number {
    return this.plan.size;
  }

  entries(): IterableIterator<[string | null, ReadonlyMap<string, ResolvedContextMenuCommand>]> {
    return this.plan.entries();
  }

  find(
    name: string,
    type: ContextMenuCommandType,
    guildId: string | null,
  ): ResolvedContextMenuCommand | undefined {
    return this.plan.find(ContextMenuPublicationPlan.buildScopeKey(name, type), guildId);
  }

  hasDestination(guildId: string | null): boolean {
    return this.plan.hasDestination(guildId);
  }

  private static buildScopeKey(name: string, type: ContextMenuCommandType): string {
    return `${type}:${name.toLowerCase()}`;
  }
}
