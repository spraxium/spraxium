import { I18N_DEFAULTS } from '../constants/i18n-defaults.constant';
import { LocaleRegistry } from '../registry/locale-registry';
import type { InterpolationVars } from '../types/interpolation-vars.type';
import type { PluralCategory, PluralRule } from '../types/plural-rule.type';
import { LocaleInterpolator } from './locale-interpolator';

const VALID_PLURAL_CATEGORIES: ReadonlySet<string> = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);

/**
 * Resolves plural forms from translation keys.
 *
 * Convention: sibling keys ending with `_zero`, `_one`, `_two`, `_few`, `_many`, `_other`
 * (for example `items_one`, `items_other`) are plural variants.
 *
 * By default, categories are selected via `Intl.PluralRules` (cached per locale).
 * Note that `Intl.PluralRules` does not return `'zero'` for `0` in locales such as
 * `en-US` or `pt-BR`; configure a custom rule in `pluralRules` when a dedicated `_zero`
 * branch is desired for those locales.
 */
export class PluralResolver {
  private static readonly customRules = new Map<string, PluralRule>();
  private static readonly intlCache = new Map<string, Intl.PluralRules | null>();

  /** Registers custom plural rule functions keyed by locale identifier. */
  static setRules(rules: Record<string, PluralRule>): void {
    for (const [locale, rule] of Object.entries(rules)) {
      PluralResolver.customRules.set(locale, rule);
    }
  }

  /**
   * Resolves a pluralized translation key across `localeChain` and interpolates `vars`
   * with `count` guaranteed to match the count used for plural selection.
   */
  static resolve(
    key: string,
    locale: string,
    count: number,
    vars?: InterpolationVars,
    localeChain?: ReadonlyArray<string>,
  ): string {
    const chain = localeChain ?? LocaleRegistry.buildLocaleChain(locale);
    const sep = I18N_DEFAULTS.PLURAL_SEPARATOR;

    for (const candidate of chain) {
      if (!LocaleRegistry.has(candidate)) continue;

      const category = PluralResolver.getCategory(candidate, count);
      const raw =
        LocaleRegistry.getEntry(candidate, `${key}${sep}${category}`) ??
        LocaleRegistry.getEntry(candidate, `${key}${sep}other`);

      if (raw !== undefined) {
        return LocaleInterpolator.interpolate(raw, { ...vars, count });
      }
    }

    return key;
  }

  private static getCategory(locale: string, count: number): PluralCategory {
    if (!Number.isFinite(count)) return 'other';

    let customCategory: PluralCategory | undefined;
    try {
      customCategory = PluralResolver.customRules.get(locale)?.(count);
    } catch {
      customCategory = undefined;
    }
    if (typeof customCategory === 'string' && VALID_PLURAL_CATEGORIES.has(customCategory)) {
      return customCategory;
    }

    const rules = PluralResolver.getIntlRules(locale);
    if (rules) {
      return rules.select(count) as PluralCategory;
    }

    return count === 1 ? 'one' : 'other';
  }

  private static getIntlRules(locale: string): Intl.PluralRules | null {
    if (PluralResolver.intlCache.has(locale)) {
      return PluralResolver.intlCache.get(locale) ?? null;
    }

    try {
      const instance = new Intl.PluralRules(locale);
      PluralResolver.intlCache.set(locale, instance);
      return instance;
    } catch {
      PluralResolver.intlCache.set(locale, null);
      return null;
    }
  }

  /** Clears custom plural rules and cached `Intl.PluralRules` instances. */
  static reset(): void {
    PluralResolver.customRules.clear();
    PluralResolver.intlCache.clear();
  }
}
