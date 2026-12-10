import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { PluginManifestWriter } from '../../../tooling/plugin-build/plugin-manifest.writer.ts';

const packageName = '@example/demo';
const baseManifest = {
  apiVersion: 1,
  id: packageName,
  schema: { type: 'object' },
  defaults: {},
};

describe('plugin manifest writer', () => {
  let directory: string;
  let corePackage: string;
  const writer = new PluginManifestWriter();

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'spraxium-plugin-package-'));
    corePackage = join(directory, 'core.package.json');
    await writeFile(corePackage, JSON.stringify({ version: '0.12.0' }));
    await writeFile(
      join(directory, 'plugin.mjs'),
      `export default ${JSON.stringify({ id: packageName, manifest: baseManifest })};`,
    );
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  async function writePackage(exports: Record<string, unknown>, core: string): Promise<void> {
    await writeFile(
      join(directory, 'package.json'),
      JSON.stringify({
        name: packageName,
        version: '1.2.3',
        description: 'Example plugin',
        exports,
        peerDependencies: { '@spraxium/core': core },
      }),
    );
  }

  it.each([
    ['workspace:*', '0.12.0'],
    ['workspace:^', '^0.12.0'],
    ['workspace:~', '~0.12.0'],
    ['workspace:^0.12.0', '^0.12.0'],
    ['^0.12.0', '^0.12.0'],
  ])('resolves %s to %s and writes to the exported path', async (range, expected) => {
    await writePackage(
      {
        './spraxium-plugin': { import: './plugin.mjs' },
        './spraxium.plugin.json': './build/metadata/plugin.json',
      },
      range,
    );

    await writer.write(directory, corePackage);

    const file = await readFile(join(directory, 'build/metadata/plugin.json'), 'utf8');
    expect(JSON.parse(file)).toEqual({
      ...baseManifest,
      version: '1.2.3',
      description: 'Example plugin',
      compatibility: expected,
    });
  });

  it.each(['./plugin.mjs', { default: './plugin.mjs' }])(
    'accepts %j and writes the default manifest',
    async (entry) => {
      await writePackage({ './spraxium-plugin': entry }, '^0.12.0');
      await writer.write(directory, corePackage);

      const output = await readFile(join(directory, 'dist/spraxium.plugin.json'), 'utf8');
      expect(JSON.parse(output)).toMatchObject({ id: packageName, version: '1.2.3' });
    },
  );

  it.each([
    { id: '@example/wrong', manifest: baseManifest },
    { id: packageName, manifest: { ...baseManifest, id: '@example/wrong' } },
  ])('rejects a plugin or manifest ID that differs from the package name', async (definition) => {
    await writeFile(join(directory, 'bad.mjs'), `export default ${JSON.stringify(definition)};`);
    await writePackage({ './spraxium-plugin': './bad.mjs' }, '^0.12.0');

    await expect(writer.write(directory, corePackage)).rejects.toThrow('must use the package name');
  });

  it('reads the built entry and writes its manifest in an alternate output directory', async () => {
    const outDir = join(directory, 'custom');
    await mkdir(outDir);
    await writeFile(join(outDir, 'plugin.mjs'), await readFile(join(directory, 'plugin.mjs')));
    await writePackage({ './spraxium-plugin': './dist/plugin.mjs' }, '^0.12.0');

    await writer.write(directory, corePackage, outDir);

    const output = await readFile(join(outDir, 'spraxium.plugin.json'), 'utf8');
    expect(JSON.parse(output)).toMatchObject({ id: packageName });
  });

  it('fails clearly for missing or invalid exports', async () => {
    await writePackage({}, '^0.12.0');
    await expect(writer.write(directory, corePackage)).rejects.toThrow('Export ./spraxium-plugin');

    await writePackage(
      { './spraxium-plugin': './plugin.mjs', './spraxium.plugin.json': './../outside.json' },
      '^0.12.0',
    );
    await expect(writer.write(directory, corePackage)).rejects.toThrow('inside the package');
  });
});
