import type { LocaleData } from '../types/locale-data.type';

/**
 * Identity helper (no-op at runtime) that provides type-checking for programmatic
 * translation objects registered via `LocaleRegistry.initialize()` or
 * `LocaleRegistry.registerReference()`.
 *
 * Note: `ReferenceLoader` reads `.json` files from disk; use `defineTranslations()`
 * for in-memory or test translation objects.
 *
 * @example
 * ```ts
 * import { defineTranslations, LocaleRegistry } from '@spraxium/i18n';
 *
 * const enUS = defineTranslations({
 *   ping: {
 *     name: 'ping',
 *     description: 'Check bot latency',
 *   },
 *   help: {
 *     name: 'help',
 *     description: 'Show available commands',
 *   },
 * });
 *
 * LocaleRegistry.registerReference('commands', { 'en-US': enUS });
 * ```
 */
export function defineTranslations<T extends LocaleData>(translations: T): T {
  return translations;
}
