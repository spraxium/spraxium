import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { PluginTypesService } from '../src/service/plugin-types.service';

describe('PluginTypesService', () => {
  const workspaces: Array<string> = [];

  afterEach(async () => {
    for (const workspace of workspaces.splice(0)) {
      await rm(workspace, { recursive: true, force: true });
    }
  });

  it('generates typings from an installed manifest without executing the plugin entry', async () => {
    const workspace = await mkdtemp(join(tmpdir(), 'spraxium-plugin-types-'));
    workspaces.push(workspace);
    const name = '@test/plugin';
    const dependency = join(workspace, 'node_modules', name);

    await mkdir(dependency, { recursive: true });

    await writeFile(
      join(workspace, 'package.json'),
      JSON.stringify({ dependencies: { [name]: '1.0.0', missing: '1.0.0' } }),
    );

    await writeFile(
      join(dependency, 'package.json'),
      JSON.stringify({
        name,
        exports: {
          './spraxium-plugin': './plugin.mjs',
          './spraxium.plugin.json': './plugin.json',
        },
      }),
    );
    await writeFile(join(dependency, 'plugin.mjs'), 'throw new Error("unexpected plugin execution");');
    await writeFile(join(dependency, 'plugin.json'), JSON.stringify({ id: name, apiVersion: 1 }));

    const service = new PluginTypesService();

    expect(await service.sync(workspace)).toBe(1);

    const generated = join(workspace, 'src', 'spraxium-plugins.generated.d.ts');

    expect(await readFile(generated, 'utf8')).toContain(
      '"@test/plugin": PluginOptionsFromDefinition<typeof import("@test/plugin/spraxium-plugin").default>;',
    );

    await writeFile(join(workspace, 'package.json'), '{}');

    expect(await service.sync(workspace)).toBe(0);
    expect(await readFile(generated, 'utf8')).not.toContain(name);
  });
});
