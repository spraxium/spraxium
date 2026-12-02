import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const metadata = JSON.parse(await readFile('package.json', 'utf8'));
const entry = metadata.exports?.['./spraxium-plugin']?.import;
if (!entry) throw new Error('Export ./spraxium-plugin with an import target in package.json.');

const { default: definition } = await import(pathToFileURL(resolve(entry)).href);
if (definition?.id !== metadata.name || definition.manifest?.id !== metadata.name) {
  throw new Error('The plugin definition and manifest IDs must match package.json name.');
}

const coreRange = metadata.peerDependencies?.['@spraxium/core'] ?? metadata.dependencies?.['@spraxium/core'];
let compatibility = coreRange;

if (coreRange?.startsWith('workspace:')) {
  const range = coreRange.slice('workspace:'.length);
  compatibility = range;

  if (range === '*' || range === '^' || range === '~') {
    const coreManifest = new URL('../packages/core/package.json', import.meta.url);
    const { version } = JSON.parse(await readFile(coreManifest, 'utf8'));
    compatibility = range === '*' ? version : range + version;
  }
}

const manifest = {
  ...definition.manifest,
  version: metadata.version,
  description: metadata.description,
  compatibility,
};

await writeFile('dist/spraxium.plugin.json', `${JSON.stringify(manifest, null, 2)}\n`);
