import { afterEach, describe, expect, it, vi } from 'vitest';
import { DevCommand } from '../src/commands/dev.command';
import type { ConfigReader } from '../src/service/config-reader.service';
import type { PluginTypesService } from '../src/service/plugin-types.service';
import type { ProjectDetector } from '../src/service/project-detector.service';
import type { CliLogger } from '../src/ui/cli.logger';

interface SpawnOptions {
  env?: NodeJS.ProcessEnv;
  extendEnv?: boolean;
}

const execaMock = vi.fn((..._args: Array<unknown>) =>
  Object.assign(new Promise(() => {}), { kill: vi.fn() }),
);

vi.mock('execa', () => ({
  execa: (...args: Array<unknown>) => execaMock(...args),
}));

vi.mock('../src/service/dev-watcher.service', () => ({
  DevWatcher: class {
    start(): void {}
    close(): void {}
  },
}));

afterEach(() => {
  delete process.env.SPRAXIUM_DEV_SHELL_KEY;
  delete process.env.SPRAXIUM_DEV_LEAKED_KEY;
  vi.restoreAllMocks();
  execaMock.mockClear();
});

describe('DevCommand — child environment isolation', () => {
  it('does not leak variables loaded into process.env during readDevConfig() to child runs', async () => {
    process.env.SPRAXIUM_DEV_SHELL_KEY = 'from-shell';
    delete process.env.SPRAXIUM_DEV_LEAKED_KEY;

    vi.spyOn(process, 'on').mockImplementation((() => process) as never);

    const logger = {} as CliLogger;
    const detector = {
      findMainTs: () => '/project/src/main.ts',
    } as unknown as ProjectDetector;
    const configReader = {
      readDevConfig: async () => {
        process.env.SPRAXIUM_DEV_LEAKED_KEY = 'stale-from-dotenv';
        return {};
      },
    } as unknown as ConfigReader;
    const pluginTypes = {
      sync: async () => {},
    } as unknown as PluginTypesService;

    const command = new DevCommand(logger, detector, configReader, pluginTypes);
    void (command as unknown as { execute(): Promise<void> }).execute();

    await vi.waitFor(() => {
      expect(execaMock).toHaveBeenCalledTimes(1);
    });

    const spawnOptions = execaMock.mock.calls[0]?.[2] as SpawnOptions;

    expect(spawnOptions.extendEnv).toBe(false);
    expect(spawnOptions.env?.SPRAXIUM_DEV_SHELL_KEY).toBe('from-shell');
    expect(spawnOptions.env?.SPRAXIUM_DEV_LEAKED_KEY).toBeUndefined();
  });
});
