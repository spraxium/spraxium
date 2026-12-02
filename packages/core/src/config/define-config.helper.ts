import type { ConfigEnv, SpraxiumConfigExport, SpraxiumConfigInput } from './interfaces';

/**
 * Define Spraxium configuration.
 *
 * @example
 * ```ts
 * import { defineConfig } from '@spraxium/core';
 *
 * export default defineConfig({
 *   debug: true,
 *   plugins: { '@acme/analytics': { enabled: true } },
 * });
 * ```
 */
export function defineConfig(
  config: SpraxiumConfigInput | ((env: ConfigEnv) => SpraxiumConfigInput),
): SpraxiumConfigExport {
  return config;
}
