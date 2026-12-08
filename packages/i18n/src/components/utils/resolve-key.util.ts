import { LocaleRegistry } from '../../registry/locale-registry';

/**
 * Resolves a component translation key across `locale`, configured `fallbackLocales`,
 * and `defaultLocale`. Returns `undefined` when missing or empty so Discord builders
 * fall back safely to the decorator's static text.
 */
export function resolveKey(key: string | undefined, locale: string): string | undefined {
  if (!key) return undefined;

  const value = LocaleRegistry.resolve(key, locale);
  return value !== undefined && value.length > 0 ? value : undefined;
}
