import type { LoadEnvOptions } from '../interfaces/load-env-options.interface';
import { EnvFileLoader } from './env-file.loader';

/**
 * Synchronously loads a `.env` file into `process.env`, identical to `dotenv/config`.
 *
 * File search order (relative to `cwd`): `.env.local` → `.env`.
 * Already-set environment variables are **not overwritten** unless `override` is `true`.
 *
 * Designed as a zero-dependency drop-in for `import 'dotenv/config'` in contexts
 * that run outside the Spraxium runtime (e.g. `prisma.config.ts`, seed scripts).
 *
 * @example
 * // prisma.config.ts
 * import { loadEnv } from '@spraxium/env';
 * loadEnv();
 *
 * @param options Optional explicit file path and override control.
 */
export function loadEnv(options?: LoadEnvOptions): void {
  EnvFileLoader.createDefault().load(options);
}
