import type { LocaleData } from '../types/locale-data.type';

/**
 * Singleton that holds all flattened locale maps and configured fallback chains.
 * Initialized at boot before request handling.
 * All lookups are O(1) Map.get(), zero tree traversal at request time.
 */
export class LocaleRegistry {
  private static readonly flatMaps = new Map<string, Map<string, string>>();
  private static readonly fallbackLocales = new Map<string, ReadonlyArray<string>>();
  private static defaultLocale = 'en-US';

  /** Initializes the registry with a default locale and optional locale data maps. */
  static initialize(defaultLocale: string, locales: Record<string, LocaleData>): void {
    LocaleRegistry.flatMaps.clear();
    LocaleRegistry.defaultLocale = defaultLocale;

    for (const [locale, data] of Object.entries(locales)) {
      LocaleRegistry.flatMaps.set(locale, LocaleRegistry.flatten(data, '', new WeakSet()));
    }
  }

  /** Register a named reference under each locale. */
  static registerReference(name: string, locales: Record<string, LocaleData>): void {
    for (const [locale, data] of Object.entries(locales)) {
      const existing = LocaleRegistry.flatMaps.get(locale) ?? new Map<string, string>();
      const flattened = LocaleRegistry.flatten(data, name, new WeakSet());

      for (const [k, v] of flattened) {
        existing.set(k, v);
      }

      LocaleRegistry.flatMaps.set(locale, existing);
    }
  }

  /** Stores configured fallback locale chains in a prototype-safe map. */
  static setFallbackLocales(fallbacks: Readonly<Record<string, ReadonlyArray<string>>>): void {
    LocaleRegistry.fallbackLocales.clear();

    for (const [locale, chain] of Object.entries(fallbacks)) {
      if (!Array.isArray(chain)) continue;

      const normalized: Array<string> = [];
      for (const candidate of chain) {
        if (typeof candidate === 'string' && candidate.trim().length > 0) {
          normalized.push(candidate);
        }
      }

      LocaleRegistry.fallbackLocales.set(locale, normalized);
    }
  }

  /** Returns the configured fallback locales for `locale` (excluding defaultLocale). */
  static getFallbackLocales(
    locale: string,
    overrides?: Readonly<Record<string, ReadonlyArray<string>>>,
  ): ReadonlyArray<string> {
    if (overrides && Object.hasOwn(overrides, locale)) {
      const override = overrides[locale];
      if (Array.isArray(override)) return override;
    }

    return LocaleRegistry.fallbackLocales.get(locale) ?? [];
  }

  /**
   * Builds the deduplicated resolution order: requested locale -> configured fallbacks -> default locale.
   */
  static buildLocaleChain(
    locale: string,
    overrides?: Readonly<Record<string, ReadonlyArray<string>>>,
  ): Array<string> {
    const chain = new Set<string>();

    if (locale.trim().length > 0) chain.add(locale);

    for (const candidate of LocaleRegistry.getFallbackLocales(locale, overrides)) {
      if (typeof candidate === 'string' && candidate.trim().length > 0) {
        chain.add(candidate);
      }
    }

    if (LocaleRegistry.defaultLocale.trim().length > 0) {
      chain.add(LocaleRegistry.defaultLocale);
    }

    return [...chain];
  }

  /** Resolves a translation key across `locale`, its configured fallbacks, and the default locale. */
  static resolve(
    key: string,
    locale: string,
    overrides?: Readonly<Record<string, ReadonlyArray<string>>>,
  ): string | undefined {
    for (const candidate of LocaleRegistry.buildLocaleChain(locale, overrides)) {
      const value = LocaleRegistry.flatMaps.get(candidate)?.get(key);
      if (value !== undefined) return value;
    }

    return undefined;
  }

  /** O(1) read of a single key within one exact locale map without copying. */
  static getEntry(locale: string, key: string): string | undefined {
    return LocaleRegistry.flatMaps.get(locale)?.get(key);
  }

  /**
   * Returns `true` when `locale` has registered translations directly or resolves
   * through a configured fallback chain to at least one registered locale.
   */
  static isSupported(locale: string, overrides?: Readonly<Record<string, ReadonlyArray<string>>>): boolean {
    if (LocaleRegistry.flatMaps.has(locale)) return true;

    for (const candidate of LocaleRegistry.getFallbackLocales(locale, overrides)) {
      if (LocaleRegistry.flatMaps.has(candidate)) return true;
    }

    return false;
  }

  /** Returns a defensive copy of the flattened map for `locale` (or `defaultLocale`). */
  static get(locale: string): Map<string, string> {
    const source =
      LocaleRegistry.flatMaps.get(locale) ?? LocaleRegistry.flatMaps.get(LocaleRegistry.defaultLocale);

    return source ? new Map(source) : new Map<string, string>();
  }

  static getDefault(): string {
    return LocaleRegistry.defaultLocale;
  }

  static locales(): Array<string> {
    return [...LocaleRegistry.flatMaps.keys()];
  }

  static has(locale: string): boolean {
    return LocaleRegistry.flatMaps.has(locale);
  }

  /** Returns a defensive snapshot of all registered flattened locale maps. */
  static getAllFlatMaps(): ReadonlyMap<string, Map<string, string>> {
    const snapshot = new Map<string, Map<string, string>>();

    for (const [locale, entries] of LocaleRegistry.flatMaps) {
      snapshot.set(locale, new Map(entries));
    }

    return snapshot;
  }

  static reset(): void {
    LocaleRegistry.flatMaps.clear();
    LocaleRegistry.fallbackLocales.clear();
    LocaleRegistry.defaultLocale = 'en-US';
  }

  private static flatten(obj: LocaleData, prefix: string, visited: WeakSet<object>): Map<string, string> {
    if (visited.has(obj)) {
      throw new Error(
        `[spraxium/i18n] Circular reference detected in locale data at "${prefix || '<root>'}".`,
      );
    }

    visited.add(obj);
    const map = new Map<string, string>();

    try {
      for (const [key, value] of Object.entries(obj)) {
        const fullKey = prefix ? `${prefix}.${key}` : key;

        if (typeof value === 'string') {
          map.set(fullKey, value);
        } else if (LocaleRegistry.isPlainLocaleObject(value)) {
          const nested = LocaleRegistry.flatten(value, fullKey, visited);
          for (const [k, v] of nested) {
            map.set(k, v);
          }
        }
      }
    } finally {
      visited.delete(obj);
    }

    return map;
  }

  private static isPlainLocaleObject(value: unknown): value is LocaleData {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;

    const proto: unknown = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  }
}
