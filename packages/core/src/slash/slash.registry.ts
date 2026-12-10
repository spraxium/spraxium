import 'reflect-metadata';
import { METADATA_KEYS } from '@spraxium/common';
import type {
  Constructor,
  SlashAutocompleteHandlerMetadata,
  SlashCommandConfig,
  SlashCommandHandlerMetadata,
} from '@spraxium/common';

import { resolveOptionsFromCommand } from './helpers';
import type { SlashPublishingConfig } from './interfaces/slash-publishing-config.interface';
import { SlashPublicationPlan } from './slash-publication.plan';
import type {
  ResolvedAutocompleteHandler,
  ResolvedSlashCommand,
  ResolvedSlashEntry,
  ResolvedSlashHandler,
} from './interfaces';

export class SlashRegistry {
  private readonly commands = new Map<Constructor, ResolvedSlashCommand>();
  private plan?: SlashPublicationPlan;
  private publishingConfig?: SlashPublishingConfig;
  private knownCommands?: ReadonlySet<Constructor>;
  private readonly handlers: Array<ResolvedSlashHandler> = [];
  private readonly autocompleteHandlers = new Map<Constructor, Map<string, ResolvedAutocompleteHandler>>();

  public registerCommand(ctor: Constructor): void {
    const config = Reflect.getOwnMetadata(METADATA_KEYS.SLASH_COMMAND, ctor) as
      | SlashCommandConfig
      | undefined;
    if (!config) return;

    const source = Reflect.getOwnMetadata(METADATA_KEYS.SLASH_COMMAND_SOURCE, ctor) as string | undefined;
    const resolved: ResolvedSlashCommand = { config, ctor, source };
    this.commands.set(ctor, resolved);
    this.plan = undefined;
  }

  public registerHandler(ctor: Constructor, instance: unknown): void {
    const meta = Reflect.getOwnMetadata(METADATA_KEYS.SLASH_COMMAND_HANDLER, ctor) as
      | SlashCommandHandlerMetadata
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

  public registerAutocompleteHandler(ctor: Constructor, instance: unknown): void {
    const meta = Reflect.getOwnMetadata(METADATA_KEYS.SLASH_AUTOCOMPLETE_HANDLER, ctor) as
      | SlashAutocompleteHandlerMetadata
      | undefined;
    if (!meta) return;

    const command = this.commands.get(meta.command as Constructor);
    if (!command) return;

    const options =
      this.autocompleteHandlers.get(command.ctor) ?? new Map<string, ResolvedAutocompleteHandler>();
    options.set(meta.optionName, {
      commandName: command.config.name,
      optionName: meta.optionName,
      instance,
      handlerCtor: ctor as new (...args: Array<unknown>) => unknown,
    });
    this.autocompleteHandlers.set(command.ctor, options);
  }

  public configurePublishing(config?: SlashPublishingConfig, knownCommands?: ReadonlySet<Constructor>): void {
    this.plan = new SlashPublicationPlan(this.commands, config, process.cwd(), knownCommands);
    this.publishingConfig = config;
    this.knownCommands = knownCommands;
  }

  public publicationPlan(): SlashPublicationPlan {
    this.plan ??= new SlashPublicationPlan(
      this.commands,
      this.publishingConfig,
      process.cwd(),
      this.knownCommands,
    );
    return this.plan;
  }

  public findHandler(
    commandName: string,
    sub?: string,
    group?: string,
    guildId: string | null = null,
  ): ResolvedSlashHandler | undefined {
    const command = this.publicationPlan().find(commandName, guildId);
    if (!command) return undefined;

    return this.handlers.find(
      (handler) =>
        handler.commandCtor === command.ctor && handler.meta.sub === sub && handler.meta.group === group,
    );
  }

  public findAutocomplete(
    commandName: string,
    optionName: string,
    guildId: string | null = null,
  ): ResolvedAutocompleteHandler | undefined {
    const command = this.publicationPlan().find(commandName, guildId);
    return command && this.autocompleteHandlers.get(command.ctor)?.get(optionName);
  }

  public allCommands(): ReadonlyMap<Constructor, ResolvedSlashCommand> {
    return this.commands;
  }

  public allHandlers(): ReadonlyArray<ResolvedSlashHandler> {
    return this.handlers;
  }

  public getResolved(): Array<ResolvedSlashEntry> {
    return this.handlers.map((h) => ({
      commandName: h.config.name,
      handlerClass: h.handlerCtor.name,
      sub: h.meta.sub,
      group: h.meta.group,
      optionCount: resolveOptionsFromCommand(h).length,
    }));
  }

  public get size(): number {
    return this.handlers.length;
  }

  public get commandCount(): number {
    return this.commands.size;
  }
}
