import { join } from 'node:path';

import {
  type Constructor,
  ContextMenuCommand,
  ContextMenuCommandHandler,
  METADATA_KEYS,
  SlashCommand,
} from '@spraxium/common';
import { ApplicationCommandType, REST, Routes } from 'discord.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ContextMenuRegistrar } from '../src/context-menu/context-menu.registrar';
import { ContextMenuRegistry } from '../src/context-menu/context-menu.registry';
import { SlashRegistrar } from '../src/slash/slash.registrar';
import { SlashRegistry } from '../src/slash/slash.registry';

const FIRST_GUILD = '123456789012345678';
const SECOND_GUILD = '223456789012345678';
const APP_ID = '323456789012345678';
const MAX_SNOWFLAKE = '18446744073709551615';
const OVERFLOW_SNOWFLAKE = '18446744073709551616';

describe('context menu publication', () => {
  afterEach(() => vi.restoreAllMocks());

  it('publishes context menu commands to configured test guilds and respects scope="global"', async () => {
    class PingSlash {}
    class GuildInspect {}
    class Global {}

    SlashCommand({ name: 'ping', description: 'Ping' })(PingSlash);
    ContextMenuCommand({ name: 'Inspect User', type: 'user', dmPermission: true })(GuildInspect);
    ContextMenuCommand({ name: 'Global', type: 'message', scope: 'global', dmPermission: true })(Global);

    const slashRegistry = new SlashRegistry();
    slashRegistry.registerCommand(PingSlash);

    const contextMenuRegistry = new ContextMenuRegistry();
    contextMenuRegistry.registerCommand(GuildInspect);
    contextMenuRegistry.registerCommand(Global);

    const knownCommands = new Set<Constructor>([PingSlash, GuildInspect, Global]);
    slashRegistry.configurePublishing({ guilds: [FIRST_GUILD] }, knownCommands);
    contextMenuRegistry.configurePublishing({ guilds: [FIRST_GUILD] }, knownCommands);

    const contextMenuRegistrar = new ContextMenuRegistrar(contextMenuRegistry);
    const put = vi.spyOn(REST.prototype, 'put').mockResolvedValue([]);

    await new SlashRegistrar(slashRegistry).register(
      'mock-token',
      APP_ID,
      true,
      contextMenuRegistrar.buildPayloads(),
      contextMenuRegistrar.buildGuildGroupedPayloads(),
    );

    expect(put).toHaveBeenCalledTimes(2);
    expect(put).toHaveBeenCalledWith(Routes.applicationCommands(APP_ID), {
      body: [
        expect.objectContaining({
          name: 'Global',
          type: ApplicationCommandType.Message,
          contexts: expect.arrayContaining([0, 1, 2]),
        }),
      ],
    });
    expect(put).toHaveBeenCalledWith(Routes.applicationGuildCommands(APP_ID, FIRST_GUILD), {
      body: [
        expect.objectContaining({
          name: 'Inspect User',
          type: ApplicationCommandType.User,
          contexts: undefined,
        }),
        expect.objectContaining({ name: 'ping' }),
      ],
    });
  });

  it('skips global registration when test guilds are configured without scope="global"', async () => {
    class UserInfo {}

    ContextMenuCommand({ name: 'User Info', type: 'user' })(UserInfo);

    const slashRegistry = new SlashRegistry();
    const contextMenuRegistry = new ContextMenuRegistry();
    contextMenuRegistry.registerCommand(UserInfo);

    const knownCommands = new Set<Constructor>([UserInfo]);
    slashRegistry.configurePublishing({ guilds: FIRST_GUILD }, knownCommands);
    contextMenuRegistry.configurePublishing({ guilds: FIRST_GUILD }, knownCommands);

    const contextMenuRegistrar = new ContextMenuRegistrar(contextMenuRegistry);
    const put = vi.spyOn(REST.prototype, 'put').mockResolvedValue([]);

    await new SlashRegistrar(slashRegistry).register(
      'mock-token',
      APP_ID,
      true,
      contextMenuRegistrar.buildPayloads(),
      contextMenuRegistrar.buildGuildGroupedPayloads(),
    );

    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith(Routes.applicationGuildCommands(APP_ID, FIRST_GUILD), {
      body: [expect.objectContaining({ name: 'User Info', type: ApplicationCommandType.User })],
    });
  });

  it('routes same-named context menus by guild scope and allows user and message types to coexist', () => {
    class GlobalUserInspect {}
    class GuildUserInspect {}
    class GuildMessageInspect {}
    class GlobalUserHandler {}
    class GuildUserHandler {}
    class GuildMessageHandler {}

    ContextMenuCommand({ name: 'Inspect', type: 'user', scope: 'global' })(GlobalUserInspect);
    ContextMenuCommand({ name: 'Inspect', type: 'user' })(GuildUserInspect);
    ContextMenuCommand({ name: 'Inspect', type: 'message' })(GuildMessageInspect);

    ContextMenuCommandHandler(GlobalUserInspect)(GlobalUserHandler);
    ContextMenuCommandHandler(GuildUserInspect)(GuildUserHandler);
    ContextMenuCommandHandler(GuildMessageInspect)(GuildMessageHandler);

    const registry = new ContextMenuRegistry();
    registry.registerCommand(GlobalUserInspect);
    registry.registerCommand(GuildUserInspect);
    registry.registerCommand(GuildMessageInspect);
    registry.registerHandler(GlobalUserHandler, new GlobalUserHandler());
    registry.registerHandler(GuildUserHandler, new GuildUserHandler());
    registry.registerHandler(GuildMessageHandler, new GuildMessageHandler());
    registry.configurePublishing({ guilds: [FIRST_GUILD] });

    expect(registry.findHandler('Inspect', 'user', null)?.instance).toBeInstanceOf(GlobalUserHandler);
    expect(registry.findHandler('Inspect', 'user', FIRST_GUILD)?.instance).toBeInstanceOf(GuildUserHandler);
    expect(registry.findHandler('Inspect', 'message', FIRST_GUILD)?.instance).toBeInstanceOf(
      GuildMessageHandler,
    );
    expect(registry.findHandler('Inspect', 'user', SECOND_GUILD)).toBeUndefined();
  });

  it('supports folder selectors and mixed slash/context-menu class selectors', () => {
    class PingSlash {}
    class ModUserMenu {}
    class ExtraMenu {}

    SlashCommand({ name: 'ping', description: 'Ping' })(PingSlash);
    ContextMenuCommand({ name: 'Mod Info', type: 'user' })(ModUserMenu);
    ContextMenuCommand({ name: 'Extra', type: 'message' })(ExtraMenu);
    Reflect.defineMetadata(
      METADATA_KEYS.CONTEXT_MENU_COMMAND_SOURCE,
      join(process.cwd(), 'src', 'moderation', 'mod-info.command.ts'),
      ModUserMenu,
    );

    const slashRegistry = new SlashRegistry();
    slashRegistry.registerCommand(PingSlash);

    const contextMenuRegistry = new ContextMenuRegistry();
    contextMenuRegistry.registerCommand(ModUserMenu);
    contextMenuRegistry.registerCommand(ExtraMenu);

    const knownCommands = new Set<Constructor>([PingSlash, ModUserMenu, ExtraMenu]);
    const config = {
      guilds: [FIRST_GUILD, { id: SECOND_GUILD, include: [PingSlash, ExtraMenu] }],
      include: ['src/moderation', PingSlash],
    };

    slashRegistry.configurePublishing(config, knownCommands);
    contextMenuRegistry.configurePublishing(config, knownCommands);

    const plan = contextMenuRegistry.publicationPlan();
    expect(plan.find('Mod Info', 'user', FIRST_GUILD)?.ctor).toBe(ModUserMenu);
    expect(plan.find('Extra', 'message', FIRST_GUILD)).toBeUndefined();
    expect(plan.find('Extra', 'message', SECOND_GUILD)?.ctor).toBe(ExtraMenu);
  });

  it('rejects combining guild and scope, invalid guild IDs, and duplicate commands per scope', () => {
    class ConflictMenu {}
    class BadGuildMenu {}
    class DuplicateA {}
    class DuplicateB {}

    ContextMenuCommand({ name: 'Conflict', type: 'user', guild: FIRST_GUILD, scope: 'global' })(ConflictMenu);
    const conflictRegistry = new ContextMenuRegistry();
    conflictRegistry.registerCommand(ConflictMenu);
    expect(() => conflictRegistry.configurePublishing()).toThrow(/declares both guild and scope/);

    ContextMenuCommand({ name: 'BadGuild', type: 'user', guild: 'not-a-snowflake' })(BadGuildMenu);
    const badGuildRegistry = new ContextMenuRegistry();
    badGuildRegistry.registerCommand(BadGuildMenu);
    expect(() => badGuildRegistry.configurePublishing()).toThrow(/invalid guild ID/);

    ContextMenuCommand({ name: 'Inspect', type: 'user' })(DuplicateA);
    ContextMenuCommand({ name: 'inspect', type: 'user' })(DuplicateB);
    const dupRegistry = new ContextMenuRegistry();
    dupRegistry.registerCommand(DuplicateA);
    dupRegistry.registerCommand(DuplicateB);
    expect(() => dupRegistry.configurePublishing({ guilds: [FIRST_GUILD] })).toThrow(
      /Duplicate context menu command/,
    );
  });

  it('clears an explicit decorator guild outside slash.guilds when excluded', async () => {
    class PingSlash {}
    class StaffMenu {}

    SlashCommand({ name: 'ping', description: 'Ping' })(PingSlash);
    ContextMenuCommand({ name: 'Staff Audit', type: 'user', guild: SECOND_GUILD })(StaffMenu);

    const slashRegistry = new SlashRegistry();
    slashRegistry.registerCommand(PingSlash);

    const contextMenuRegistry = new ContextMenuRegistry();
    contextMenuRegistry.registerCommand(StaffMenu);

    const knownCommands = new Set<Constructor>([PingSlash, StaffMenu]);
    const contextMenuRegistrar = new ContextMenuRegistrar(contextMenuRegistry);
    const slashRegistrar = new SlashRegistrar(slashRegistry);
    const put = vi.spyOn(REST.prototype, 'put').mockResolvedValue([]);

    slashRegistry.configurePublishing({ guilds: [FIRST_GUILD] }, knownCommands);
    contextMenuRegistry.configurePublishing({ guilds: [FIRST_GUILD] }, knownCommands);

    await slashRegistrar.register(
      'mock-token',
      APP_ID,
      true,
      contextMenuRegistrar.buildPayloads(),
      contextMenuRegistrar.buildGuildGroupedPayloads(),
      contextMenuRegistrar.hasGlobalDestination(),
    );

    expect(put).toHaveBeenCalledTimes(2);
    expect(put).toHaveBeenCalledWith(Routes.applicationGuildCommands(APP_ID, SECOND_GUILD), {
      body: [expect.objectContaining({ name: 'Staff Audit', type: ApplicationCommandType.User })],
    });
    expect(put).not.toHaveBeenCalledWith(Routes.applicationCommands(APP_ID), expect.anything());

    put.mockClear();

    slashRegistry.configurePublishing({ guilds: [FIRST_GUILD], exclude: [StaffMenu] }, knownCommands);
    contextMenuRegistry.configurePublishing({ guilds: [FIRST_GUILD], exclude: [StaffMenu] }, knownCommands);

    await slashRegistrar.register(
      'mock-token',
      APP_ID,
      true,
      contextMenuRegistrar.buildPayloads(),
      contextMenuRegistrar.buildGuildGroupedPayloads(),
      contextMenuRegistrar.hasGlobalDestination(),
    );

    expect(put).toHaveBeenCalledTimes(2);
    expect(put).toHaveBeenCalledWith(Routes.applicationGuildCommands(APP_ID, FIRST_GUILD), {
      body: [expect.objectContaining({ name: 'ping' })],
    });
    expect(put).toHaveBeenCalledWith(Routes.applicationGuildCommands(APP_ID, SECOND_GUILD), {
      body: [],
    });
    expect(put).not.toHaveBeenCalledWith(Routes.applicationCommands(APP_ID), expect.anything());
  });

  it('sends remaining eligible slash and context commands for an explicit guild', async () => {
    class PingSlash {}
    class StaffSlash {}
    class KeepMenu {}
    class ExcludedMenu {}

    SlashCommand({ name: 'ping', description: 'Ping' })(PingSlash);
    SlashCommand({ name: 'audit', description: 'Audit', guild: SECOND_GUILD })(StaffSlash);
    ContextMenuCommand({ name: 'Keep Menu', type: 'message', guild: SECOND_GUILD })(KeepMenu);
    ContextMenuCommand({ name: 'Drop Menu', type: 'user', guild: SECOND_GUILD })(ExcludedMenu);

    const slashRegistry = new SlashRegistry();
    slashRegistry.registerCommand(PingSlash);
    slashRegistry.registerCommand(StaffSlash);

    const contextMenuRegistry = new ContextMenuRegistry();
    contextMenuRegistry.registerCommand(KeepMenu);
    contextMenuRegistry.registerCommand(ExcludedMenu);

    const knownCommands = new Set<Constructor>([PingSlash, StaffSlash, KeepMenu, ExcludedMenu]);
    const contextMenuRegistrar = new ContextMenuRegistrar(contextMenuRegistry);
    const slashRegistrar = new SlashRegistrar(slashRegistry);
    const put = vi.spyOn(REST.prototype, 'put').mockResolvedValue([]);

    const config = { guilds: [FIRST_GUILD], exclude: [ExcludedMenu] };
    slashRegistry.configurePublishing(config, knownCommands);
    contextMenuRegistry.configurePublishing(config, knownCommands);

    await slashRegistrar.register(
      'mock-token',
      APP_ID,
      true,
      contextMenuRegistrar.buildPayloads(),
      contextMenuRegistrar.buildGuildGroupedPayloads(),
      contextMenuRegistrar.hasGlobalDestination(),
    );

    expect(put).toHaveBeenCalledTimes(2);
    expect(put).toHaveBeenCalledWith(Routes.applicationGuildCommands(APP_ID, FIRST_GUILD), {
      body: [expect.objectContaining({ name: 'ping' })],
    });
    expect(put).toHaveBeenCalledWith(Routes.applicationGuildCommands(APP_ID, SECOND_GUILD), {
      body: [
        expect.objectContaining({ name: 'Keep Menu', type: ApplicationCommandType.Message }),
        expect.objectContaining({ name: 'audit' }),
      ],
    });
    expect(put).not.toHaveBeenCalledWith(Routes.applicationCommands(APP_ID), expect.anything());
  });

  it('restricts empty guild cleanup strictly to the excluded menu destination', async () => {
    class OnlyGuildMenu {}

    ContextMenuCommand({ name: 'Only Guild', type: 'user', guild: SECOND_GUILD })(OnlyGuildMenu);

    const slashRegistry = new SlashRegistry();
    const contextMenuRegistry = new ContextMenuRegistry();
    contextMenuRegistry.registerCommand(OnlyGuildMenu);

    const knownCommands = new Set<Constructor>([OnlyGuildMenu]);
    slashRegistry.configurePublishing({ exclude: [OnlyGuildMenu] }, knownCommands);
    contextMenuRegistry.configurePublishing({ exclude: [OnlyGuildMenu] }, knownCommands);

    const contextMenuRegistrar = new ContextMenuRegistrar(contextMenuRegistry);
    const put = vi.spyOn(REST.prototype, 'put').mockResolvedValue([]);

    await new SlashRegistrar(slashRegistry).register(
      'mock-token',
      APP_ID,
      true,
      contextMenuRegistrar.buildPayloads(),
      contextMenuRegistrar.buildGuildGroupedPayloads(),
      contextMenuRegistrar.hasGlobalDestination(),
    );

    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith(Routes.applicationGuildCommands(APP_ID, SECOND_GUILD), {
      body: [],
    });
    expect(put).not.toHaveBeenCalledWith(Routes.applicationCommands(APP_ID), expect.anything());
  });

  it('enforces 64-bit snowflake bounds for guild IDs before issuing any REST call', async () => {
    class ValidMaxMenu {}
    class OverflowMenu {}
    class NumericGuildMenu {}

    ContextMenuCommand({ name: 'Max Valid', type: 'user', guild: MAX_SNOWFLAKE })(ValidMaxMenu);
    ContextMenuCommand({ name: 'Overflow', type: 'user', guild: OVERFLOW_SNOWFLAKE })(OverflowMenu);
    ContextMenuCommand({
      name: 'Numeric',
      type: 'user',
      guild: Number(FIRST_GUILD) as unknown as string,
    })(NumericGuildMenu);

    const put = vi.spyOn(REST.prototype, 'put').mockResolvedValue([]);

    const validSlash = new SlashRegistry();
    const validMenu = new ContextMenuRegistry();
    validMenu.registerCommand(ValidMaxMenu);
    validSlash.configurePublishing({ guilds: [MAX_SNOWFLAKE] }, new Set([ValidMaxMenu]));
    validMenu.configurePublishing({ guilds: [MAX_SNOWFLAKE] }, new Set([ValidMaxMenu]));

    const validRegistrar = new ContextMenuRegistrar(validMenu);
    await new SlashRegistrar(validSlash).register(
      'mock-token',
      APP_ID,
      true,
      validRegistrar.buildPayloads(),
      validRegistrar.buildGuildGroupedPayloads(),
      validRegistrar.hasGlobalDestination(),
    );

    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith(Routes.applicationGuildCommands(APP_ID, MAX_SNOWFLAKE), {
      body: [expect.objectContaining({ name: 'Max Valid', type: ApplicationCommandType.User })],
    });

    put.mockClear();

    const overflowRegistry = new ContextMenuRegistry();
    overflowRegistry.registerCommand(OverflowMenu);
    expect(() => overflowRegistry.configurePublishing()).toThrow(/invalid guild ID.*64-bit/);

    const numericRegistry = new ContextMenuRegistry();
    numericRegistry.registerCommand(NumericGuildMenu);
    expect(() => numericRegistry.configurePublishing()).toThrow(/invalid guild ID.*64-bit/);

    const overflowConfigRegistry = new ContextMenuRegistry();
    overflowConfigRegistry.registerCommand(ValidMaxMenu);
    expect(() => overflowConfigRegistry.configurePublishing({ guilds: [OVERFLOW_SNOWFLAKE] })).toThrow(
      /valid 64-bit Discord guild IDs as strings/,
    );

    expect(put).not.toHaveBeenCalled();
  });
});
