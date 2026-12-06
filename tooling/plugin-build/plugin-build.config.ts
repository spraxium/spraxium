import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { defineConfig, type UserConfigFn } from 'tsdown';

const execute = promisify(execFile);
const writer = fileURLToPath(new URL('./write-plugin-manifest.entry.ts', import.meta.url));
const corePackage = fileURLToPath(new URL('../../packages/core/package.json', import.meta.url));

export function definePluginBuild(directory: string, entry: string): UserConfigFn {
  return defineConfig(({ watch }) => ({
    cwd: directory,
    entry: ['src/index.ts', entry],

    format: ['esm'],
    fixedExtension: false,

    dts: true,

    clean: !watch,
    sourcemap: true,
    hash: false,

    async onSuccess(config, signal) {
      // Each invocation loads the rebuilt module and its chunks in a fresh process.
      await execute(process.execPath, [writer, directory, corePackage, config.outDir], { signal });
    },
  }));
}
