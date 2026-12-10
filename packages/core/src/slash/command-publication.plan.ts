import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Constructor } from '@spraxium/common';

import { GuildIdValidator } from './guild-id.validator';
import type { CommandPublicationOptions } from './interfaces/command-publication-options.interface';
import type { PublishableCommand } from './interfaces/publishable-command.interface';
import type { SlashFilter } from './interfaces/slash-filter.interface';
import type { SlashGuildTarget } from './interfaces/slash-guild-target.interface';
import type { SlashPublishingConfig } from './interfaces/slash-publishing-config.interface';
import type { SlashSelector } from './types/slash-selector.type';

export class CommandPublicationPlan<TCommand extends PublishableCommand> {
  private readonly scopes = new Map<string | null, Map<string, TCommand>>();
  private readonly guildIds: GuildIdValidator;
  private readonly projectRoot: string;
  private readonly commandLabel: string;
  private readonly capitalizedLabel: string;
  private readonly scopeKey: (command: TCommand) => string;
  private readonly knownCommands?: ReadonlySet<Constructor>;

  constructor(
    private readonly commands: ReadonlyMap<Constructor, TCommand>,
    config: SlashPublishingConfig = {},
    options: CommandPublicationOptions<TCommand>,
    guildIds: GuildIdValidator = new GuildIdValidator(),
  ) {
    this.guildIds = guildIds;
    this.projectRoot = options.projectRoot ?? process.cwd();
    this.commandLabel = options.commandLabel;
    this.capitalizedLabel = `${options.commandLabel.charAt(0).toUpperCase()}${options.commandLabel.slice(1)}`;
    this.scopeKey = options.scopeKey;
    this.knownCommands = options.knownCommands;

    if (typeof config !== 'object' || config === null || Array.isArray(config)) {
      throw new Error('slash must be a configuration object.');
    }

    this.validateFilter(config, 'slash');
    const guilds = this.resolveGuilds(config.guilds);
    const defaults = config.guilds === undefined ? [null] : [...guilds.keys()];

    for (const guildId of guilds.keys()) this.scopes.set(guildId, new Map());

    for (const command of commands.values()) {
      const destinations = this.destinations(command, defaults);

      for (const guildId of destinations) {
        if (!this.scopes.has(guildId)) this.scopes.set(guildId, new Map());

        const filter = guildId === null ? undefined : guilds.get(guildId);
        if (this.isIncluded(command, config, filter)) this.add(guildId, command);
      }
    }
  }

  get size(): number {
    return this.scopes.size;
  }

  entries(): IterableIterator<[string | null, ReadonlyMap<string, TCommand>]> {
    return this.scopes.entries();
  }

  find(key: string, guildId: string | null): TCommand | undefined {
    return this.scopes.get(guildId)?.get(key);
  }

  hasDestination(guildId: string | null): boolean {
    return this.scopes.has(guildId);
  }

  private resolveGuilds(configured: SlashPublishingConfig['guilds']): Map<string, SlashGuildTarget> {
    const guilds = new Map<string, SlashGuildTarget>();

    if (configured === undefined) return guilds;

    const targets = typeof configured === 'string' ? this.parseGuildIds(configured) : configured;
    if (!Array.isArray(targets) || targets.length === 0) {
      throw new Error('slash.guilds must contain at least one Discord guild ID.');
    }

    for (const value of targets) {
      const guild = typeof value === 'string' ? { id: value } : value;
      if (!guild || typeof guild !== 'object' || !this.guildIds.isValid(guild.id)) {
        throw new Error(
          'slash.guilds must contain valid 64-bit Discord guild IDs as strings (max 18446744073709551615).',
        );
      }
      if (guilds.has(guild.id)) throw new Error(`Duplicate guild "${guild.id}" in slash.guilds.`);

      this.validateFilter(guild, `slash.guilds[${guild.id}]`);
      guilds.set(guild.id, guild);
    }

    return guilds;
  }

  private parseGuildIds(value: string): Array<string> {
    const ids: Array<string> = [];

    for (const entry of value.split(',')) {
      const id = entry.trim();
      if (id) ids.push(id);
    }

    return ids;
  }

  private validateFilter(filter: SlashFilter, field: string): void {
    this.validateSelectors(filter.include, `${field}.include`);
    this.validateSelectors(filter.exclude, `${field}.exclude`);
  }

  private validateSelectors(selectors: ReadonlyArray<SlashSelector> | undefined, field: string): void {
    if (selectors === undefined) return;
    if (!Array.isArray(selectors)) {
      throw new Error(`${field} must be an array of folders and command classes.`);
    }

    for (const selector of selectors) {
      if (typeof selector === 'string' && selector.trim() && !isAbsolute(selector)) {
        const folder = relative(this.projectRoot, resolve(this.projectRoot, selector));
        if (this.isLocalPath(folder)) continue;
      }

      if (typeof selector === 'function' && this.isKnownCommand(selector)) continue;

      throw new Error(
        `${field} expects a project-relative folder or a command class registered in a module.`,
      );
    }
  }

  private isKnownCommand(selector: Constructor): boolean {
    if (this.knownCommands) return this.knownCommands.has(selector);
    return this.commands.has(selector);
  }

  private destinations(
    command: TCommand,
    defaults: ReadonlyArray<string | null>,
  ): ReadonlyArray<string | null> {
    const { guild, name, scope } = command.config;

    if (guild !== undefined) {
      if (scope !== undefined) {
        throw new Error(`${this.capitalizedLabel} "${name}" declares both guild and scope.`);
      }
      if (!this.guildIds.isValid(guild)) {
        throw new Error(
          `${this.capitalizedLabel} "${name}" has an invalid guild ID (expected a 64-bit snowflake string).`,
        );
      }

      return [guild];
    }

    if (scope !== undefined && scope !== 'global') {
      throw new Error(`Invalid scope on ${this.commandLabel} "${name}". Use "global" or omit scope.`);
    }

    return scope === 'global' ? [null] : defaults;
  }

  private isIncluded(command: TCommand, shared: SlashFilter, local?: SlashFilter): boolean {
    const include = local?.include ?? shared.include;

    if (include && !this.matches(command, include)) return false;
    if (shared.exclude && this.matches(command, shared.exclude)) return false;

    return !local?.exclude || !this.matches(command, local.exclude);
  }

  private matches(command: TCommand, selectors: ReadonlyArray<SlashSelector>): boolean {
    if (selectors.includes(command.ctor)) return true;

    for (const folder of selectors) {
      if (typeof folder !== 'string') continue;

      const source = command.source;
      if (!source) {
        throw new Error(
          `Could not locate "${command.config.name}" for slash folder selection. Build the bot with source maps.`,
        );
      }

      const filename = source.startsWith('file:') ? fileURLToPath(source) : source;
      const fromFolder = relative(resolve(this.projectRoot, folder), resolve(this.projectRoot, filename));
      if (this.isLocalPath(fromFolder)) return true;
    }

    return false;
  }

  private isLocalPath(targetPath: string): boolean {
    return targetPath !== '..' && !targetPath.startsWith(`..${sep}`) && !isAbsolute(targetPath);
  }

  private add(guildId: string | null, command: TCommand): void {
    const commands = this.scopes.get(guildId) ?? new Map<string, TCommand>();
    const key = this.scopeKey(command);
    if (commands.has(key)) {
      throw new Error(`Duplicate ${this.commandLabel} "${key}" for ${guildId ?? 'global'} scope.`);
    }

    commands.set(key, command);
    this.scopes.set(guildId, commands);
  }
}
