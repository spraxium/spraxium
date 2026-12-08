import { execFile } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { defineConfig, type UserConfigFn } from 'tsdown';

const execFileAsync = promisify(execFile);

const MANIFEST_WRITER_ENTRY = fileURLToPath(new URL('./write-plugin-manifest.entry.ts', import.meta.url));
const CORE_PACKAGE_MANIFEST = fileURLToPath(new URL('../../packages/core/package.json', import.meta.url));
const WATCH_RETRY_DELAYS_MS = [100, 200, 400] as const;

/** Creates the shared tsdown build configuration for official Spraxium plugin packages. */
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
          const write = previousWrite.then(() => writePluginManifest(directory, outDir, Boolean(watch)));
          previousWrite = write.catch(() => {});

          return write;
        },
      },
    };
  });
}

async function writePluginManifest(directory: string, outDir: string, watch: boolean): Promise<void> {
  const args = [MANIFEST_WRITER_ENTRY, directory, CORE_PACKAGE_MANIFEST, outDir];

  if (watch) {
    for (const retryDelay of WATCH_RETRY_DELAYS_MS) {
      try {
        await execFileAsync(process.execPath, args);
        return;
      } catch {
        await delay(retryDelay);
      }
    }
  }

  await execFileAsync(process.execPath, args);
}
