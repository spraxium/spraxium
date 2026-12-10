import { join } from 'node:path';

import { METADATA_KEYS, SlashCommand, SlashCommandHandler } from '@spraxium/common';
import { REST, Routes } from 'discord.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SlashRegistrar } from '../src/slash/slash.registrar';
import { SlashRegistry } from '../src/slash/slash.registry';

const FIRST_GUILD = '123456789012345678';
const SECOND_GUILD = '223456789012345678';

describe('slash publication', () => {
  afterEach(() => vi.restoreAllMocks());

  it('combines folder and class selectors with per-guild overrides', () => {
    class Ping {}
    class Staff {}
    class Experimental {}
    class Public {}

    SlashCommand({ name: 'ping', description: 'Ping' })(Ping);
    SlashCommand({ name: 'staff', description: 'Staff' })(Staff);
    SlashCommand({ name: 'experimental', description: 'Experiment' })(Experimental);
    SlashCommand({ name: 'public', description: 'Public', scope: 'global' })(Public);
    Reflect.defineMetadata(
      METADATA_KEYS.SLASH_COMMAND_SOURCE,
      join(process.cwd(), 'src', 'regular', 'simple', 'ping.command.ts'),
      Ping,
    );

    const registry = new SlashRegistry();

    for (const command of [Ping, Staff, Experimental, Public]) registry.registerCommand(command);

    registry.configurePublishing({
      guilds: [FIRST_GUILD, { id: SECOND_GUILD, include: [Staff, Experimental], exclude: [Experimental] }],
      include: ['src/regular', Public],
      exclude: [Experimental],
    });

    const plan = registry.publicationPlan();

    expect(plan.find('ping', FIRST_GUILD)?.ctor).toBe(Ping);
    expect(plan.find('ping', SECOND_GUILD)).toBeUndefined();
    expect(plan.find('staff', SECOND_GUILD)?.ctor).toBe(Staff);
    expect(plan.find('experimental', SECOND_GUILD)).toBeUndefined();
    expect(plan.find('public', null)?.ctor).toBe(Public);
  });

  it('uses the publication scope to route same-named commands to different handlers', () => {
    class Public {}
    class Guild {}
    class PublicHandler {}
    class GuildHandler {}

    SlashCommand({ name: 'ping', description: 'Public', scope: 'global' })(Public);
    SlashCommand({ name: 'ping', description: 'Guild' })(Guild);
    SlashCommandHandler(Public)(PublicHandler);
    SlashCommandHandler(Guild)(GuildHandler);

    const registry = new SlashRegistry();
    registry.registerCommand(Public);
    registry.registerCommand(Guild);
    registry.registerHandler(PublicHandler, new PublicHandler());
    registry.registerHandler(GuildHandler, new GuildHandler());
    registry.configurePublishing({ guilds: [FIRST_GUILD] });

    expect(registry.findHandler('ping')?.instance).toBeInstanceOf(PublicHandler);
    expect(registry.findHandler('ping', undefined, undefined, FIRST_GUILD)?.instance).toBeInstanceOf(
      GuildHandler,
    );
    expect(registry.findHandler('ping', undefined, undefined, SECOND_GUILD)).toBeUndefined();
  });

  it('sends an empty payload for a managed guild whose commands the filters remove', async () => {
    class Ping {}
    SlashCommand({ name: 'ping', description: 'Ping', dmPermission: true })(Ping);
    const registry = new SlashRegistry();
    registry.registerCommand(Ping);
    registry.configurePublishing({
      guilds: [FIRST_GUILD, { id: SECOND_GUILD, exclude: [Ping] }],
    });
    const put = vi.spyOn(REST.prototype, 'put').mockResolvedValue([]);
    const appId = '323456789012345678';

    await new SlashRegistrar(registry).register('mock-token', appId);

    expect(put).toHaveBeenCalledTimes(2);
    expect(put).toHaveBeenCalledWith(Routes.applicationGuildCommands(appId, FIRST_GUILD), {
      body: [expect.objectContaining({ name: 'ping' })],
    });
    expect(put).toHaveBeenCalledWith(Routes.applicationGuildCommands(appId, SECOND_GUILD), {
      body: [],
    });
    expect(put.mock.calls[0]?.[1]?.body).toEqual([expect.objectContaining({ contexts: undefined })]);
  });

  it('accepts a single guild ID or a comma-separated environment value', () => {
    class Ping {}
    SlashCommand({ name: 'ping', description: 'Ping' })(Ping);
    const registry = new SlashRegistry();
    registry.registerCommand(Ping);

    registry.configurePublishing({ guilds: FIRST_GUILD });

    expect(registry.publicationPlan().find('ping', FIRST_GUILD)?.ctor).toBe(Ping);
    expect(registry.publicationPlan().find('ping', SECOND_GUILD)).toBeUndefined();

    registry.configurePublishing({ guilds: ` ${FIRST_GUILD}, ${SECOND_GUILD} ` });

    expect(registry.publicationPlan().find('ping', FIRST_GUILD)?.ctor).toBe(Ping);
    expect(registry.publicationPlan().find('ping', SECOND_GUILD)?.ctor).toBe(Ping);
    expect(registry.publicationPlan().find('ping', null)).toBeUndefined();

    expect(() => registry.configurePublishing({ guilds: '  ,  ' })).toThrow(/at least one Discord guild ID/);
    expect(() => registry.configurePublishing({ guilds: `${FIRST_GUILD},${FIRST_GUILD}` })).toThrow(
      /Duplicate guild/,
    );
  });

  it('rejects invalid configuration before registration', () => {
    class Unregistered {}
    const registry = new SlashRegistry();

    expect(() => registry.configurePublishing({ guilds: [FIRST_GUILD, FIRST_GUILD] })).toThrow(
      /Duplicate guild/,
    );
    expect(() => registry.configurePublishing({ include: [Unregistered] })).toThrow(
      /command class registered/,
    );
    expect(() => registry.configurePublishing({ include: ['../outside'] })).toThrow(
      /project-relative folder/,
    );
  });

  it('validates 64-bit snowflake guild ID limits before REST registration', async () => {
    const maxSnowflake = '18446744073709551615';
    const overflowSnowflake = '18446744073709551616';

    class MaxSlash {}
    class OverflowSlash {}

    SlashCommand({ name: 'max', description: 'Max', guild: maxSnowflake })(MaxSlash);
    SlashCommand({ name: 'overflow', description: 'Overflow', guild: overflowSnowflake })(OverflowSlash);

    const put = vi.spyOn(REST.prototype, 'put').mockResolvedValue([]);

    const validRegistry = new SlashRegistry();
    validRegistry.registerCommand(MaxSlash);
    validRegistry.configurePublishing({ guilds: [maxSnowflake] });
    expect(validRegistry.publicationPlan().find('max', maxSnowflake)?.ctor).toBe(MaxSlash);

    const overflowConfigRegistry = new SlashRegistry();
    overflowConfigRegistry.registerCommand(MaxSlash);
    expect(() => overflowConfigRegistry.configurePublishing({ guilds: [overflowSnowflake] })).toThrow(
      /valid 64-bit Discord guild IDs as strings/,
    );
    expect(() =>
      overflowConfigRegistry.configurePublishing({ guilds: [Number(FIRST_GUILD) as unknown as string] }),
    ).toThrow(/valid 64-bit Discord guild IDs as strings/);

    const overflowDecoratorRegistry = new SlashRegistry();
    overflowDecoratorRegistry.registerCommand(OverflowSlash);
    const registrar = new SlashRegistrar(overflowDecoratorRegistry);
    await expect(registrar.register('mock-token', '323456789012345678')).rejects.toThrow(
      /invalid guild ID.*64-bit/,
    );

    expect(put).not.toHaveBeenCalled();
  });
});
