import type { Constructor } from '@spraxium/common';
import type { Client, RESTPostAPIContextMenuApplicationCommandsJSONBody } from 'discord.js';
import type { SlashPublishingConfig } from '../slash/interfaces/slash-publishing-config.interface';
import { ContextMenuBinder } from './context-menu.binder';
import { ContextMenuRegistrar } from './context-menu.registrar';
import { ContextMenuRegistry } from './context-menu.registry';
import type { ResolvedContextMenuCommand, ResolvedContextMenuEntry } from './interfaces';

export class ContextMenuDispatcher {
  private readonly registry = new ContextMenuRegistry();
  private readonly binder = new ContextMenuBinder(this.registry);
  private readonly registrar = new ContextMenuRegistrar(this.registry);

  public registerCommand(ctor: Constructor): void {
    this.registry.registerCommand(ctor);
  }

  public registerHandler(ctor: Constructor, instance: unknown): void {
    this.registry.registerHandler(ctor, instance);
  }

  public configurePublishing(config?: SlashPublishingConfig, knownCommands?: ReadonlySet<Constructor>): void {
    this.registry.configurePublishing(config, knownCommands);
  }

  public bind(client: Client): void {
    this.binder.bind(client);
  }

  public buildPayloads(): Array<RESTPostAPIContextMenuApplicationCommandsJSONBody> {
    return this.registrar.buildPayloads();
  }

  public buildGuildGroupedPayloads(): Map<string, Array<RESTPostAPIContextMenuApplicationCommandsJSONBody>> {
    return this.registrar.buildGuildGroupedPayloads();
  }

  public allCommands(): ReadonlyMap<Constructor, ResolvedContextMenuCommand> {
    return this.registry.allCommands();
  }

  public getResolved(): Array<ResolvedContextMenuEntry> {
    return this.registry.getResolved();
  }

  public get size(): number {
    return this.registry.size;
  }

  public get hasPublicationTargets(): boolean {
    return this.registry.publicationPlan().size > 0;
  }

  public get hasGlobalPublicationTarget(): boolean {
    return this.registrar.hasGlobalDestination();
  }

  public get commandCount(): number {
    return this.registry.commandCount;
  }
}
