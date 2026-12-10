import 'reflect-metadata';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { METADATA_KEYS } from '@spraxium/common';
import type { Constructor, SlashOptionMetadata, SlashSubcommandGroupMetadata } from '@spraxium/common';
import { ANSI, logger } from '@spraxium/logger';
import {
  InteractionContextType,
  REST,
  type RESTPostAPIApplicationCommandsJSONBody,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
  Routes,
  SlashCommandBuilder,
} from 'discord.js';
import { applyOption } from './helpers';
import type { ResolvedSlashCommand } from './interfaces';
import { SlashLocalizationBridge } from './slash-localization.bridge';
import type { SlashRegistry } from './slash.registry';
import type { SubcommandListEntry } from './types';

const HASH_DIR = path.join(process.cwd(), '.spraxium');
const HASH_FILE = path.join(HASH_DIR, 'commands.hash');

export class SlashRegistrar {
  private readonly log = logger.child('SlashRegistrar');

  constructor(private readonly registry: SlashRegistry) {}

  public async register(
    token: string,
    clientId: string,
    force = false,
    extraPayloads: Array<RESTPostAPIApplicationCommandsJSONBody> = [],
    extraGuildPayloads: Map<string, Array<RESTPostAPIApplicationCommandsJSONBody>> = new Map(),
    includeGlobalDestination = false,
  ): Promise<void> {
    const destinations = new Map<string | null, Array<RESTPostAPIApplicationCommandsJSONBody>>();
    if (includeGlobalDestination || extraPayloads.length > 0) {
      destinations.set(null, [...extraPayloads]);
    }

    for (const [guildId, payloads] of extraGuildPayloads) {
      destinations.set(guildId, [...payloads]);
    }

    for (const [guildId, commands] of this.registry.publicationPlan().entries()) {
      const payloads = destinations.get(guildId) ?? [];

      for (const command of commands.values()) {
        payloads.push(this.buildCommandPayload(command.ctor, command, guildId === null));
      }

      destinations.set(guildId, payloads);
    }

    const rest = new REST({ version: '10' }).setToken(token);

    for (const [guildId, payloads] of destinations) {
      const scope = guildId === null ? 'global' : `guild ${guildId}`;
      const key = `${clientId}:${guildId ?? 'global'}`;
      const useCache = process.env.NODE_ENV === 'development';
      if (!force && useCache && this.isUnchanged(key, payloads)) {
        this.log.raw(`${ANSI.yellow('⊘')} Application commands unchanged for ${scope}`);
        continue;
      }

      const route =
        guildId === null
          ? Routes.applicationCommands(clientId)
          : Routes.applicationGuildCommands(clientId, guildId);
      await rest.put(route, { body: payloads });
      this.log.raw(`${ANSI.green('✔')} Registered ${payloads.length} application command(s) for ${scope}`);
      if (useCache) this.writeHash(key, payloads);
    }
  }

  private isUnchanged(cacheKey: string, payloads: Array<RESTPostAPIApplicationCommandsJSONBody>): boolean {
    const hash = this.computeHash(payloads);
    try {
      const raw = fs.readFileSync(HASH_FILE, 'utf-8').trim();
      const cache = JSON.parse(raw) as Record<string, string>;
      return cache[cacheKey] === hash;
    } catch {
      return false;
    }
  }

  private writeHash(cacheKey: string, payloads: Array<RESTPostAPIApplicationCommandsJSONBody>): void {
    try {
      fs.mkdirSync(HASH_DIR, { recursive: true });
      let cache: Record<string, string> = {};
      try {
        cache = JSON.parse(fs.readFileSync(HASH_FILE, 'utf-8')) as Record<string, string>;
      } catch {
        /* fresh cache */
      }
      cache[cacheKey] = this.computeHash(payloads);
      fs.writeFileSync(HASH_FILE, JSON.stringify(cache), 'utf-8');
    } catch {
      /* non-fatal */
    }
  }

  private computeHash(payloads: Array<RESTPostAPIApplicationCommandsJSONBody>): string {
    return crypto.createHash('sha256').update(JSON.stringify(payloads)).digest('hex');
  }

  public buildPayloads(): Array<RESTPostAPIChatInputApplicationCommandsJSONBody> {
    return Array.from(this.registry.allCommands().entries()).map(([ctor, resolved]) =>
      this.buildCommandPayload(ctor, resolved),
    );
  }

