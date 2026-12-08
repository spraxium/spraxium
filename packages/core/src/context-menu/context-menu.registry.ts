import 'reflect-metadata';
import { METADATA_KEYS } from '@spraxium/common';
import type {
  Constructor,
  ContextMenuCommandConfig,
  ContextMenuCommandHandlerMetadata,
} from '@spraxium/common';
import type { SlashPublishingConfig } from '../slash/interfaces/slash-publishing-config.interface';
import { ContextMenuPublicationPlan } from './context-menu-publication.plan';
import type {
  ResolvedContextMenuCommand,
  ResolvedContextMenuEntry,
  ResolvedContextMenuHandler,
} from './interfaces';

export class ContextMenuRegistry {
  private readonly commands = new Map<Constructor, ResolvedContextMenuCommand>();
  private readonly handlers: Array<ResolvedContextMenuHandler> = [];
  private plan?: ContextMenuPublicationPlan;
  private publishingConfig?: SlashPublishingConfig;
  private knownCommands?: ReadonlySet<Constructor>;

  public registerCommand(ctor: Constructor): void {
    const config = Reflect.getOwnMetadata(METADATA_KEYS.CONTEXT_MENU_COMMAND, ctor) as
      | ContextMenuCommandConfig
      | undefined;
    if (!config) return;

    const source = Reflect.getOwnMetadata(METADATA_KEYS.CONTEXT_MENU_COMMAND_SOURCE, ctor) as
      | string
      | undefined;
    this.commands.set(ctor, { config, ctor, source });
    this.plan = undefined;
  }

  public registerHandler(ctor: Constructor, instance: unknown): void {
    const meta = Reflect.getOwnMetadata(METADATA_KEYS.CONTEXT_MENU_COMMAND_HANDLER, ctor) as
      | ContextMenuCommandHandlerMetadata
      | undefined;
    if (!meta) return;

    const command = this.commands.get(meta.command as Constructor);
    if (!command) return;

    this.handlers.push({
      handlerCtor: ctor,
      instance,
      meta,
      commandCtor: meta.command as Constructor,
      config: command.config,
    });
  }

  public configurePublishing(config?: SlashPublishingConfig, knownCommands?: ReadonlySet<Constructor>): void {
    this.plan = new ContextMenuPublicationPlan(this.commands, config, process.cwd(), knownCommands);
    this.publishingConfig = config;
    this.knownCommands = knownCommands;
  }

  public publicationPlan(): ContextMenuPublicationPlan {
    this.plan ??= new ContextMenuPublicationPlan(
      this.commands,
      this.publishingConfig,
      process.cwd(),
      this.knownCommands,
    );
    return this.plan;
  }

  public findHandler(
    commandName: string,
    type: ContextMenuCommandConfig['type'],
    guildId: string | null = null,
  ): ResolvedContextMenuHandler | undefined {
    const command = this.publicationPlan().find(commandName, type, guildId);
    if (!command) return undefined;

    for (const handler of this.handlers) {
      if (handler.commandCtor === command.ctor) return handler;
    }

    return undefined;
  }

  public allCommands(): ReadonlyMap<Constructor, ResolvedContextMenuCommand> {
    return this.commands;
  }

  public getResolved(): Array<ResolvedContextMenuEntry> {
    const resolved: Array<ResolvedContextMenuEntry> = [];
    for (const handler of this.handlers) {
      resolved.push({
        commandName: handler.config.name,
        type: handler.config.type,
        handlerClass: handler.handlerCtor.name,
      });
    }
    return resolved;
  }

  public get size(): number {
    return this.handlers.length;
  }

  public get commandCount(): number {
    return this.commands.size;
  }
}
