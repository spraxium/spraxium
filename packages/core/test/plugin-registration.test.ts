import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Inject, Module } from '@spraxium/common';
import { Logger } from '@spraxium/logger';
import { Client } from 'discord.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ModuleLoader } from '../src/bootstrap/module.loader';
import { ConfigLoader, ConfigStore, definePlugin, PluginResolver, PluginSchemaType } from '../src/config';
import { PluginOptionsResolver } from '../src/config/plugin-options.resolver';

describe('plugin registration', () => {
  const workspaces: Array<string> = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    ConfigStore.reset();

    for (const workspace of workspaces.splice(0)) {
      await rm(workspace, { recursive: true, force: true });
    }
  });

  it('loads the compiled ESM config in production before checking source config files', async () => {
    const project = await createProject();
    const dist = join(project, '.spraxium', 'dist');
    await mkdir(dist, { recursive: true });
    await writeFile(join(project, 'spraxium.config.mjs'), 'export default { debug: false };');
    await writeFile(
      join(dist, 'spraxium.config.mjs'),
      'export default () => ({ debug: true, slash: { guilds: process.env.SLASH_GUILD_IDS } });',
    );
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SLASH_GUILD_IDS', '123456789012345678,223456789012345678');

    expect(await ConfigLoader.load(project)).toEqual({
      debug: true,
      slash: { guilds: '123456789012345678,223456789012345678' },
    });
  });

  async function createProject(): Promise<string> {
    const project = await mkdtemp(join(tmpdir(), 'spraxium-plugin-'));
    workspaces.push(project);
    return project;
  }

  async function installFixture(project: string, name: string, id = name): Promise<void> {
    const directory = join(project, 'node_modules', name);
    await mkdir(directory, { recursive: true });
    await writeFile(
      join(directory, 'package.json'),
      JSON.stringify({ name, exports: { './spraxium-plugin': './plugin.mjs' } }),
    );
    await writeFile(
      join(directory, 'plugin.mjs'),
      `
      export default {
        id: ${JSON.stringify(id)},
        apiVersion: 1,
        configToken: Symbol(),
        module: class FixtureModule {},
        schema: {
          type: 'object',
          properties: { label: { type: 'string' } },
          required: ['label'],
          additionalProperties: false,
        },
        defaults: { label: 'default' },
      };
    `,
    );
  }

  it('resolves a configured package from the consuming project and validates its options', async () => {
    const project = await createProject();
    await installFixture(project, '@test/example');

    const resolver = new PluginResolver();
    const plugins = await resolver.resolve({ '@test/example': {} }, project);

    expect(plugins[0]?.options).toEqual({ label: 'default' });
    expect(plugins[0]?.definition.module.name).toBe('FixtureModule');

    await expect(resolver.resolve({ '@test/example': { labal: 'value' } }, project)).rejects.toThrow(
      /Invalid options for "@test\/example".*labal/,
    );
  });

  it('reports both packages and aborts when their descriptors have the same ID', async () => {
    const project = await createProject();
    await installFixture(project, '@test/example');
    await installFixture(project, '@test/conflict', '@test/example');
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

    await expect(
      new PluginResolver().resolve({ '@test/conflict': {}, '@test/example': {} }, project),
    ).rejects.toThrow('Duplicate plugin ID "@test/example"');

    expect(log).toHaveBeenCalledExactlyOnceWith(
      'Duplicate plugin ID "@test/example" in "@test/conflict" and "@test/example".',
    );
  });

  it('merges options for injection and describes callbacks in the serializable schema', () => {
    const options = new PluginOptionsResolver();
    const type = PluginSchemaType;
    const definition = definePlugin({
      id: '@test/example',

      module: class FixtureModule {},
      configToken: Symbol('Options'),

      schema: {
        type: type.Object,
        properties: {
          nested: { type: type.Object },
          names: { type: type.Array, items: { type: type.String } },
          callback: { type: type.Function },
        },
      },
      defaults: { nested: { first: 'one', second: 'two' }, names: ['a', 'b'] },
    });

    const callback = () => 'called';
    const resolved = options.resolve(definition, {
      nested: { second: 'override' },
      names: ['c'],
      callback,
    });

    expect(resolved).toEqual({ nested: { first: 'one', second: 'override' }, names: ['c'], callback });
    expect(Object.isFrozen(resolved)).toBe(true);
    expect(definition.manifest.schema).toMatchObject({
      properties: { callback: { 'x-spraxium-type': 'function', not: {} } },
    });
    expect(() => options.resolve(definition, { callback: 'called' })).toThrow(/callback/);
  });

  it('keeps a plain-object adapter and its mutable state available to the plugin', async () => {
    const driver = {
      ready: false,
      async init(): Promise<void> {
        this.ready = true;
      },
    };
    const definition = definePlugin({
      id: '@test/example',

      module: class FixtureModule {},
      configToken: Symbol('Options'),

      schema: {
        type: PluginSchemaType.Object,
        properties: {
          driver: { type: PluginSchemaType.Object },
        },
      },
    });

    const options = new PluginOptionsResolver().resolve(definition, { driver }) as {
      driver: typeof driver;
    };

    await options.driver.init();

    expect(options.driver).toBe(driver);
    expect(driver.ready).toBe(true);
  });

  it('constructs the plugin module once per application with that container’s options', async () => {
    const token = Symbol('Options');
    const observed: Array<unknown> = [];

    class Feature {
      constructor(private readonly options: unknown) {}

      onBoot(): void {
        observed.push(this.options);
      }
    }
    Inject(token)(Feature, undefined, 0);

    class PluginModule {}
    Module({ providers: [Feature] })(PluginModule);

    class AppModule {}
    Module({ imports: [PluginModule] })(AppModule);

    const clients = [new Client({ intents: [] }), new Client({ intents: [] })];
    const first = new ModuleLoader();
    const second = new ModuleLoader();

    try {
      first.load(AppModule, clients[0], new Map([[token, { label: 'first' }]]), [PluginModule]);
      second.load(AppModule, clients[1], new Map([[token, { label: 'second' }]]), [PluginModule]);
      await first.runBootHooks();
      await second.runBootHooks();

      expect(observed).toEqual([{ label: 'first' }, { label: 'second' }]);
    } finally {
      await first.runShutdownHooks();
      await second.runShutdownHooks();

      for (const client of clients) await client.destroy();
    }
  });
});