  private buildCommandPayload(
    ctor: Constructor,
    resolved: ResolvedSlashCommand,
    global = resolved.config.guild === undefined,
  ): RESTPostAPIChatInputApplicationCommandsJSONBody {
    const builder = new SlashCommandBuilder()
      .setName(resolved.config.name)
      .setDescription(resolved.config.description);

    if (resolved.config.i18n) {
      const locs = SlashLocalizationBridge.resolve(resolved.config.i18n);
      if (locs) {
        builder.setNameLocalizations(locs.name_localizations);
        builder.setDescriptionLocalizations(locs.description_localizations);
      }
    }

    if (global && resolved.config.dmPermission !== undefined) {
      builder.setContexts(
        resolved.config.dmPermission
          ? [
              InteractionContextType.Guild,
              InteractionContextType.BotDM,
              InteractionContextType.PrivateChannel,
            ]
          : [InteractionContextType.Guild],
      );
    }

    if (resolved.config.defaultMemberPermissions !== undefined) {
      builder.setDefaultMemberPermissions(resolved.config.defaultMemberPermissions);
    }
    if (resolved.config.nsfw) {
      builder.setNSFW(true);
    }

    const groupClasses: Array<Constructor> =
      Reflect.getOwnMetadata(METADATA_KEYS.SLASH_SUBCOMMAND_GROUPS, ctor) ?? [];

    if (groupClasses.length > 0) {
      this.applySubcommandGroups(builder, ctor, groupClasses);
    } else {
      const subs: Array<SubcommandListEntry> =
        Reflect.getMetadata(METADATA_KEYS.SLASH_SUBCOMMANDS_LIST, ctor) ?? [];

      if (subs.length > 0) {
        this.applySubcommands(builder, ctor, subs);
      } else {
        this.applyRootOptions(builder, ctor);
      }
    }

    return builder.toJSON();
  }

  private applyRootOptions(builder: SlashCommandBuilder, ctor: Constructor): void {
    const options: Array<SlashOptionMetadata> =
      Reflect.getMetadata(METADATA_KEYS.SLASH_OPTION, ctor.prototype, 'build') ?? [];

    for (const opt of options) {
      applyOption(builder, opt);
    }
  }

  private applySubcommands(
    builder: SlashCommandBuilder,
    ctor: Constructor,
    subs: Array<SubcommandListEntry>,
  ): void {
    for (const sub of subs) {
      builder.addSubcommand((subBuilder) => {
        subBuilder.setName(sub.meta.name).setDescription(sub.meta.description);

        if (sub.meta.i18n) {
          const locs = SlashLocalizationBridge.resolve(sub.meta.i18n);
          if (locs) {
            subBuilder.setNameLocalizations(locs.name_localizations);
            subBuilder.setDescriptionLocalizations(locs.description_localizations);
          }
        }

        const options: Array<SlashOptionMetadata> =
          Reflect.getMetadata(METADATA_KEYS.SLASH_OPTION, ctor.prototype, sub.method) ?? [];
        for (const opt of options) {
          applyOption(subBuilder, opt);
        }

        return subBuilder;
      });
    }
  }

  private applySubcommandGroups(
    builder: SlashCommandBuilder,
    ctor: Constructor,
    groupClasses: Array<Constructor>,
  ): void {
    // Top-level subcommands on the command class (outside any group)
    const topLevelSubs: Array<SubcommandListEntry> =
      Reflect.getMetadata(METADATA_KEYS.SLASH_SUBCOMMANDS_LIST, ctor) ?? [];

    for (const sub of topLevelSubs) {
      builder.addSubcommand((subBuilder) => {
        subBuilder.setName(sub.meta.name).setDescription(sub.meta.description);

        if (sub.meta.i18n) {
          const locs = SlashLocalizationBridge.resolve(sub.meta.i18n);
          if (locs) {
            subBuilder.setNameLocalizations(locs.name_localizations);
            subBuilder.setDescriptionLocalizations(locs.description_localizations);
          }
        }

        const options: Array<SlashOptionMetadata> =
          Reflect.getMetadata(METADATA_KEYS.SLASH_OPTION, ctor.prototype, sub.method) ?? [];
        for (const opt of options) {
          applyOption(subBuilder, opt);
        }

        return subBuilder;
      });
    }

    for (const groupClass of groupClasses) {
      const groupMeta = Reflect.getOwnMetadata(METADATA_KEYS.SLASH_SUBCOMMAND_GROUP, groupClass) as
        | SlashSubcommandGroupMetadata
        | undefined;
      if (!groupMeta) continue;

      const groupSubs: Array<SubcommandListEntry> =
        Reflect.getMetadata(METADATA_KEYS.SLASH_SUBCOMMANDS_LIST, groupClass) ?? [];

      builder.addSubcommandGroup((groupBuilder) => {
        groupBuilder.setName(groupMeta.name).setDescription(groupMeta.description);

        if (groupMeta.i18n) {
          const locs = SlashLocalizationBridge.resolve(groupMeta.i18n);
          if (locs) {
            groupBuilder.setNameLocalizations(locs.name_localizations);
            groupBuilder.setDescriptionLocalizations(locs.description_localizations);
          }
        }

        for (const sub of groupSubs) {
          groupBuilder.addSubcommand((subBuilder) => {
            subBuilder.setName(sub.meta.name).setDescription(sub.meta.description);

            if (sub.meta.i18n) {
              const locs = SlashLocalizationBridge.resolve(sub.meta.i18n);
              if (locs) {
                subBuilder.setNameLocalizations(locs.name_localizations);
                subBuilder.setDescriptionLocalizations(locs.description_localizations);
              }
            }

            const options: Array<SlashOptionMetadata> =
              Reflect.getMetadata(METADATA_KEYS.SLASH_OPTION, groupClass.prototype, sub.method) ?? [];
            for (const opt of options) {
              applyOption(subBuilder, opt);
            }

            return subBuilder;
          });
        }

        return groupBuilder;
      });
    }
  }
}
