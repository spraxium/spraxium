import { execFile } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { defineConfig, type UserConfigFn } from 'tsdown';

const execute = promisify(execFile);
const writer = fileURLToPath(new URL('./write-plugin-manifest.entry.ts', import.meta.url));
const corePackage = fileURLToPath(new URL('../../packages/core/package.json', import.meta.url));

export function definePluginBuild(directory: string, entry: string): UserConfigFn {
  return defineConfig(({ watch }) => {
    let previousWrite = Promise.resolve();

    return {
      cwd: directory,
      entry: ['src/index.ts', entry],

      format: ['esm'],
      fixedExtension: false,

      dts: true,

      clean: !watch,
      sourcemap: true,
      hash: false,

      hooks: {
        'build:done'({ options: { outDir } }) {
          const write = previousWrite.then(() => writeManifest(directory, outDir, Boolean(watch)));
          // Report this write's error to tsdown and still run the next write.
          previousWrite = write.catch(() => {});
          return write;
        },
      },
    };
  });
}

async function writeManifest(directory: string, outDir: string, watch: boolean): Promise<void> {
  const args = [writer, directory, corePackage, outDir];

  if (watch) {
    // The compiled dependencies can briefly be unavailable while their own watchers write to dist.
    for (const retryDelay of [100, 200, 400]) {
      try {
        await execute(process.execPath, args);
        return;
      } catch {
        await delay(retryDelay);
      }
    }
  }

  await execute(process.execPath, args);
}
