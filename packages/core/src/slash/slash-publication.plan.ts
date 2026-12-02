import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Constructor } from '@spraxium/common';

import type { ResolvedSlashCommand } from './interfaces/resolved-slash-command.interface';
import type { SlashFilter } from './interfaces/slash-filter.interface';
import type { SlashGuildTarget } from './interfaces/slash-guild-target.interface';
import type { SlashPublishingConfig } from './interfaces/slash-publishing-config.interface';
import type { SlashSelector } from './types/slash-selector.type';

const GUILD_ID = /^\d{17,20}$/;

export class SlashPublicationPlan {
  private readonly scopes = new Map<string | null, Map<string, ResolvedSlashCommand>>();

  constructor(
    private readonly commands: ReadonlyMap<Constructor, ResolvedSlashCommand>,
    config: SlashPublishingConfig = {},
    private readonly projectRoot = process.cwd(),
  ) {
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

  entries(): IterableIterator<[string | null, ReadonlyMap<string, ResolvedSlashCommand>]> {
    return this.scopes.entries();
  }

  find(name: string, guildId: string | null): ResolvedSlashCommand | undefined {
    return this.scopes.get(guildId)?.get(name.toLowerCase());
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
      if (!guild || typeof guild !== 'object' || typeof guild.id !== 'string' || !GUILD_ID.test(guild.id)) {
        throw new Error('slash.guilds must contain valid Discord guild IDs as strings.');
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
    if (!Array.isArray(selectors))
      throw new Error(`${field} must be an array of folders and command classes.`);

    for (const selector of selectors) {
      if (typeof selector === 'string' && selector.trim() && !isAbsolute(selector)) {
        const folder = relative(this.projectRoot, resolve(this.projectRoot, selector));
        if (this.isLocalPath(folder)) continue;
      }

      if (typeof selector === 'function' && this.commands.has(selector)) continue;

      throw new Error(
        `${field} expects a project-relative folder or a command class registered in a module.`,
      );
    }
  }

  private destinations(
    command: ResolvedSlashCommand,
    defaults: ReadonlyArray<string | null>,
  ): ReadonlyArray<string | null> {
    const { guild, name, scope } = command.config;

    if (guild !== undefined) {
      if (scope !== undefined) throw new Error(`Slash command "${name}" declares both guild and scope.`);
      if (typeof guild !== 'string' || !GUILD_ID.test(guild)) {
        throw new Error(`Slash command "${name}" has an invalid guild ID.`);
      }

      return [guild];
    }

    if (scope !== undefined && scope !== 'global') {
      throw new Error(`Invalid scope on slash command "${name}". Use "global" or omit scope.`);
    }

    return scope === 'global' ? [null] : defaults;
  }

  private isIncluded(command: ResolvedSlashCommand, shared: SlashFilter, local?: SlashFilter): boolean {
    const include = local?.include ?? shared.include;

    if (include && !this.matches(command, include)) return false;
    if (shared.exclude && this.matches(command, shared.exclude)) return false;

    return !local?.exclude || !this.matches(command, local.exclude);
  }

  private matches(command: ResolvedSlashCommand, selectors: ReadonlyArray<SlashSelector>): boolean {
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

  private isLocalPath(path: string): boolean {
    return path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
  }

  private add(guildId: string | null, command: ResolvedSlashCommand): void {
    const commands = this.scopes.get(guildId) ?? new Map<string, ResolvedSlashCommand>();
    const name = command.config.name.toLowerCase();
    if (commands.has(name))
      throw new Error(`Duplicate slash command "${name}" for ${guildId ?? 'global'} scope.`);

    commands.set(name, command);
    this.scopes.set(guildId, commands);
  }
}
